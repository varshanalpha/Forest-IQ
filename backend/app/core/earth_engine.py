import logging
import threading

import ee

from app.core.config import get_settings

logger = logging.getLogger(__name__)

_init_lock = threading.Lock()
_initialized = False


def is_earth_engine_initialized() -> bool:
    """Return whether Google Earth Engine has been initialized in this process."""
    return _initialized


def initialize_earth_engine(project_id: str | None = None) -> bool:
    """Initialize the Google Earth Engine Python client once per process."""
    global _initialized

    if _initialized:
        return True

    resolved_project = (project_id or get_settings().EE_PROJECT_ID or "").strip()
    if not resolved_project:
        logger.warning(
            "EE_PROJECT_ID is not set; skipping Google Earth Engine startup initialization."
        )
        return False

    with _init_lock:
        if _initialized:
            return True
        try:
            ee.Initialize(project=resolved_project)
            _initialized = True
            logger.info("Google Earth Engine client initialized successfully.")
            return True
        except Exception as exc:
            logger.warning(
                "Google Earth Engine startup initialization did not complete: %s",
                exc,
            )
            return False


def reset_earth_engine_state_for_tests() -> None:
    """Reset initialization flag for isolated unit tests."""
    global _initialized
    with _init_lock:
        _initialized = False
