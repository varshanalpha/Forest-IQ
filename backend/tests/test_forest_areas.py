import os
from datetime import datetime, timezone
from decimal import Decimal
import uuid

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://postgres:test_password@localhost:5432/forest_iq",
)
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")

from fastapi.testclient import TestClient
import pytest

from app.core.database import get_db
from app.main import app
from app.models.forest_area import ForestArea
from app.repositories.forest_area_repository import ForestAreaRecordRow
from app.utils.geometry import validate_and_normalize_polygon


def test_validate_and_normalize_polygon_valid():
    data = validate_and_normalize_polygon(
        {
            "type": "Feature",
            "geometry": {
                "type": "Polygon",
                "coordinates": [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]],
            },
        }
    )
    assert data.vertex_count == 4
    assert data.geojson_geometry["type"] == "Polygon"
    assert data.geojson_geometry["coordinates"][0][0] == data.geojson_geometry["coordinates"][0][-1]


def test_validate_and_normalize_polygon_rejects_bowtie():
    with pytest.raises(ValueError, match="Invalid polygon geometry"):
        validate_and_normalize_polygon(
            {
                "type": "Feature",
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[[0, 0], [2, 2], [2, 0], [0, 2], [0, 0]]],
                },
            }
        )


def test_validate_and_normalize_polygon_rejects_insufficient_vertices():
    with pytest.raises(ValueError, match="at least 4 coordinates"):
        validate_and_normalize_polygon(
            {
                "type": "Feature",
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[[0, 0], [1, 0], [0, 0]]],
                },
            }
        )


def test_create_forest_area_endpoint_validation_errors():
    from unittest.mock import MagicMock

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            # Empty whitespace name
            res_name = client.post(
                "/api/forest-areas",
                json={
                    "name": "   ",
                    "boundary": {
                        "type": "Feature",
                        "geometry": {
                            "type": "Polygon",
                            "coordinates": [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]],
                        },
                    },
                },
            )
            assert res_name.status_code == 422

            # Self-intersecting polygon
            res_geom = client.post(
                "/api/forest-areas",
                json={
                    "name": "Invalid Bowtie Reserve",
                    "boundary": {
                        "type": "Feature",
                        "geometry": {
                            "type": "Polygon",
                            "coordinates": [[[0, 0], [2, 2], [2, 0], [0, 2], [0, 0]]],
                        },
                    },
                },
            )
            assert res_geom.status_code == 422
            assert "Invalid polygon geometry" in res_geom.json()["detail"]
    finally:
        app.dependency_overrides.clear()


def test_create_and_list_forest_areas_service_integration(monkeypatch):
    from unittest.mock import MagicMock

    fake_id = uuid.uuid4()
    now = datetime.now(timezone.utc)
    fake_model = ForestArea(
        id=fake_id,
        name="Test Reserve",
        description=None,
        area_hectares=Decimal("123.0907"),
        area_sq_km=Decimal("1.230907"),
        vertex_count=4,
        status="registered",
        created_at=now,
        updated_at=now,
    )
    fake_row = ForestAreaRecordRow(
        model=fake_model,
        boundary_geometry={
            "type": "Polygon",
            "coordinates": [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]],
        },
        centroid_longitude=0.005,
        centroid_latitude=0.005,
    )

    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.create",
        lambda db, **kwargs: fake_row,
    )
    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.list_all",
        lambda db: [fake_row],
    )

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            res_create = client.post(
                "/api/forest-areas",
                json={
                    "name": "  Test Reserve  ",
                    "description": "   ",
                    "boundary": {
                        "type": "Feature",
                        "geometry": {
                            "type": "Polygon",
                            "coordinates": [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]],
                        },
                    },
                },
            )
            assert res_create.status_code == 201
            body = res_create.json()
            assert body["id"] == str(fake_id)
            assert body["name"] == "Test Reserve"
            assert body["description"] is None
            assert body["area_hectares"] == 123.0907
            assert body["status"] == "registered"

            res_list = client.get("/api/forest-areas")
            assert res_list.status_code == 200
            items = res_list.json()
            assert len(items) == 1
            assert items[0]["id"] == str(fake_id)
    finally:
        app.dependency_overrides.clear()
