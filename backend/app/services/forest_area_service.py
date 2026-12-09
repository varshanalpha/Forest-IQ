import uuid

from sqlalchemy.orm import Session

from app.repositories.forest_area_repository import (
    ForestAreaRecordRow,
    ForestAreaRepository,
)
from app.schemas.forest_area import (
    CentroidCoordinates,
    ForestAreaCreate,
    ForestAreaResponse,
    GeoJsonPolygonFeature,
)
from app.utils.geometry import validate_and_normalize_polygon


class ForestAreaService:
    """Application service for validating, computing metrics, and persisting forest areas."""

    @staticmethod
    def _to_response(row: ForestAreaRecordRow) -> ForestAreaResponse:
        model = row.model
        area_hectares = float(model.area_hectares)
        area_sq_km = float(model.area_sq_km)
        centroid_lng = round(row.centroid_longitude, 6)
        centroid_lat = round(row.centroid_latitude, 6)

        feature = GeoJsonPolygonFeature(
            type="Feature",
            geometry=row.boundary_geometry,
            properties={
                "forest_id": str(model.id),
                "name": model.name,
                "description": model.description,
                "status": model.status,
                "area_hectares": area_hectares,
                "area_sq_km": area_sq_km,
                "vertex_count": model.vertex_count,
                "centroid": [centroid_lng, centroid_lat],
                "created_at": model.created_at.isoformat(),
                "updated_at": model.updated_at.isoformat(),
            },
        )

        return ForestAreaResponse(
            id=model.id,
            name=model.name,
            description=model.description,
            boundary=feature,
            area_hectares=area_hectares,
            area_sq_km=area_sq_km,
            centroid=CentroidCoordinates(
                longitude=centroid_lng,
                latitude=centroid_lat,
            ),
            vertex_count=model.vertex_count,
            status=model.status,
            created_at=model.created_at,
            updated_at=model.updated_at,
        )

    @staticmethod
    def register_forest_area(
        db: Session, payload: ForestAreaCreate
    ) -> ForestAreaResponse:
        normalized = validate_and_normalize_polygon(payload.boundary)

        created = ForestAreaRepository.create(
            db,
            name=payload.name,
            description=payload.description,
            wkt_polygon=normalized.wkt,
            vertex_count=normalized.vertex_count,
        )
        return ForestAreaService._to_response(created)

    @staticmethod
    def list_forest_areas(db: Session) -> list[ForestAreaResponse]:
        rows = ForestAreaRepository.list_all(db)
        return [ForestAreaService._to_response(row) for row in rows]

    @staticmethod
    def delete_forest_area(db: Session, forest_id: uuid.UUID) -> bool:
        """Delete a registered forest area by UUID; returns False if not found."""
        return ForestAreaRepository.delete_by_id(db=db, forest_id=forest_id)
