import logging

from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.repositories.health_repository import HealthRepository
from app.schemas.health import HealthResponse

logger = logging.getLogger(__name__)


class HealthService:
    """Service layer for API and database health diagnostics."""

    @staticmethod
    def check_health(db: Session, settings: Settings) -> tuple[HealthResponse, bool]:
        try:
            db_info = HealthRepository.get_database_info(db)
            response = HealthResponse(
                api_status="ok",
                database_status="connected",
                database_name=str(db_info["database_name"]),
                postgis_enabled=bool(db_info["postgis_enabled"]),
                postgis_version=(
                    str(db_info["postgis_version"])
                    if db_info["postgis_version"] is not None
                    else None
                ),
                version=settings.APP_VERSION,
            )
            return response, True
        except SQLAlchemyError as exc:
            logger.warning("Database health check failed: %s", exc)
            response = HealthResponse(
                api_status="degraded",
                database_status="disconnected",
                database_name=None,
                postgis_enabled=False,
                postgis_version=None,
                version=settings.APP_VERSION,
                detail="Database connection verification failed.",
            )
            return response, False
