from collections import OrderedDict
from collections.abc import Callable
from dataclasses import dataclass
import hashlib
import json
import logging
import re
import secrets
import threading
import time
from typing import Any
import uuid

import ee

from app.schemas.satellite_imagery import (
    RgbVisualizationConfig,
    SatelliteImageMetadata,
    SatelliteVisualizationResponse,
)
from app.services.satellite_imagery_service import (
    SENTINEL2_COLLECTION_ID,
    SENTINEL2_METADATA_PROPERTIES,
    SatelliteImageryService,
    geojson_polygon_to_ee_geometry,
)

logger = logging.getLogger(__name__)

IMAGE_ID_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$")
MAX_TILE_ZOOM = 22
TILE_SIZE_PX = 256
TILE_SESSION_TTL_SECONDS = 1800
TILE_SESSION_REUSE_MARGIN_SECONDS = 300
MAX_CACHED_SESSIONS = 256
MAX_CACHED_TILE_BYTES = 512

# Initial true-color RGB stretch for Sentinel-2 Level-2A Surface Reflectance
# (integer SR scaled values 0-10000; PNG keeps clipped exterior pixels transparent).
TRUE_COLOR_VIS_PARAMS: dict[str, Any] = {
    "bands": ["B4", "B3", "B2"],
    "min": 0,
    "max": 3000,
    "gamma": 1.2,
    "format": "png",
}


class InvalidImageIdError(ValueError):
    """Raised when a Sentinel-2 image identifier fails format validation."""


class SatelliteImageNotFoundError(LookupError):
    """Raised when the requested Sentinel-2 image is not found for the forest boundary."""


class SatelliteVisualizationError(RuntimeError):
    """Raised when Earth Engine map visualization or tile fetching fails."""


class TileSessionError(PermissionError):
    """Raised when a tile proxy token is invalid or does not match the requested resource."""


class TileSessionExpiredError(TileSessionError):
    """Raised when a previously issued tile proxy session has expired."""


@dataclass(frozen=True)
class _TileSession:
    token: str
    forest_id: str
    image_id: str
    boundary_hash: str
    map_name: str
    metadata: SatelliteImageMetadata
    expires_at: str | None
    created_monotonic: float
    expires_monotonic: float


class _BoundedTileStore:
    """Thread-safe bounded in-memory registry for active EE map sessions and PNG tiles."""

    def __init__(
        self,
        *,
        max_sessions: int = MAX_CACHED_SESSIONS,
        max_tiles: int = MAX_CACHED_TILE_BYTES,
    ) -> None:
        self._lock = threading.Lock()
        self._sessions: OrderedDict[str, _TileSession] = OrderedDict()
        self._lookup: dict[tuple[str, str, str], str] = {}
        self._tiles: OrderedDict[tuple[str, int, int, int], bytes] = OrderedDict()
        self._max_sessions = max_sessions
        self._max_tiles = max_tiles

    def _evict_session_locked(self, token: str) -> None:
        removed = self._sessions.pop(token, None)
        if removed is not None:
            key = (removed.forest_id, removed.image_id, removed.boundary_hash)
            if self._lookup.get(key) == token:
                self._lookup.pop(key, None)
            stale_tile_keys = [tk for tk in self._tiles if tk[0] == token]
            for tk in stale_tile_keys:
                self._tiles.pop(tk, None)

    def _purge_expired_locked(self, now: float) -> None:
        expired_tokens = [
            tok for tok, sess in self._sessions.items() if now >= sess.expires_monotonic
        ]
        for tok in expired_tokens:
            self._evict_session_locked(tok)

    def get_reusable_session(
        self, forest_id: str, image_id: str, boundary_hash: str
    ) -> _TileSession | None:
        now = time.monotonic()
        lookup_key = (forest_id, image_id, boundary_hash)
        with self._lock:
            self._purge_expired_locked(now)
            token = self._lookup.get(lookup_key)
            if not token:
                return None
            session = self._sessions.get(token)
            if (
                session is None
                or (session.expires_monotonic - now) <= TILE_SESSION_REUSE_MARGIN_SECONDS
            ):
                return None
            self._sessions.move_to_end(token)
            return session

    def register_session(
        self,
        *,
        forest_id: str,
        image_id: str,
        boundary_hash: str,
        map_name: str,
        metadata: SatelliteImageMetadata,
        expires_at: str | None,
    ) -> _TileSession:
        now = time.monotonic()
        token = secrets.token_urlsafe(24)
        session = _TileSession(
            token=token,
            forest_id=forest_id,
            image_id=image_id,
            boundary_hash=boundary_hash,
            map_name=map_name,
            metadata=metadata,
            expires_at=expires_at,
            created_monotonic=now,
            expires_monotonic=now + TILE_SESSION_TTL_SECONDS,
        )
        lookup_key = (forest_id, image_id, boundary_hash)
        with self._lock:
            self._purge_expired_locked(now)
            previous_token = self._lookup.get(lookup_key)
            if previous_token:
                self._evict_session_locked(previous_token)
            while len(self._sessions) >= self._max_sessions:
                oldest_token, _ = self._sessions.popitem(last=False)
                stale_keys = [k for k, v in self._lookup.items() if v == oldest_token]
                for k in stale_keys:
                    self._lookup.pop(k, None)
                for tk in [tk for tk in self._tiles if tk[0] == oldest_token]:
                    self._tiles.pop(tk, None)
            self._sessions[token] = session
            self._lookup[lookup_key] = token
        return session

    def resolve_session(
        self, *, token: str, forest_id: str, image_id: str
    ) -> _TileSession:
        now = time.monotonic()
        with self._lock:
            session = self._sessions.get(token)
            if session is None:
                raise TileSessionError("Invalid or unrecognized satellite tile session.")
            if not (
                secrets.compare_digest(session.forest_id, forest_id)
                and secrets.compare_digest(session.image_id, image_id)
            ):
                raise TileSessionError(
                    "Tile session token does not match the requested forest or image."
                )
            if now >= session.expires_monotonic:
                self._evict_session_locked(token)
                raise TileSessionExpiredError(
                    "Satellite tile session has expired. Reload the visualization to continue."
                )
            self._sessions.move_to_end(token)
            return session

    def get_cached_tile(self, token: str, z: int, x: int, y: int) -> bytes | None:
        tile_key = (token, z, x, y)
        with self._lock:
            payload = self._tiles.get(tile_key)
            if payload is not None:
                self._tiles.move_to_end(tile_key)
            return payload

    def cache_tile(self, token: str, z: int, x: int, y: int, payload: bytes) -> None:
        if not payload:
            return
        tile_key = (token, z, x, y)
        with self._lock:
            if token not in self._sessions:
                return
            self._tiles[tile_key] = payload
            self._tiles.move_to_end(tile_key)
            while len(self._tiles) > self._max_tiles:
                self._tiles.popitem(last=False)

    def clear(self) -> None:
        with self._lock:
            self._sessions.clear()
            self._lookup.clear()
            self._tiles.clear()


_tile_store = _BoundedTileStore()


def _hash_geometry(boundary_geometry: dict[str, Any]) -> str:
    canonical = json.dumps(boundary_geometry, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _build_visualization_response(
    *,
    forest_id: uuid.UUID,
    forest_name: str,
    session: _TileSession,
    tile_url_builder: Callable[[str, str], str],
) -> SatelliteVisualizationResponse:
    meta = session.metadata
    return SatelliteVisualizationResponse(
        forest_id=forest_id,
        forest_name=forest_name,
        image_id=meta.image_id,
        acquisition_date=meta.acquisition_date,
        acquisition_timestamp=meta.acquisition_timestamp,
        cloud_percentage=meta.cloud_percentage,
        cloud_percentage_scope="scene_level",
        mgrs_tile=meta.mgrs_tile,
        spacecraft_name=meta.spacecraft_name,
        product_id=meta.product_id,
        dataset=SENTINEL2_COLLECTION_ID,
        visualization=RgbVisualizationConfig(**TRUE_COLOR_VIS_PARAMS),
        tile_url_template=tile_url_builder(meta.image_id, session.token),
        tile_delivery="backend_proxy",
        tile_size=TILE_SIZE_PX,
        expires_at=session.expires_at,
    )


class SatelliteVisualizationService:
    """Service for preparing clipped Sentinel-2 RGB visualizations and proxying EE tiles."""

    @staticmethod
    def clear_cache_for_tests() -> None:
        """Clear in-memory tile sessions and cached bytes between isolated tests."""
        _tile_store.clear()

    @staticmethod
    def validate_image_id(image_id: str) -> str:
        cleaned = (image_id or "").strip()
        if not cleaned or not IMAGE_ID_PATTERN.fullmatch(cleaned):
            raise InvalidImageIdError(
                "Invalid Sentinel-2 image identifier format."
            )
        return cleaned

    @staticmethod
    def validate_tile_coordinates(z: int, x: int, y: int) -> None:
        if z < 0 or z > MAX_TILE_ZOOM:
            raise ValueError(f"Tile zoom z must be between 0 and {MAX_TILE_ZOOM}.")
        axis_limit = 1 << z
        if x < 0 or x >= axis_limit or y < 0 or y >= axis_limit:
            raise ValueError(
                f"Tile coordinates ({x}, {y}) are out of bounds for zoom level {z}."
            )

    @staticmethod
    def create_visualization_sync(
        *,
        forest_id: uuid.UUID,
        forest_name: str,
        boundary_geometry: dict[str, Any] | None,
        image_id: str,
        tile_url_builder: Callable[[str, str], str],
    ) -> SatelliteVisualizationResponse:
        """Validate geometry and image, clip to polygon, and prepare EE RGB tile map."""
        valid_image_id = SatelliteVisualizationService.validate_image_id(image_id)
        SatelliteImageryService.validate_forest_geometry(boundary_geometry)
        assert boundary_geometry is not None

        boundary_hash = _hash_geometry(boundary_geometry)
        forest_id_str = str(forest_id)
        cached = _tile_store.get_reusable_session(
            forest_id_str, valid_image_id, boundary_hash
        )
        if cached is not None:
            return _build_visualization_response(
                forest_id=forest_id,
                forest_name=forest_name,
                session=cached,
                tile_url_builder=tile_url_builder,
            )

        SatelliteImageryService._ensure_ee_initialized()
        ee_geometry = geojson_polygon_to_ee_geometry(boundary_geometry)

        try:
            matching_collection = (
                ee.ImageCollection(SENTINEL2_COLLECTION_ID)
                .filterBounds(ee_geometry)
                .filter(ee.Filter.eq("system:index", valid_image_id))
            )

            raw_info = ee.Algorithms.If(
                matching_collection.size().gt(0),
                ee.Image(matching_collection.first()).toDictionary(
                    SENTINEL2_METADATA_PROPERTIES
                ),
                None,
            ).getInfo()

            if not isinstance(raw_info, dict) or not raw_info.get("system:index"):
                raise SatelliteImageNotFoundError(
                    f"Sentinel-2 image '{valid_image_id}' was not found intersecting forest '{forest_id}'."
                )

            metadata = SatelliteImageryService._parse_image_metadata(raw_info)
            if metadata is None or metadata.image_id != valid_image_id:
                raise SatelliteImageNotFoundError(
                    f"Sentinel-2 image '{valid_image_id}' metadata is incomplete or mismatched."
                )

            selected_image = ee.Image(matching_collection.first())
            clipped_image = selected_image.clip(ee_geometry)
            map_result = clipped_image.getMapId(TRUE_COLOR_VIS_PARAMS)
        except SatelliteImageNotFoundError:
            raise
        except Exception as exc:
            logger.exception(
                "Earth Engine visualization generation failed for forest %s image %s",
                forest_id,
                valid_image_id,
            )
            raise SatelliteVisualizationError(
                "Failed to generate Sentinel-2 satellite visualization from Google Earth Engine."
            ) from exc

        map_name = map_result.get("mapid") if isinstance(map_result, dict) else None
        if not isinstance(map_name, str) or not map_name.strip():
            raise SatelliteVisualizationError(
                "Google Earth Engine did not return a valid map identifier."
            )

        expires_raw = (
            map_result.get("expires_at") if isinstance(map_result, dict) else None
        )
        expires_at = str(expires_raw) if expires_raw else None

        session = _tile_store.register_session(
            forest_id=forest_id_str,
            image_id=valid_image_id,
            boundary_hash=boundary_hash,
            map_name=map_name.strip(),
            metadata=metadata,
            expires_at=expires_at,
        )

        return _build_visualization_response(
            forest_id=forest_id,
            forest_name=forest_name,
            session=session,
            tile_url_builder=tile_url_builder,
        )

    @staticmethod
    def fetch_tile_bytes_sync(
        *,
        forest_id: uuid.UUID,
        image_id: str,
        tile_token: str,
        z: int,
        x: int,
        y: int,
    ) -> bytes:
        """Fetch an authorized, previously generated clipped Sentinel-2 tile via Earth Engine."""
        valid_image_id = SatelliteVisualizationService.validate_image_id(image_id)
        SatelliteVisualizationService.validate_tile_coordinates(z, x, y)
        session = _tile_store.resolve_session(
            token=tile_token,
            forest_id=str(forest_id),
            image_id=valid_image_id,
        )

        cached_tile = _tile_store.get_cached_tile(session.token, z, x, y)
        if cached_tile is not None:
            return cached_tile

        SatelliteImageryService._ensure_ee_initialized()

        try:
            tile_fetcher = ee.data.TileFetcher(url_format="", map_name=session.map_name)
            tile_bytes = tile_fetcher.fetch_tile(x=x, y=y, z=z)
        except Exception as exc:
            logger.exception(
                "Earth Engine tile fetch failed for forest %s image %s z=%s x=%s y=%s",
                forest_id,
                valid_image_id,
                z,
                x,
                y,
            )
            raise SatelliteVisualizationError(
                "Failed to fetch satellite raster tile from Google Earth Engine."
            ) from exc

        if not isinstance(tile_bytes, (bytes, bytearray)) or len(tile_bytes) == 0:
            raise SatelliteVisualizationError(
                "Google Earth Engine returned an empty raster tile."
            )

        payload = bytes(tile_bytes)
        _tile_store.cache_tile(session.token, z, x, y, payload)
        return payload
