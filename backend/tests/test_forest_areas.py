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
from app.repositories.forest_area_repository import (
    ForestAreaRecordRow,
    ForestAreaRepository,
)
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


def test_delete_forest_area_endpoint_responses(monkeypatch):
    from unittest.mock import MagicMock
    from sqlalchemy.exc import IntegrityError

    target_id = uuid.uuid4()
    missing_id = uuid.uuid4()
    locked_id = uuid.uuid4()

    def fake_delete_by_id(db, forest_id):
        if forest_id == target_id:
            return True
        if forest_id == locked_id:
            raise IntegrityError("DELETE", {}, Exception("FK constraint"))
        return False

    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.delete_by_id",
        fake_delete_by_id,
    )

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            res_ok = client.delete(f"/api/forest-areas/{target_id}")
            assert res_ok.status_code == 204
            assert res_ok.content == b""

            res_not_found = client.delete(f"/api/forest-areas/{missing_id}")
            assert res_not_found.status_code == 404
            assert str(missing_id) in res_not_found.json()["detail"]

            res_invalid_uuid = client.delete("/api/forest-areas/not-a-valid-uuid")
            assert res_invalid_uuid.status_code == 422

            res_conflict = client.delete(f"/api/forest-areas/{locked_id}")
            assert res_conflict.status_code == 409
    finally:
        app.dependency_overrides.clear()


def test_delete_forest_area_repository_commits_and_rolls_back_on_error():
    from unittest.mock import MagicMock
    from sqlalchemy.exc import SQLAlchemyError

    target_id = uuid.uuid4()
    record = ForestArea(id=target_id, name="Rollback Test Forest")

    mock_db = MagicMock()
    mock_db.execute.return_value.scalar_one_or_none.return_value = record
    assert ForestAreaRepository.delete_by_id(mock_db, target_id) is True
    mock_db.delete.assert_called_once_with(record)
    mock_db.commit.assert_called_once()
    mock_db.rollback.assert_not_called()

    failing_db = MagicMock()
    failing_db.execute.return_value.scalar_one_or_none.return_value = record
    failing_db.commit.side_effect = SQLAlchemyError("Simulated commit failure")

    with pytest.raises(SQLAlchemyError):
        ForestAreaRepository.delete_by_id(failing_db, target_id)
    failing_db.rollback.assert_called_once()

    empty_db = MagicMock()
    empty_db.execute.return_value.scalar_one_or_none.return_value = None
    assert ForestAreaRepository.delete_by_id(empty_db, target_id) is False
    empty_db.delete.assert_not_called()


def test_update_forest_area_endpoint_responses(monkeypatch):
    from unittest.mock import MagicMock

    target_id = uuid.uuid4()
    missing_id = uuid.uuid4()
    now = datetime.now(timezone.utc)
    updated_model = ForestArea(
        id=target_id,
        name="Updated Reserve",
        description="Expanded northern boundary",
        area_hectares=Decimal("246.1814"),
        area_sq_km=Decimal("2.461814"),
        vertex_count=4,
        status="registered",
        created_at=now,
        updated_at=now,
    )
    updated_row = ForestAreaRecordRow(
        model=updated_model,
        boundary_geometry={
            "type": "Polygon",
            "coordinates": [[[0, 0], [0.02, 0], [0.02, 0.01], [0, 0.01], [0, 0]]],
        },
        centroid_longitude=0.01,
        centroid_latitude=0.005,
    )

    captured_calls = []

    def fake_update_by_id(db, forest_id, **kwargs):
        captured_calls.append((forest_id, kwargs))
        if forest_id == target_id:
            return updated_row
        return None

    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.update_by_id",
        fake_update_by_id,
    )

    valid_polygon = {
        "type": "Feature",
        "geometry": {
            "type": "Polygon",
            "coordinates": [[[0, 0], [0.02, 0], [0.02, 0.01], [0, 0.01], [0, 0]]],
        },
    }

    app.dependency_overrides[get_db] = lambda: MagicMock()
    try:
        with TestClient(app) as client:
            # Valid full update
            res_ok = client.put(
                f"/api/forest-areas/{target_id}",
                json={
                    "name": "  Updated Reserve  ",
                    "description": "  Expanded northern boundary  ",
                    "boundary": valid_polygon,
                },
            )
            assert res_ok.status_code == 200
            body = res_ok.json()
            assert body["id"] == str(target_id)
            assert body["name"] == "Updated Reserve"
            assert body["description"] == "Expanded northern boundary"
            assert body["area_hectares"] == 246.1814
            assert body["vertex_count"] == 4
            assert captured_calls[-1][1]["name"] == "Updated Reserve"
            assert captured_calls[-1][1]["update_description"] is True

            # Geometry-only update preserves omitted name/description
            res_geom_only = client.put(
                f"/api/forest-areas/{target_id}",
                json={"boundary": valid_polygon},
            )
            assert res_geom_only.status_code == 200
            assert captured_calls[-1][1]["name"] is None
            assert captured_calls[-1][1]["update_description"] is False

            # Missing record -> 404
            res_not_found = client.put(
                f"/api/forest-areas/{missing_id}",
                json={"boundary": valid_polygon},
            )
            assert res_not_found.status_code == 404

            # Invalid UUID -> 422
            res_invalid_uuid = client.put(
                "/api/forest-areas/bad-uuid",
                json={"boundary": valid_polygon},
            )
            assert res_invalid_uuid.status_code == 422

            # Invalid bowtie polygon -> 422
            res_bad_geom = client.put(
                f"/api/forest-areas/{target_id}",
                json={
                    "boundary": {
                        "type": "Feature",
                        "geometry": {
                            "type": "Polygon",
                            "coordinates": [[[0, 0], [2, 2], [2, 0], [0, 2], [0, 0]]],
                        },
                    }
                },
            )
            assert res_bad_geom.status_code == 422
    finally:
        app.dependency_overrides.clear()


def test_update_forest_area_repository_commits_and_rolls_back_on_error(monkeypatch):
    from unittest.mock import MagicMock
    from sqlalchemy.exc import SQLAlchemyError

    target_id = uuid.uuid4()
    record = ForestArea(
        id=target_id,
        name="Original Name",
        description="Original Desc",
    )

    monkeypatch.setattr(
        "app.repositories.forest_area_repository.ForestAreaRepository.calculate_spatial_metrics",
        lambda db, wkt: (Decimal("123.0"), Decimal("1.23"), 0.005, 0.005, 1230000.0),
    )

    failing_db = MagicMock()
    failing_db.execute.return_value.scalar_one_or_none.return_value = record
    failing_db.commit.side_effect = SQLAlchemyError("Simulated update failure")

    with pytest.raises(SQLAlchemyError):
        ForestAreaRepository.update_by_id(
            failing_db,
            target_id,
            name="Changed",
            description=None,
            update_description=True,
            wkt_polygon="POLYGON ((0 0, 0.01 0, 0.01 0.01, 0 0.01, 0 0))",
            vertex_count=4,
        )
    failing_db.rollback.assert_called_once()

    missing_db = MagicMock()
    missing_db.execute.return_value.scalar_one_or_none.return_value = None
    assert (
        ForestAreaRepository.update_by_id(
            missing_db,
            target_id,
            name=None,
            description=None,
            update_description=False,
            wkt_polygon="POLYGON ((0 0, 0.01 0, 0.01 0.01, 0 0.01, 0 0))",
            vertex_count=4,
        )
        is None
    )
