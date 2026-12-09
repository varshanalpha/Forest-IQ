from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.forest_area import ForestAreaCreate, ForestAreaResponse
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
