import uuid

from pydantic import BaseModel, Field


class DateRangeResponse(BaseModel):
    start_date: str
    end_date: str
    end_date_exclusive: bool = Field(
        default=True,
        description="Earth Engine filterDate uses start_date inclusive and end_date exclusive.",
    )


class SatelliteImageMetadata(BaseModel):
    image_id: str
    acquisition_date: str
    acquisition_timestamp: int
    cloud_percentage: float | None = Field(
        default=None,
        description=(
            "Scene-level CLOUDY_PIXEL_PERCENTAGE from Sentinel-2 metadata; "
            "represents full-scene cloud cover rather than polygon-specific cover."
        ),
    )
    mgrs_tile: str | None = None
    spacecraft_name: str | None = None
    product_id: str | None = None


class SatelliteImagesResponse(BaseModel):
    forest_id: uuid.UUID
    forest_name: str
    dataset: str
    date_range: DateRangeResponse
    total_images: int
    returned_count: int
    page: int
    page_size: int
    total_pages: int
    has_next: bool
    has_previous: bool
    cloud_percentage_scope: str = Field(
        default="scene_level",
        description="Indicates cloud_percentage is reported at full Sentinel-2 scene level.",
    )
    images: list[SatelliteImageMetadata]
    message: str | None = None


class RgbVisualizationConfig(BaseModel):
    type: str = Field(
        default="true_color_rgb",
        description="Visualization mode identifier.",
    )
    bands: list[str] = Field(
        default_factory=lambda: ["B4", "B3", "B2"],
        description="Sentinel-2 optical bands mapped to Red, Green, and Blue.",
    )
    min: float = Field(
        default=0,
        description="Lower surface reflectance stretch bound (scaled SR integer units).",
    )
    max: float = Field(
        default=3000,
        description="Upper surface reflectance stretch bound (scaled SR integer units).",
    )
    gamma: float = Field(
        default=1.2,
        description="Gamma correction factor applied for display brightness.",
    )
    format: str = Field(
        default="png",
        description="Rendered raster tile image format (PNG preserves transparent clipping).",
    )


class SatelliteVisualizationResponse(BaseModel):
    forest_id: uuid.UUID
    forest_name: str
    image_id: str
    acquisition_date: str
    acquisition_timestamp: int
    cloud_percentage: float | None = Field(
        default=None,
        description=(
            "Scene-level CLOUDY_PIXEL_PERCENTAGE from Sentinel-2 metadata; "
            "represents full-scene cloud cover rather than polygon-specific cover."
        ),
    )
    cloud_percentage_scope: str = Field(
        default="scene_level",
        description="Indicates cloud_percentage is reported at full Sentinel-2 scene level.",
    )
    mgrs_tile: str | None = None
    spacecraft_name: str | None = None
    product_id: str | None = None
    dataset: str
    visualization: RgbVisualizationConfig
    tile_url_template: str
    tile_delivery: str = Field(
        default="backend_proxy",
        description="Raster tile delivery strategy keeping Google Earth Engine credentials server-side.",
    )
    tile_size: int = 256
    expires_at: str | None = Field(
        default=None,
        description="Expiration timestamp if supplied by Earth Engine; null otherwise.",
    )
