from datetime import datetime, timezone
from decimal import Decimal
import os
from types import SimpleNamespace
from unittest.mock import MagicMock
import uuid

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://postgres:test_password@localhost:5432/forest_iq",
)
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")

from fastapi.testclient import TestClient

from app.core.database import get_db
from app.main import app
from app.models.forest_area import ForestArea
from app.repositories.forest_area_repository import ForestAreaRecordRow
from app.services import satellite_imagery_service, satellite_visualization_service
from app.services.satellite_imagery_service import SENTINEL2_COLLECTION_ID
from app.services.satellite_visualization_service import (
    SatelliteVisualizationService,
    TRUE_COLOR_VIS_PARAMS,
)

SAMPLE_POLYGON = {
    "type": "Polygon",
    "coordinates": [
        [
            [76.72, 11.39],
            [76.74, 11.39],
            [76.74, 11.41],
            [76.72, 11.41],
            [76.72, 11.39],
        ]
    ],
}

SAMPLE_IMAGE_ID = "20261123T051121_20261123T052047_T43PFN"
SAMPLE_PNG_BYTES = b"\x89PNG\r\n\x1a\nFAKE_TILE_BYTES"


def _make_record_row(
    forest_id: uuid.UUID,
    *,
    name: str = "Nilgiri Buffer East",
    boundary: dict | None = SAMPLE_POLYGON,
) -> ForestAreaRecordRow:
    now = datetime.now(timezone.utc)
    model = ForestArea(
        id=forest_id,
        name=name,
        description="Test forest boundary",
        area_hectares=Decimal("59.8400"),
        area_sq_km=Decimal("0.598400"),
        vertex_count=4,
        status="registered",
        created_at=now,
        updated_at=now,
    )
    return ForestAreaRecordRow(
        model=model,
        boundary_geometry=boundary,
        centroid_longitude=76.73 if boundary else None,
        centroid_latitude=11.40 if boundary else None,
    )


class _FakeEEExpr:
    def __init__(self, value=None):
        self._value = value

    def gt(self, _other):
        return bool((self._value or 0) > 0)

    def getInfo(self):
        return self._value


class _FakeImage:
    def __init__(self, metadata: dict | None, recorded: dict, *, fail_map_id: bool = False):
        self._metadata = metadata
        self._recorded = recorded
        self._fail_map_id = fail_map_id

    def toDictionary(self, properties):
        self._recorded["props_requested"] = list(properties)
        return self._metadata

    def clip(self, ee_geometry):
        self._recorded["clip_geometry"] = ee_geometry
        return self

    def getMapId(self, vis_params):
        self._recorded["map_id_calls"] = self._recorded.get("map_id_calls", 0) + 1
        self._recorded["vis_params"] = dict(vis_params)
        if self._fail_map_id:
            raise RuntimeError("Earth Engine compute error")
        return {
            "mapid": "projects/test-project/maps/mock-map-hash",
            "token": "",
        }


class _FakeCollection:
    def __init__(
        self,
        dataset: str,
        metadata: dict | None,
        recorded: dict,
        *,
        fail_map_id: bool = False,
    ):
        self._dataset = dataset
        self._metadata = metadata
        self._recorded = recorded
        self._fail_map_id = fail_map_id
        self._recorded["dataset"] = dataset

    def filterBounds(self, ee_geometry):
        self._recorded["bounds_geometry"] = ee_geometry
        return self

    def filter(self, ee_filter):
        self._recorded["filter"] = ee_filter
        return self

    def size(self):
        return _FakeEEExpr(1 if self._metadata else 0)

    def first(self):
        return _FakeImage(
            self._metadata, self._recorded, fail_map_id=self._fail_map_id
        )


def _patch_fake_ee(
    monkeypatch,
    *,
    metadata: dict | None,
    recorded: dict,
    fail_map_id: bool = False,
    tile_bytes: bytes = SAMPLE_PNG_BYTES,
):
    class _FakeTileFetcher:
        def __init__(self, url_format="", map_name=None):
            recorded["fetched_map_name"] = map_name

        def fetch_tile(self, *, x, y, z):
            recorded.setdefault("fetched_tiles", []).append((z, x, y))
            return tile_bytes

    fake_ee = SimpleNamespace(
        ImageCollection=lambda dataset: _FakeCollection(
            dataset, metadata, recorded, fail_map_id=fail_map_id
        ),
        Image=lambda img: img,
        Filter=SimpleNamespace(eq=lambda field, val: ("EQ", field, val)),
        Algorithms=SimpleNamespace(
            If=lambda cond, truthy, falsy: _FakeEEExpr(truthy if cond else falsy)
        ),
        Geometry=SimpleNamespace(
            Polygon=lambda coords, proj, geodesic: ("EE_POLY", coords, proj, geodesic)
        ),
        data=SimpleNamespace(TileFetcher=_FakeTileFetcher),
    )

    monkeypatch.setattr(
        satellite_imagery_service, "is_earth_engine_initialized", lambda: True
    )
    monkeypatch.setattr(satellite_imagery_service, "ee", fake_ee)
    monkeypatch.setattr(satellite_visualization_service, "ee", fake_ee)


def test_visualization_success_clipping_vis_params_and_tile_proxy(monkeypatch):
    SatelliteVisualizationService.clear_cache_for_tests()
    forest_id = uuid.uuid4()
    row = _make_record_row(forest_id)
    recorded = {}

    sample_meta = {
        "system:index": SAMPLE_IMAGE_ID,
        "system:time_start": 1795411550854,
        "CLOUDY_PIXEL_PERCENTAGE": 0.186936,
        "MGRS_TILE": "43PFN",
        "SPACECRAFT_NAME": "Sentinel-2C",
        "PRODUCT_ID": "S2C_MSIL2A_20261123T051121_N0512_R019_T43PFN_20261123T090116",
    }
    _patch_fake_ee(monkeypatch, metadata=sample_meta, recorded=recorded)
    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
        lambda db, forest_id: row,
    )

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            res = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res.status_code == 200
            body = res.json()

            assert body["forest_id"] == str(forest_id)
            assert body["forest_name"] == "Nilgiri Buffer East"
            assert body["image_id"] == SAMPLE_IMAGE_ID
            assert body["acquisition_date"] == "2026-11-23"
            assert body["spacecraft_name"] == "Sentinel-2C"
            assert body["dataset"] == SENTINEL2_COLLECTION_ID
            assert body["visualization"] == {
                "type": "true_color_rgb",
                **TRUE_COLOR_VIS_PARAMS,
            }
            assert body["tile_delivery"] == "backend_proxy"
            assert body["tile_size"] == 256
            assert body["expires_at"] is None
            assert "/tiles/{z}/{x}/{y}?token=" in body["tile_url_template"]
            assert "earthengine.googleapis.com" not in body["tile_url_template"]
            assert "forestry-516417" not in res.text

            # Verify EE collection, image filter, polygon clipping, and RGB vis params
            assert recorded["dataset"] == SENTINEL2_COLLECTION_ID
            assert recorded["filter"] == ("EQ", "system:index", SAMPLE_IMAGE_ID)
            assert recorded["bounds_geometry"] == (
                "EE_POLY",
                SAMPLE_POLYGON["coordinates"],
                "EPSG:4326",
                False,
            )
            assert recorded["clip_geometry"] == recorded["bounds_geometry"]
            assert recorded["vis_params"] == TRUE_COLOR_VIS_PARAMS
            assert recorded["map_id_calls"] == 1

            # Second call with same forest & image reuses active session without duplicate getMapId
            res2 = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res2.status_code == 200
            assert recorded["map_id_calls"] == 1

            # Fetch PNG tile via returned scoped proxy URL
            tile_url = body["tile_url_template"].replace(
                "http://testserver", ""
            ).replace("{z}/{x}/{y}", "14/11683/7670")
            tile_res = client.get(tile_url)
            assert tile_res.status_code == 200
            assert tile_res.headers["content-type"] == "image/png"
            assert tile_res.content == SAMPLE_PNG_BYTES
            assert recorded["fetched_map_name"] == "projects/test-project/maps/mock-map-hash"

            # Tile proxy security checks: wrong token -> 403, mismatched forest -> 403, invalid coords -> 422
            bad_tok_res = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/tiles/14/11683/7670",
                params={"token": "unrecognized-arbitrary-token-12345"},
            )
            assert bad_tok_res.status_code == 403

            other_forest = uuid.uuid4()
            token_val = tile_url.split("token=")[1]
            cross_forest_res = client.get(
                f"/api/forest-areas/{other_forest}/satellite-images/{SAMPLE_IMAGE_ID}/tiles/14/11683/7670",
                params={"token": token_val},
            )
            assert cross_forest_res.status_code == 403

            bad_xyz_res = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/tiles/2/999/0",
                params={"token": token_val},
            )
            assert bad_xyz_res.status_code == 422
    finally:
        app.dependency_overrides.clear()
        SatelliteVisualizationService.clear_cache_for_tests()


def test_visualization_validation_and_error_cases(monkeypatch):
    SatelliteVisualizationService.clear_cache_for_tests()
    forest_id = uuid.uuid4()
    recorded = {}

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            # 1. Invalid forest UUID -> 422
            res_bad_uuid = client.get(
                f"/api/forest-areas/not-a-uuid/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res_bad_uuid.status_code == 422

            # 2. Invalid image ID -> 422
            res_bad_img = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/bad!/visualization"
            )
            assert res_bad_img.status_code == 422

            # 3. Forest not found -> 404
            monkeypatch.setattr(
                "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
                lambda db, forest_id: None,
            )
            res_not_found = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res_not_found.status_code == 404

            # 4. Missing forest geometry -> 422
            monkeypatch.setattr(
                "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
                lambda db, forest_id: _make_record_row(forest_id, boundary=None),
            )
            res_missing_geom = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res_missing_geom.status_code == 422

            # 5. Invalid forest geometry (Point instead of Polygon) -> 422
            monkeypatch.setattr(
                "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
                lambda db, forest_id: _make_record_row(
                    forest_id,
                    boundary={"type": "Point", "coordinates": [76.73, 11.40]},
                ),
            )
            res_bad_geom = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res_bad_geom.status_code == 422

            # 6. Image not found in Sentinel-2 collection -> 404
            monkeypatch.setattr(
                "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
                lambda db, forest_id: _make_record_row(forest_id),
            )
            _patch_fake_ee(monkeypatch, metadata=None, recorded=recorded)
            res_img_missing = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res_img_missing.status_code == 404

            # 7. Earth Engine getMapId failure -> 502
            sample_meta = {
                "system:index": SAMPLE_IMAGE_ID,
                "system:time_start": 1795411550854,
                "CLOUDY_PIXEL_PERCENTAGE": 0.2,
                "SPACECRAFT_NAME": "Sentinel-2C",
            }
            _patch_fake_ee(
                monkeypatch, metadata=sample_meta, recorded=recorded, fail_map_id=True
            )
            res_ee_err = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images/{SAMPLE_IMAGE_ID}/visualization"
            )
            assert res_ee_err.status_code == 502
    finally:
        app.dependency_overrides.clear()
        SatelliteVisualizationService.clear_cache_for_tests()
