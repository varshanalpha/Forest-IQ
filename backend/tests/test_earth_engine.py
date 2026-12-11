import os

os.environ.setdefault(
    "DATABASE_URL",
    "postgresql+psycopg://postgres:test_password@localhost:5432/forest_iq",
)
os.environ.setdefault("CORS_ORIGINS", "http://localhost:5173")

from fastapi.testclient import TestClient

from app.core import earth_engine
from app.main import app


def test_initialize_earth_engine_skips_without_project(monkeypatch):
    earth_engine.reset_earth_engine_state_for_tests()
    monkeypatch.setenv("EE_PROJECT_ID", "")

    from app.core.config import get_settings

    get_settings.cache_clear()
    try:
        called = []
        monkeypatch.setattr(
            earth_engine.ee,
            "Initialize",
            lambda **kwargs: called.append(kwargs),
        )
        assert earth_engine.initialize_earth_engine("") is False
        assert called == []
        assert earth_engine.is_earth_engine_initialized() is False
    finally:
        earth_engine.reset_earth_engine_state_for_tests()
        get_settings.cache_clear()


def test_initialize_earth_engine_runs_once_for_valid_project(monkeypatch):
    earth_engine.reset_earth_engine_state_for_tests()
    called = []
    monkeypatch.setattr(
        earth_engine.ee,
        "Initialize",
        lambda **kwargs: called.append(kwargs),
    )

    try:
        assert earth_engine.initialize_earth_engine("test-ee-project") is True
        assert earth_engine.initialize_earth_engine("test-ee-project") is True
        assert called == [{"project": "test-ee-project"}]
        assert earth_engine.is_earth_engine_initialized() is True
    finally:
        earth_engine.reset_earth_engine_state_for_tests()


def test_app_lifespan_handles_ee_init_error_gracefully(monkeypatch):
    earth_engine.reset_earth_engine_state_for_tests()

    def failing_init(**kwargs):
        raise RuntimeError("Missing test credentials")

    monkeypatch.setattr(earth_engine.ee, "Initialize", failing_init)

    try:
        with TestClient(app) as client:
            res = client.get("/")
            assert res.status_code == 200
            assert earth_engine.is_earth_engine_initialized() is False
    finally:
        earth_engine.reset_earth_engine_state_for_tests()
