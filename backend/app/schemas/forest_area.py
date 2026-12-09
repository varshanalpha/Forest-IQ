import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class CentroidCoordinates(BaseModel):
    longitude: float
    latitude: float


class GeoJsonPolygonFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    geometry: dict[str, Any]
    properties: dict[str, Any] = Field(default_factory=dict)


class ForestAreaCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=5000)
    boundary: dict[str, Any]

    @field_validator("name")
    @classmethod
    def validate_and_trim_name(cls, value: str) -> str:
        trimmed = value.strip()
        if len(trimmed) < 2:
            raise ValueError("Forest name must be at least 2 non-whitespace characters.")
        if len(trimmed) > 150:
            raise ValueError("Forest name must be 150 characters or fewer.")
        return trimmed

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        return trimmed if trimmed else None


class ForestAreaUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=5000)
    boundary: dict[str, Any]

    @field_validator("name")
    @classmethod
    def validate_and_trim_optional_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        if len(trimmed) < 2:
            raise ValueError("Forest name must be at least 2 non-whitespace characters.")
        if len(trimmed) > 150:
            raise ValueError("Forest name must be 150 characters or fewer.")
        return trimmed

    @field_validator("description")
    @classmethod
    def normalize_optional_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        trimmed = value.strip()
        return trimmed if trimmed else None


class ForestAreaResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None = None
    boundary: GeoJsonPolygonFeature
    area_hectares: float
    area_sq_km: float
    centroid: CentroidCoordinates
    vertex_count: int
    status: str
    created_at: datetime
    updated_at: datetime
