from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.endpoints import forest_areas
from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.earth_engine import initialize_earth_engine
from app.core.exceptions import register_exception_handlers
from app.schemas.health import RootResponse

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    initialize_earth_engine(settings.EE_PROJECT_ID)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    debug=settings.DEBUG,
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)
app.include_router(api_router, prefix=settings.API_V1_PREFIX)
app.include_router(forest_areas.router, prefix="/api")


@app.get(
    "/",
    response_model=RootResponse,
    summary="Root API status",
    tags=["Root"],
)
def read_root() -> RootResponse:
    return RootResponse(
        app_name=settings.APP_NAME,
        version=settings.APP_VERSION,
        status="running",
        docs_url="/docs",
        health_url=f"{settings.API_V1_PREFIX}/health",
    )
