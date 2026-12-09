import uuid

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.forest_area import (
    ForestAreaCreate,
    ForestAreaResponse,
    ForestAreaUpdate,
)
from app.services.forest_area_service import ForestAreaService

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
