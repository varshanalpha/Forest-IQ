import uuid
from datetime import datetime
from decimal import Decimal

from geoalchemy2 import Geometry
from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class ForestArea(Base):
    """Registered forest area boundary and geospatial metadata."""

    __tablename__ = "forest_areas"
    __table_args__ = (
        Index("ix_forest_areas_boundary", "boundary", postgresql_using="gist"),
        CheckConstraint(
            "char_length(trim(name)) >= 2",
            name="ck_forest_areas_name_nonempty",
        ),
        CheckConstraint(
            "area_hectares > 0",
            name="ck_forest_areas_area_hectares_positive",
        ),
        CheckConstraint(
            "area_sq_km > 0",
            name="ck_forest_areas_area_sq_km_positive",
        ),
        CheckConstraint(
            "vertex_count >= 3",
            name="ck_forest_areas_vertex_count_min",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        server_default=text("gen_random_uuid()"),
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    boundary: Mapped[object] = mapped_column(
        Geometry(geometry_type="POLYGON", srid=4326, spatial_index=False),
        nullable=False,
    )
    area_hectares: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)
    area_sq_km: Mapped[Decimal] = mapped_column(Numeric(14, 6), nullable=False)
    centroid: Mapped[object] = mapped_column(
        Geometry(geometry_type="POINT", srid=4326, spatial_index=False),
        nullable=False,
    )
    vertex_count: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default="registered",
        server_default=text("'registered'"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )
