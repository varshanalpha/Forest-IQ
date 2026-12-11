import json
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from geoalchemy2 import Geography
from geoalchemy2.elements import WKTElement
from sqlalchemy import cast, func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.models.forest_area import ForestArea

SQ_METERS_PER_HECTARE = Decimal("10000")
SQ_METERS_PER_SQ_KM = Decimal("1000000")


@dataclass(frozen=True)
class ForestAreaRecordRow:
    model: ForestArea
    boundary_geometry: dict[str, Any] | None
    centroid_longitude: float | None
    centroid_latitude: float | None


class ForestAreaRepository:
    """Data access and PostGIS spatial calculations for forest areas."""

    @staticmethod
    def calculate_spatial_metrics(
        db: Session, wkt_polygon: str
    ) -> tuple[Decimal, Decimal, float, float, float]:
        """Compute geodesic area (m2, ha, km2) and centroid directly in PostGIS."""
        geom_expr = func.ST_GeomFromText(wkt_polygon, 4326)
        centroid_expr = func.ST_Centroid(geom_expr)

        row = db.execute(
            select(
                func.ST_Area(cast(geom_expr, Geography)).label("area_sq_meters"),
                func.ST_X(centroid_expr).label("centroid_lng"),
                func.ST_Y(centroid_expr).label("centroid_lat"),
            )
        ).one()

        area_sq_meters = float(row.area_sq_meters)
        area_hectares = (Decimal(str(area_sq_meters)) / SQ_METERS_PER_HECTARE).quantize(
            Decimal("0.0001")
        )
        area_sq_km = (Decimal(str(area_sq_meters)) / SQ_METERS_PER_SQ_KM).quantize(
            Decimal("0.000001")
        )

        return (
            area_hectares,
            area_sq_km,
            float(row.centroid_lng),
            float(row.centroid_lat),
            area_sq_meters,
        )

    @staticmethod
    def create(
        db: Session,
        *,
        name: str,
        description: str | None,
        wkt_polygon: str,
        vertex_count: int,
    ) -> ForestAreaRecordRow:
        (
            area_hectares,
            area_sq_km,
            centroid_lng,
            centroid_lat,
            area_sq_meters,
        ) = ForestAreaRepository.calculate_spatial_metrics(db, wkt_polygon)

        if area_sq_meters < 1.0:
            raise ValueError("Polygon area must be at least 1 square metre.")

        boundary_element = WKTElement(wkt_polygon, srid=4326)
        centroid_wkt = f"POINT({round(centroid_lng, 6)} {round(centroid_lat, 6)})"
        centroid_element = WKTElement(centroid_wkt, srid=4326)

        forest_area = ForestArea(
            name=name,
            description=description,
            boundary=boundary_element,
            area_hectares=area_hectares,
            area_sq_km=area_sq_km,
            centroid=centroid_element,
            vertex_count=vertex_count,
            status="registered",
        )

        db.add(forest_area)
        db.commit()
        db.refresh(forest_area)

        row = db.execute(
            select(
                ForestArea,
                func.ST_AsGeoJSON(ForestArea.boundary).label("boundary_geojson"),
                func.ST_X(ForestArea.centroid).label("centroid_lng"),
                func.ST_Y(ForestArea.centroid).label("centroid_lat"),
            ).where(ForestArea.id == forest_area.id)
        ).one()

        return ForestAreaRecordRow(
            model=row.ForestArea,
            boundary_geometry=json.loads(row.boundary_geojson),
            centroid_longitude=float(row.centroid_lng),
            centroid_latitude=float(row.centroid_lat),
        )

    @staticmethod
    def list_all(db: Session) -> list[ForestAreaRecordRow]:
        rows = db.execute(
            select(
                ForestArea,
                func.ST_AsGeoJSON(ForestArea.boundary).label("boundary_geojson"),
                func.ST_X(ForestArea.centroid).label("centroid_lng"),
                func.ST_Y(ForestArea.centroid).label("centroid_lat"),
            ).order_by(ForestArea.created_at.desc())
        ).all()

        return [
            ForestAreaRecordRow(
                model=row.ForestArea,
                boundary_geometry=json.loads(row.boundary_geojson),
                centroid_longitude=float(row.centroid_lng),
                centroid_latitude=float(row.centroid_lat),
            )
            for row in rows
        ]

    @staticmethod
    def get_by_id(db: Session, forest_id: uuid.UUID) -> ForestAreaRecordRow | None:
        """Retrieve a single registered forest area with WGS84 boundary GeoJSON."""
        row = db.execute(
            select(
                ForestArea,
                func.ST_AsGeoJSON(func.ST_Transform(ForestArea.boundary, 4326)).label(
                    "boundary_geojson"
                ),
                func.ST_X(func.ST_Transform(ForestArea.centroid, 4326)).label(
                    "centroid_lng"
                ),
                func.ST_Y(func.ST_Transform(ForestArea.centroid, 4326)).label(
                    "centroid_lat"
                ),
            ).where(ForestArea.id == forest_id)
        ).one_or_none()

        if row is None:
            return None

        return ForestAreaRecordRow(
            model=row.ForestArea,
            boundary_geometry=(
                json.loads(row.boundary_geojson) if row.boundary_geojson else None
            ),
            centroid_longitude=(
                float(row.centroid_lng) if row.centroid_lng is not None else None
            ),
            centroid_latitude=(
                float(row.centroid_lat) if row.centroid_lat is not None else None
            ),
        )

    @staticmethod
    def delete_by_id(db: Session, forest_id: uuid.UUID) -> bool:
        """Delete a single registered forest area by UUID with transaction rollback on failure."""
        forest_area = db.execute(
            select(ForestArea).where(ForestArea.id == forest_id)
        ).scalar_one_or_none()

        if forest_area is None:
            return False

        try:
            db.delete(forest_area)
            db.commit()
        except SQLAlchemyError:
            db.rollback()
            raise

        return True

    @staticmethod
    def update_by_id(
        db: Session,
        forest_id: uuid.UUID,
        *,
        name: str | None,
        description: str | None,
        update_description: bool,
        wkt_polygon: str,
        vertex_count: int,
    ) -> ForestAreaRecordRow | None:
        """Update an existing forest boundary, recalculated spatial metrics, and metadata."""
        forest_area = db.execute(
            select(ForestArea).where(ForestArea.id == forest_id)
        ).scalar_one_or_none()

        if forest_area is None:
            return None

        (
            area_hectares,
            area_sq_km,
            centroid_lng,
            centroid_lat,
            area_sq_meters,
        ) = ForestAreaRepository.calculate_spatial_metrics(db, wkt_polygon)

        if area_sq_meters < 1.0:
            raise ValueError("Polygon area must be at least 1 square metre.")

        boundary_element = WKTElement(wkt_polygon, srid=4326)
        centroid_wkt = f"POINT({round(centroid_lng, 6)} {round(centroid_lat, 6)})"
        centroid_element = WKTElement(centroid_wkt, srid=4326)

        if name is not None:
            forest_area.name = name
        if update_description:
            forest_area.description = description
        forest_area.boundary = boundary_element
        forest_area.area_hectares = area_hectares
        forest_area.area_sq_km = area_sq_km
        forest_area.centroid = centroid_element
        forest_area.vertex_count = vertex_count
        forest_area.updated_at = datetime.now(timezone.utc)

        try:
            db.commit()
            db.refresh(forest_area)
        except SQLAlchemyError:
            db.rollback()
            raise

        row = db.execute(
            select(
                ForestArea,
                func.ST_AsGeoJSON(ForestArea.boundary).label("boundary_geojson"),
                func.ST_X(ForestArea.centroid).label("centroid_lng"),
                func.ST_Y(ForestArea.centroid).label("centroid_lat"),
            ).where(ForestArea.id == forest_area.id)
        ).one()

        return ForestAreaRecordRow(
            model=row.ForestArea,
            boundary_geometry=json.loads(row.boundary_geojson),
            centroid_longitude=float(row.centroid_lng),
            centroid_latitude=float(row.centroid_lat),
        )
