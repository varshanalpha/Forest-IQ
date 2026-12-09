import os
from unittest.mock import MagicMock

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://postgres:test_password@localhost:5432/forest_iq",
)
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")

from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.core.database import get_db
from app.main import app


def test_read_root():
    with TestClient(app) as client:
        response = client.get("/")

    assert response.status_code == 200
    payload = response.json()
    assert payload["app_name"] == "FOREST IQ API"
    assert payload["status"] == "running"
    assert payload["health_url"] == "/api/v1/health"


def test_health_check_connected(monkeypatch):
    mock_db = MagicMock()
    app.dependency_overrides[get_db] = lambda: mock_db

    monkeypatch.setattr(
        "app.repositories.health_repository.HealthRepository.get_database_info",
        lambda db: {
            "database_name": "forest_iq",
            "postgis_enabled": True,
            "postgis_version": "3.5 USE_GEOS=1",
        },
    )

    try:
        with TestClient(app) as client:
            response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 200
    payload = response.json()
    assert payload["api_status"] == "ok"
    assert payload["database_status"] == "connected"
    assert payload["database_name"] == "forest_iq"
    assert payload["postgis_enabled"] is True


def test_health_check_disconnected(monkeypatch):
    mock_db = MagicMock()
    app.dependency_overrides[get_db] = lambda: mock_db

    def raise_db_error(db):
        raise OperationalError("SELECT 1", {}, Exception("connection refused"))

    monkeypatch.setattr(
        "app.repositories.health_repository.HealthRepository.get_database_info",
        raise_db_error,
    )

    try:
        with TestClient(app) as client:
            response = client.get("/api/v1/health")
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 503
    payload = response.json()
    assert payload["api_status"] == "degraded"
    assert payload["database_status"] == "disconnected"
