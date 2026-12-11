import os
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import uuid

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://postgres:test_password@localhost:5432/forest_iq",
)
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.core.database import get_db
from app.main import app
from app.models.forest_area import ForestArea
from app.repositories.forest_area_repository import ForestAreaRecordRow
from app.services import satellite_imagery_service
from app.services.satellite_imagery_service import (
    ForestGeometryError,
    SENTINEL2_COLLECTION_ID,
    SatelliteImageryService,
    geojson_polygon_to_ee_geometry,
)

SAMPLE_POLYGON = {
    "type": "Polygon",
    "coordinates": [
        [
            [76.94, 11.00],
            [76.96, 11.00],
            [76.96, 11.02],
            [76.94, 11.02],
            [76.94, 11.00],
        ]
    ],
}


def _make_record_row(
    forest_id: uuid.UUID,
    *,
    name: str = "Nilgiri Core Reserve",
    boundary: dict | None = SAMPLE_POLYGON,
) -> ForestAreaRecordRow:
    now = datetime.now(timezone.utc)
    model = ForestArea(
        id=forest_id,
        name=name,
        description="Test forest boundary",
        area_hectares=Decimal("456.7765"),
        area_sq_km=Decimal("4.567765"),
        vertex_count=4,
        status="registered",
        created_at=now,
        updated_at=now,
    )
    return ForestAreaRecordRow(
        model=model,
        boundary_geometry=boundary,
        centroid_longitude=76.95 if boundary else None,
        centroid_latitude=11.01 if boundary else None,
    )


class _FakeEEVal:
    def __init__(self, value):
        self._value = value

    def getInfo(self):
        return self._value


class _FakeEEList:
    def __init__(self, items, recorded):
        self._items = items
        self._recorded = recorded

    def map(self, fn):
        self._recorded["mapped"] = True
        return _FakeEEVal(self._items)


class _FakeEECollection:
    def __init__(self, total_count: int, page_items: list[dict], recorded: dict):
        self._total = total_count
        self._page_items = page_items
        self._recorded = recorded

    def filterBounds(self, geom):
        self._recorded["bounds_geom"] = geom
        return self

    def filterDate(self, start_str, end_str):
        self._recorded["filter_date"] = (start_str, end_str)
        return self

    def sort(self, prop, ascending=True):
        self._recorded["sort"] = (prop, ascending)
        return self

    def size(self):
        return _FakeEEVal(self._total)

    def toList(self, count, offset=0):
        self._recorded["to_list"] = (count, offset)
        return _FakeEEList(self._page_items, self._recorded)


def test_geojson_polygon_to_ee_geometry_conversion(monkeypatch):
    captured = {}

    def fake_ee_polygon(coords, proj, geodesic):
        captured["coords"] = coords
        captured["proj"] = proj
        captured["geodesic"] = geodesic
        return {"mock_geom": True, "proj": proj}

    monkeypatch.setattr(satellite_imagery_service.ee.Geometry, "Polygon", fake_ee_polygon)

    result = geojson_polygon_to_ee_geometry(SAMPLE_POLYGON)
    assert result == {"mock_geom": True, "proj": "EPSG:4326"}
    assert captured["coords"] == SAMPLE_POLYGON["coordinates"]
    assert captured["proj"] == "EPSG:4326"
    assert captured["geodesic"] is False

    import pytest

    with pytest.raises(ForestGeometryError):
        geojson_polygon_to_ee_geometry(None)

    with pytest.raises(ForestGeometryError):
        geojson_polygon_to_ee_geometry({"type": "Point", "coordinates": [76.95, 11.01]})


def test_satellite_images_endpoint_valid_and_pagination(monkeypatch):
    from unittest.mock import MagicMock

    forest_id = uuid.uuid4()
    row = _make_record_row(forest_id)
    recorded = {}

    sample_items = [
        {
            "system:index": "20261208T051219_20261208T052441_T43PGN",
            "system:time_start": 1796707551572,
            "CLOUDY_PIXEL_PERCENTAGE": 17.519614,
            "MGRS_TILE": "43PGN",
            "SPACECRAFT_NAME": "Sentinel-2B",
            "PRODUCT_ID": "S2B_MSIL2A_20261208T051219_N0513_R019_T43PGN_20261208T084600",
        },
        {
            "system:index": "20261203T051201_20261203T052517_T43PGN",
            "system:time_start": 1796275548393,
            "CLOUDY_PIXEL_PERCENTAGE": 79.36,
            "MGRS_TILE": None,
            "SPACECRAFT_NAME": "Sentinel-2C",
            "PRODUCT_ID": None,
        },
    ]

    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
        lambda db, forest_id: row,
    )
    monkeypatch.setattr(
        satellite_imagery_service, "is_earth_engine_initialized", lambda: True
    )
    monkeypatch.setattr(
        satellite_imagery_service.ee.Geometry,
        "Polygon",
        lambda coords, proj, geodesic: ("POLY", proj, geodesic),
    )
    monkeypatch.setattr(
        satellite_imagery_service.ee,
        "ImageCollection",
        lambda dataset: _FakeEECollection(5, sample_items, recorded),
    )

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            res = client.get(
                f"/api/forest-areas/{forest_id}/satellite-images",
                params={
                    "start_date": "2026-09-01",
                    "end_date": "2026-12-10",
                    "page": 2,
                    "page_size": 2,
                },
            )
            assert res.status_code == 200
            body = res.json()
            assert body["forest_id"] == str(forest_id)
            assert body["forest_name"] == "Nilgiri Core Reserve"
            assert body["dataset"] == SENTINEL2_COLLECTION_ID
            assert body["date_range"] == {
                "start_date": "2026-09-01",
                "end_date": "2026-12-10",
                "end_date_exclusive": True,
            }
            assert body["total_images"] == 5
            assert body["returned_count"] == 2
            assert body["page"] == 2
            assert body["page_size"] == 2
            assert body["total_pages"] == 3
            assert body["has_next"] is True
            assert body["has_previous"] is True
            assert body["cloud_percentage_scope"] == "scene_level"

            # Pagination passed bounded slice to Earth Engine toList(count=2, offset=2)
            assert recorded["to_list"] == (2, 2)
            assert recorded["filter_date"] == ("2026-09-01", "2026-12-10")
            assert recorded["sort"] == ("system:time_start", False)

            img1, img2 = body["images"]
            assert img1["image_id"] == "20261208T051219_20261208T052441_T43PGN"
            assert img1["acquisition_date"] == "2026-12-08"
            assert img1["cloud_percentage"] == 17.519614
            assert img1["mgrs_tile"] == "43PGN"
            assert img2["mgrs_tile"] is None
            assert img2["product_id"] is None
    finally:
        app.dependency_overrides.clear()


def test_satellite_images_endpoint_empty_results(monkeypatch):
    from unittest.mock import MagicMock

    forest_id = uuid.uuid4()
    row = _make_record_row(forest_id)
    recorded = {}

    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
        lambda db, forest_id: row,
    )
    monkeypatch.setattr(
        satellite_imagery_service, "is_earth_engine_initialized", lambda: True
    )
    monkeypatch.setattr(
        satellite_imagery_service.ee.Geometry,
        "Polygon",
        lambda coords, proj, geodesic: ("POLY", proj, geodesic),
    )
    monkeypatch.setattr(
        satellite_imagery_service.ee,
        "ImageCollection",
        lambda dataset: _FakeEECollection(0, [], recorded),
    )

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            res = client.get(f"/api/forest-areas/{forest_id}/satellite-images")
            assert res.status_code == 200
            body = res.json()
            assert body["total_images"] == 0
            assert body["returned_count"] == 0
            assert body["total_pages"] == 0
            assert body["has_next"] is False
            assert body["has_previous"] is False
            assert body["images"] == []
            assert "No matching Sentinel-2 images" in body["message"]
            assert "to_list" not in recorded
    finally:
        app.dependency_overrides.clear()


def test_satellite_images_endpoint_error_and_validation_cases(monkeypatch):
    from unittest.mock import MagicMock

    missing_id = uuid.uuid4()
    no_geom_id = uuid.uuid4()
    valid_id = uuid.uuid4()

    def fake_get_by_id(db, forest_id):
        if forest_id == no_geom_id:
            return _make_record_row(no_geom_id, boundary=None)
        if forest_id == valid_id:
            return _make_record_row(valid_id)
        return None

    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.get_by_id",
        fake_get_by_id,
    )

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            # Invalid UUID -> 422
            res_bad_uuid = client.get("/api/forest-areas/not-a-uuid/satellite-images")
            assert res_bad_uuid.status_code == 422

            # Forest not found -> 404
            res_not_found = client.get(f"/api/forest-areas/{missing_id}/satellite-images")
            assert res_not_found.status_code == 404

            # Missing geometry -> 422
            res_no_geom = client.get(f"/api/forest-areas/{no_geom_id}/satellite-images")
            assert res_no_geom.status_code == 422
            assert "missing" in res_no_geom.json()["detail"].lower()

            # Invalid date format -> 422
            res_bad_fmt = client.get(
                f"/api/forest-areas/{valid_id}/satellite-images",
                params={"start_date": "12-01-2025"},
            )
            assert res_bad_fmt.status_code == 422

            # start_date >= end_date -> 422
            res_bad_range = client.get(
                f"/api/forest-areas/{valid_id}/satellite-images",
                params={"start_date": "2025-12-10", "end_date": "2025-12-01"},
            )
            assert res_bad_range.status_code == 422

            # Future date -> 422
            future_date = (datetime.now(timezone.utc).date() + timedelta(days=30)).isoformat()
            res_future = client.get(
                f"/api/forest-areas/{valid_id}/satellite-images",
                params={"end_date": future_date},
            )
            assert res_future.status_code == 422

            # Earth Engine API error -> 502
            monkeypatch.setattr(
                satellite_imagery_service, "is_earth_engine_initialized", lambda: True
            )
            monkeypatch.setattr(
                satellite_imagery_service.ee.Geometry,
                "Polygon",
                lambda coords, proj, geodesic: ("POLY", proj, geodesic),
            )

            def broken_collection(dataset):
                raise RuntimeError("Simulated EE service outage")

            monkeypatch.setattr(
                satellite_imagery_service.ee, "ImageCollection", broken_collection
            )

            res_ee_fail = client.get(
                f"/api/forest-areas/{valid_id}/satellite-images",
                params={"start_date": "2025-01-01", "end_date": "2025-02-01"},
            )
            assert res_ee_fail.status_code == 502
            assert "Simulated EE service outage" in res_ee_fail.json()["detail"]

            # Earth Engine timeout -> 504
            import time

            class _SlowCollection(_FakeEECollection):
                def size(self):
                    time.sleep(1.5)
                    return _FakeEEVal(0)

            monkeypatch.setattr(
                satellite_imagery_service.ee,
                "ImageCollection",
                lambda dataset: _SlowCollection(0, [], {}),
            )

            class _TimeoutSettings:
                EE_REQUEST_TIMEOUT_SECONDS = 0.05

            app.dependency_overrides[get_settings] = lambda: _TimeoutSettings()
            res_timeout = client.get(
                f"/api/forest-areas/{valid_id}/satellite-images",
                params={"start_date": "2025-01-01", "end_date": "2025-02-01"},
            )
            assert res_timeout.status_code == 504
            assert "timed out" in res_timeout.json()["detail"].lower()
    finally:
        app.dependency_overrides.clear()


def test_resolve_date_range_defaults():
    today = date(2026, 12, 11)
    start_d, end_d = SatelliteImageryService.resolve_date_range(None, None, today=today)
    assert end_d == today
    assert start_d == date(2026, 9, 12)
