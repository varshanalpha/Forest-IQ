from pydantic import BaseModel


class RootResponse(BaseModel):
    app_name: str
    version: str
    status: str
    docs_url: str
    health_url: str


class HealthResponse(BaseModel):
    api_status: str
    database_status: str
    database_name: str | None = None
    postgis_enabled: bool = False
    postgis_version: str | None = None
    version: str
    detail: str | None = None
