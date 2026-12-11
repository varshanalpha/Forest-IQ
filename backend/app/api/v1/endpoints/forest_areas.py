import asyncio
from datetime import date
from urllib.parse import quote
import uuid

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.repositories.forest_area_repository import ForestAreaRepository
from app.schemas.forest_area import (
    ForestAreaCreate,
    ForestAreaResponse,
    ForestAreaUpdate,
)
from app.schemas.satellite_imagery import (
    SatelliteImagesResponse,
    SatelliteVisualizationResponse,
)
from app.services.forest_area_service import ForestAreaService
from app.services.satellite_imagery_service import (
    ForestGeometryError,
    SatelliteImageryService,
    SatelliteImageryServiceError,
)
from app.services.satellite_visualization_service import (
    InvalidImageIdError,
    MAX_TILE_ZOOM,
    SatelliteImageNotFoundError,
    SatelliteVisualizationError,
    SatelliteVisualizationService,
    TileSessionError,
    TileSessionExpiredError,
)

router = APIRouter()


@router.post(
    "/forest-areas",
    response_model=ForestAreaResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new forest area boundary",
    tags=["Forest Areas"],
)
def create_forest_area(
    payload: ForestAreaCreate,
    db: Session = Depends(get_db),
) -> ForestAreaResponse:
    try:
        return ForestAreaService.register_forest_area(db=db, payload=payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc


@router.get(
    "/forest-areas",
    response_model=list[ForestAreaResponse],
    status_code=status.HTTP_200_OK,
    summary="List all registered forest areas",
    tags=["Forest Areas"],
)
def get_forest_areas(
    db: Session = Depends(get_db),
) -> list[ForestAreaResponse]:
    return ForestAreaService.list_forest_areas(db=db)


@router.put(
    "/forest-areas/{forest_id}",
    response_model=ForestAreaResponse,
    status_code=status.HTTP_200_OK,
    summary="Update a registered forest area boundary and metadata",
    tags=["Forest Areas"],
)
def update_forest_area(
    forest_id: uuid.UUID,
    payload: ForestAreaUpdate,
    db: Session = Depends(get_db),
) -> ForestAreaResponse:
    try:
        updated = ForestAreaService.update_forest_area(
            db=db,
            forest_id=forest_id,
            payload=payload,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Forest area '{forest_id}' was not found.",
        )

    return updated


@router.delete(
    "/forest-areas/{forest_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a registered forest area boundary",
    tags=["Forest Areas"],
)
def delete_forest_area(
    forest_id: uuid.UUID,
    db: Session = Depends(get_db),
) -> Response:
    try:
        deleted = ForestAreaService.delete_forest_area(db=db, forest_id=forest_id)
    except IntegrityError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Forest area cannot be deleted because dependent records exist.",
        ) from exc

    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Forest area '{forest_id}' was not found.",
        )

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get(
    "/forest-areas/{forest_id}/satellite-images",
    response_model=SatelliteImagesResponse,
    status_code=status.HTTP_200_OK,
    summary="Retrieve Sentinel-2 satellite image metadata for a registered forest area",
    description=(
        "Retrieves paginated Sentinel-2 SR Harmonized image metadata from Google Earth Engine "
        "using the persisted PostGIS WGS84 boundary of the specified forest area. "
        "Earth Engine filterDate treats end_date as an exclusive upper bound, and "
        "cloud_percentage reflects scene-level CLOUDY_PIXEL_PERCENTAGE."
    ),
    tags=["Forest Areas", "Satellite Imagery"],
)
async def get_forest_satellite_images(
    forest_id: uuid.UUID,
    start_date: date | None = Query(
        default=None,
        description="Inclusive start date (YYYY-MM-DD). Defaults to 90 days before end_date.",
    ),
    end_date: date | None = Query(
        default=None,
        description="Exclusive upper bound date (YYYY-MM-DD) for Earth Engine filterDate. Defaults to current UTC date.",
    ),
    page: int = Query(
        default=1,
        ge=1,
        description="1-based page number.",
    ),
    page_size: int = Query(
        default=20,
        ge=1,
        le=100,
        description="Maximum number of image metadata records to return (1-100).",
    ),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SatelliteImagesResponse:
    try:
        resolved_start, resolved_end = SatelliteImageryService.resolve_date_range(
            start_date=start_date,
            end_date=end_date,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    record = ForestAreaRepository.get_by_id(db=db, forest_id=forest_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Forest area '{forest_id}' was not found.",
        )

    try:
        SatelliteImageryService.validate_forest_geometry(record.boundary_geometry)
    except ForestGeometryError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    try:
        return await asyncio.wait_for(
            run_in_threadpool(
                SatelliteImageryService.list_sentinel2_images_sync,
                forest_id=record.model.id,
                forest_name=record.model.name,
                boundary_geometry=record.boundary_geometry,
                start_date=resolved_start,
                end_date=resolved_end,
                page=page,
                page_size=page_size,
            ),
            timeout=settings.EE_REQUEST_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Google Earth Engine metadata request timed out. Please narrow the date range and try again.",
        ) from exc
    except ForestGeometryError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except SatelliteImageryServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc


@router.get(
    "/forest-areas/{forest_id}/satellite-images/{image_id}/visualization",
    response_model=SatelliteVisualizationResponse,
    status_code=status.HTTP_200_OK,
    summary="Generate true-color Sentinel-2 RGB tile visualization for a registered forest area",
    description=(
        "Clips the specified Sentinel-2 SR Harmonized image to the persisted PostGIS forest "
        "boundary, prepares true-color RGB visualization via Google Earth Engine, and returns "
        "a scoped backend tile URL template."
    ),
    tags=["Forest Areas", "Satellite Imagery"],
)
async def get_forest_satellite_image_visualization(
    forest_id: uuid.UUID,
    image_id: str,
    request: Request,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> SatelliteVisualizationResponse:
    try:
        valid_image_id = SatelliteVisualizationService.validate_image_id(image_id)
    except InvalidImageIdError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    record = ForestAreaRepository.get_by_id(db=db, forest_id=forest_id)
    if record is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Forest area '{forest_id}' was not found.",
        )

    try:
        SatelliteImageryService.validate_forest_geometry(record.boundary_geometry)
    except ForestGeometryError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    base_url = str(request.base_url).rstrip("/")

    def build_tile_url(resolved_image_id: str, tile_token: str) -> str:
        encoded_image = quote(resolved_image_id, safe="")
        encoded_token = quote(tile_token, safe="")
        return (
            f"{base_url}/api/forest-areas/{forest_id}/satellite-images/"
            f"{encoded_image}/tiles/{{z}}/{{x}}/{{y}}?token={encoded_token}"
        )

    try:
        return await asyncio.wait_for(
            run_in_threadpool(
                SatelliteVisualizationService.create_visualization_sync,
                forest_id=record.model.id,
                forest_name=record.model.name,
                boundary_geometry=record.boundary_geometry,
                image_id=valid_image_id,
                tile_url_builder=build_tile_url,
            ),
            timeout=settings.EE_REQUEST_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Google Earth Engine visualization request timed out. Please try again.",
        ) from exc
    except InvalidImageIdError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except ForestGeometryError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except SatelliteImageNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except (SatelliteVisualizationError, SatelliteImageryServiceError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc


@router.get(
    "/forest-areas/{forest_id}/satellite-images/{image_id}/tiles/{z}/{x}/{y}",
    status_code=status.HTTP_200_OK,
    summary="Serve a clipped Sentinel-2 RGB raster tile for an active visualization session",
    tags=["Forest Areas", "Satellite Imagery"],
)
async def get_forest_satellite_visualization_tile(
    forest_id: uuid.UUID,
    image_id: str,
    z: int = Path(..., ge=0, le=MAX_TILE_ZOOM),
    x: int = Path(..., ge=0),
    y: int = Path(..., ge=0),
    token: str = Query(..., min_length=8, max_length=128),
    settings: Settings = Depends(get_settings),
) -> Response:
    try:
        valid_image_id = SatelliteVisualizationService.validate_image_id(image_id)
        SatelliteVisualizationService.validate_tile_coordinates(z, x, y)
    except (InvalidImageIdError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    try:
        tile_bytes = await asyncio.wait_for(
            run_in_threadpool(
                SatelliteVisualizationService.fetch_tile_bytes_sync,
                forest_id=forest_id,
                image_id=valid_image_id,
                tile_token=token,
                z=z,
                x=x,
                y=y,
            ),
            timeout=settings.EE_REQUEST_TIMEOUT_SECONDS,
        )
    except asyncio.TimeoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="Google Earth Engine tile request timed out.",
        ) from exc
    except TileSessionExpiredError as exc:
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail=str(exc),
        ) from exc
    except TileSessionError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except (SatelliteVisualizationError, SatelliteImageryServiceError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return Response(
        content=tile_bytes,
        media_type="image/png",
        headers={"Cache-Control": "private, max-age=1800"},
    )
