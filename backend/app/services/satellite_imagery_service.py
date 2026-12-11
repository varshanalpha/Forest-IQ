import logging
import math
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any

import ee

from app.core.earth_engine import initialize_earth_engine, is_earth_engine_initialized
from app.schemas.satellite_imagery import (
    DateRangeResponse,
    SatelliteImageMetadata,
    SatelliteImagesResponse,
)

logger = logging.getLogger(__name__)

SENTINEL2_COLLECTION_ID = "COPERNICUS/S2_SR_HARMONIZED"
DEFAULT_LOOKBACK_DAYS = 90
SENTINEL2_METADATA_PROPERTIES = [
    "system:index",
    "system:time_start",
    "CLOUDY_PIXEL_PERCENTAGE",
    "MGRS_TILE",
    "SPACECRAFT_NAME",
    "PRODUCT_ID",
]


class ForestGeometryError(ValueError):
    """Raised when a forest record is missing valid WGS84 Polygon geometry."""


class SatelliteImageryServiceError(RuntimeError):
    """Raised when Google Earth Engine initialization or retrieval fails."""


def _validate_polygon_coordinates(boundary_geometry: dict[str, Any] | None) -> list[Any]:
    if not isinstance(boundary_geometry, dict):
        raise ForestGeometryError("Forest area boundary geometry is missing.")

    if boundary_geometry.get("type") != "Polygon":
        raise ForestGeometryError("Forest area boundary geometry must be a Polygon.")

    coords = boundary_geometry.get("coordinates")
    if not isinstance(coords, list) or len(coords) == 0:
        raise ForestGeometryError(
            "Forest area boundary geometry contains no coordinate rings."
        )

    exterior_ring = coords[0]
    if not isinstance(exterior_ring, list) or len(exterior_ring) < 4:
        raise ForestGeometryError(
            "Forest area exterior ring must contain at least 4 coordinates."
        )

    for ring in coords:
        if not isinstance(ring, list) or len(ring) < 4:
            raise ForestGeometryError("Each polygon ring must contain at least 4 coordinates.")
        for point in ring:
            if not isinstance(point, (list, tuple)) or len(point) < 2:
                raise ForestGeometryError(
                    "Polygon coordinates must be [longitude, latitude] pairs."
                )
            lon, lat = point[0], point[1]
            if (
                isinstance(lon, bool)
                or isinstance(lat, bool)
                or not isinstance(lon, (int, float))
                or not isinstance(lat, (int, float))
                or not math.isfinite(lon)
                or not math.isfinite(lat)
            ):
                raise ForestGeometryError("Polygon coordinates must be finite numbers.")
            if lon < -180 or lon > 180 or lat < -90 or lat > 90:
                raise ForestGeometryError(
                    "Polygon coordinates are outside WGS84 bounds."
                )

    return coords


def geojson_polygon_to_ee_geometry(
    boundary_geometry: dict[str, Any] | None,
) -> ee.Geometry:
    """Validate WGS84 GeoJSON Polygon geometry and convert to an Earth Engine Polygon."""
    coords = _validate_polygon_coordinates(boundary_geometry)
    # Explicit EPSG:4326 planar edges match stored PostGIS WGS84 GeoJSON rings
    return ee.Geometry.Polygon(coords, "EPSG:4326", False)


class SatelliteImageryService:
    """Service for querying Sentinel-2 SR Harmonized metadata via Google Earth Engine."""

    @staticmethod
    def resolve_date_range(
        start_date: date | None,
        end_date: date | None,
        *,
        today: date | None = None,
    ) -> tuple[date, date]:
        current_date = today or datetime.now(timezone.utc).date()
        resolved_end = end_date or current_date
        resolved_start = start_date or (
            resolved_end - timedelta(days=DEFAULT_LOOKBACK_DAYS)
        )

        if resolved_start > current_date or resolved_end > current_date:
            raise ValueError(
                "Requested date range cannot include future dates beyond today."
            )

        if resolved_start >= resolved_end:
            raise ValueError(
                "start_date must be earlier than end_date (end_date is exclusive in Earth Engine)."
            )

        return resolved_start, resolved_end

    @staticmethod
    def validate_forest_geometry(boundary_geometry: dict[str, Any] | None) -> None:
        _validate_polygon_coordinates(boundary_geometry)

    @staticmethod
    def _ensure_ee_initialized() -> None:
        if is_earth_engine_initialized():
            return
        if not initialize_earth_engine():
            raise SatelliteImageryServiceError(
                "Google Earth Engine client is not initialized or credentials are unavailable."
            )

    @staticmethod
    def _parse_image_metadata(raw_props: dict[str, Any]) -> SatelliteImageMetadata | None:
        image_id = raw_props.get("system:index")
        timestamp_ms = raw_props.get("system:time_start")
        if not image_id or timestamp_ms is None:
            return None

        acq_ts = int(timestamp_ms)
        acq_date = (
            datetime.fromtimestamp(acq_ts / 1000.0, tz=timezone.utc)
            .date()
            .isoformat()
        )

        cloud_raw = raw_props.get("CLOUDY_PIXEL_PERCENTAGE")
        cloud_pct = float(cloud_raw) if cloud_raw is not None else None

        mgrs_raw = raw_props.get("MGRS_TILE")
        spacecraft_raw = raw_props.get("SPACECRAFT_NAME")
        product_raw = raw_props.get("PRODUCT_ID")

        return SatelliteImageMetadata(
            image_id=str(image_id),
            acquisition_date=acq_date,
            acquisition_timestamp=acq_ts,
            cloud_percentage=cloud_pct,
            mgrs_tile=str(mgrs_raw) if mgrs_raw is not None else None,
            spacecraft_name=str(spacecraft_raw) if spacecraft_raw is not None else None,
            product_id=str(product_raw) if product_raw is not None else None,
        )

    @staticmethod
    def list_sentinel2_images_sync(
        *,
        forest_id: uuid.UUID,
        forest_name: str,
        boundary_geometry: dict[str, Any] | None,
        start_date: date,
        end_date: date,
        page: int,
        page_size: int,
    ) -> SatelliteImagesResponse:
        """Execute bounded, paginated Sentinel-2 metadata query against Earth Engine."""
        SatelliteImageryService._ensure_ee_initialized()
        ee_geometry = geojson_polygon_to_ee_geometry(boundary_geometry)

        start_str = start_date.isoformat()
        end_str = end_date.isoformat()

        try:
            collection = (
                ee.ImageCollection(SENTINEL2_COLLECTION_ID)
                .filterBounds(ee_geometry)
                .filterDate(start_str, end_str)
                .sort("system:time_start", False)
            )

            total_images = int(collection.size().getInfo() or 0)
            total_pages = math.ceil(total_images / page_size) if total_images > 0 else 0
            offset = (page - 1) * page_size

            images: list[SatelliteImageMetadata] = []
            if total_images > 0 and offset < total_images:
                fetch_count = min(page_size, total_images - offset)
                page_raw_items = (
                    collection.toList(fetch_count, offset)
                    .map(lambda item: ee.Image(item).toDictionary(SENTINEL2_METADATA_PROPERTIES))
                    .getInfo()
                )
                for raw_item in page_raw_items or []:
                    if isinstance(raw_item, dict):
                        parsed = SatelliteImageryService._parse_image_metadata(raw_item)
                        if parsed is not None:
                            images.append(parsed)
        except ForestGeometryError:
            raise
        except Exception as exc:
            logger.exception(
                "Earth Engine Sentinel-2 query failed for forest %s", forest_id
            )
            raise SatelliteImageryServiceError(
                f"Failed to retrieve Sentinel-2 metadata from Google Earth Engine: {exc}"
            ) from exc

        message = None
        if total_images == 0:
            message = (
                "No matching Sentinel-2 images were found for this forest boundary "
                "in the requested date range."
            )
        elif len(images) == 0 and offset >= total_images:
            message = (
                f"Page {page} exceeds available results ({total_pages} total page(s))."
            )

        return SatelliteImagesResponse(
            forest_id=forest_id,
            forest_name=forest_name,
            dataset=SENTINEL2_COLLECTION_ID,
            date_range=DateRangeResponse(
                start_date=start_str,
                end_date=end_str,
                end_date_exclusive=True,
            ),
            total_images=total_images,
            returned_count=len(images),
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            has_next=total_pages > 0 and page < total_pages,
            has_previous=page > 1 and total_images > 0,
            cloud_percentage_scope="scene_level",
            images=images,
            message=message,
        )
