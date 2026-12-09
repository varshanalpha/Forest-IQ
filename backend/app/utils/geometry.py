import math
from dataclasses import dataclass
from typing import Any

from shapely.geometry import Polygon, mapping
from shapely.geometry.polygon import orient
from shapely.validation import explain_validity


@dataclass(frozen=True)
class NormalizedPolygonData:
    wkt: str
    geojson_geometry: dict[str, Any]
    vertex_count: int


def _normalize_ring(raw_ring: Any, is_exterior: bool) -> list[tuple[float, float]]:
    if not isinstance(raw_ring, list) or len(raw_ring) < 4:
        raise ValueError("Polygon ring must contain at least 4 coordinates (3 vertices plus closure).")

    cleaned: list[tuple[float, float]] = []
    for coord in raw_ring:
        if not isinstance(coord, (list, tuple)) or len(coord) < 2:
            raise ValueError("Each coordinate must be a [longitude, latitude] pair.")

        lon, lat = coord[0], coord[1]
        if (
            isinstance(lon, bool)
            or isinstance(lat, bool)
            or not isinstance(lon, (int, float))
            or not isinstance(lat, (int, float))
            or not math.isfinite(lon)
            or not math.isfinite(lat)
        ):
            raise ValueError("Polygon coordinates must be finite numeric [longitude, latitude] values.")

        if lon < -180 or lon > 180 or lat < -90 or lat > 90:
            raise ValueError("Coordinates out of WGS84 bounds: longitude [-180, 180], latitude [-90, 90].")

        point = (round(float(lon), 6), round(float(lat), 6))
        if not cleaned or cleaned[-1] != point:
            cleaned.append(point)

    if len(cleaned) >= 2 and cleaned[0] != cleaned[-1]:
        cleaned.append(cleaned[0])

    unique_points = set(cleaned[:-1]) if len(cleaned) > 1 else set(cleaned)
    if is_exterior and len(unique_points) < 3:
        raise ValueError("A forest polygon requires at least 3 distinct vertices.")

    if len(cleaned) < 4:
        raise ValueError("Polygon ring must contain at least 3 distinct vertices and a closing point.")

    return cleaned


def validate_and_normalize_polygon(boundary: dict[str, Any]) -> NormalizedPolygonData:
    """Validate incoming GeoJSON Feature or Polygon and normalize to WGS84 RFC 7946 Polygon."""
    if not isinstance(boundary, dict):
        raise ValueError("Boundary must be a valid GeoJSON object.")

    geojson_type = boundary.get("type")
    if geojson_type == "Feature":
        geometry = boundary.get("geometry")
    elif geojson_type == "Polygon":
        geometry = boundary
    else:
        raise ValueError("Boundary must be a GeoJSON Feature or Polygon geometry.")

    if not isinstance(geometry, dict) or geometry.get("type") != "Polygon":
        raise ValueError("Boundary geometry type must be 'Polygon'.")

    raw_coordinates = geometry.get("coordinates")
    if not isinstance(raw_coordinates, list) or len(raw_coordinates) == 0:
        raise ValueError("Polygon geometry must contain a non-empty coordinates array.")

    exterior = _normalize_ring(raw_coordinates[0], is_exterior=True)
    holes = [_normalize_ring(hole_ring, is_exterior=False) for hole_ring in raw_coordinates[1:]]

    polygon = Polygon(exterior, holes)
    if polygon.is_empty:
        raise ValueError("Polygon geometry cannot be empty.")

    if not polygon.is_valid:
        reason = explain_validity(polygon)
        raise ValueError(f"Invalid polygon geometry: {reason}.")

    if polygon.area <= 0:
        raise ValueError("Polygon area must be greater than zero.")

    # Enforce RFC 7946 exterior CCW / interior CW winding order
    oriented_polygon = orient(polygon, sign=1.0)
    geojson_geom = mapping(oriented_polygon)
    # mapping() produces tuples; convert to JSON-serializable lists rounded to 6 decimals
    normalized_coords = [
        [[round(float(x), 6), round(float(y), 6)] for x, y in ring]
        for ring in geojson_geom["coordinates"]
    ]

    exterior_ring = normalized_coords[0]
    vertex_count = max(0, len(exterior_ring) - 1)
    if vertex_count < 3:
        raise ValueError("A forest polygon requires at least 3 distinct vertices.")

    return NormalizedPolygonData(
        wkt=oriented_polygon.wkt,
        geojson_geometry={
            "type": "Polygon",
            "coordinates": normalized_coords,
        },
        vertex_count=vertex_count,
    )
