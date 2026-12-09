from sqlalchemy import text
from sqlalchemy.orm import Session


class HealthRepository:
    """Database queries used for system health verification."""

    @staticmethod
    def get_database_info(db: Session) -> dict[str, str | bool | None]:
        db_name = db.execute(text("SELECT current_database()")).scalar_one()
        postgis_version = db.execute(
            text("SELECT extversion FROM pg_extension WHERE extname = 'postgis'")
        ).scalar_one_or_none()

        return {
            "database_name": db_name,
            "postgis_enabled": postgis_version is not None,
            "postgis_version": postgis_version,
        }
