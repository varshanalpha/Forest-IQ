# FOREST IQ

**AI-Powered Global Forest Monitoring and Intelligence Platform.**

FOREST IQ is a full-stack geospatial web platform for defining forest boundaries, storing spatial geometries in PostGIS, discovering Sentinel-2 optical observations through Google Earth Engine, and inspecting true-color satellite imagery directly over registered forest areas. It is built to make polygon-level satellite monitoring more accessible and data-driven, while establishing a modular foundation for upcoming spectral indices, change detection, and AI/ML biomass workflows.

---

## Table of Contents

- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Application Workflow](#application-workflow)
- [Database Architecture](#database-architecture)
- [Project Directory Structure](#project-directory-structure)
- [Prerequisites](#prerequisites)
- [Environment Configuration](#environment-configuration)
- [Google Earth Engine Authentication](#google-earth-engine-authentication)
- [Installation and Execution](#installation-and-execution)
- [API Documentation](#api-documentation)
- [Current Implementation Status and Roadmap](#current-implementation-status-and-roadmap)
- [Troubleshooting](#troubleshooting)
- [Security Considerations](#security-considerations)
- [License and Contribution](#license-and-contribution)

---

## Key Features

### Interactive Live Map
- Global interactive map rendered with **MapLibre GL JS** (`Satellite`, `Satellite + Labels`, and `Streets` basemap modes).
- Geographical location search via configurable OpenStreetMap Nominatim geocoding or direct `latitude, longitude` coordinate lookup.
- Polygon boundary drawing, vertex editing, draft deletion, and canvas reset powered by `@mapbox/mapbox-gl-draw`.
- Real-time client-side geodesic validation and metric preview (`hectares`, `km²`, vertex count, centroid) using Turf.js, plus GeoJSON inspection.
- Modal registration workflow converting draft polygons into persisted database records.

### Registered Areas Management
- Dedicated **Registered Areas** view backed by PostgreSQL/PostGIS (`GET /api/forest-areas`).
- Live database-derived summary metrics (**Combined Registered Area** in hectares and **Registered Areas** count).
- Search by forest name, copyable full UUIDs, detailed metadata panel, and inspectable GeoJSON boundary viewer.
- **View on Map** navigation to inspect locked saved polygons in View Mode.
- Controlled **Edit Forest Area** workflow supporting vertex adjustments, boundary replacement (`Delete Polygon` -> `Draw Polygon`), safe cancellation, and authoritative server-side recalculation (`PUT /api/forest-areas/{forest_id}`).
- Permanent deletion workflow with confirmation dialog and synchronized UI cleanup (`DELETE /api/forest-areas/{forest_id}`).

### Google Earth Engine Integration
- Process-wide Google Earth Engine Python client initialization during FastAPI lifespan startup (`ee.Initialize(project=EE_PROJECT_ID)`).
- Credential isolation inside Docker via a read-only mount of host-authenticated Earth Engine credentials.
- Configurable GCP project identifier (`EE_PROJECT_ID`) and request timeout (`EE_REQUEST_TIMEOUT_SECONDS`) kept strictly on the backend.

### Sentinel-2 Satellite Analysis
- Dedicated **Analysis** workspace (`/analysis` and `/analysis/:forestId`) dynamically listing registered forest areas.
- Paginated metadata retrieval from `COPERNICUS/S2_SR_HARMONIZED` intersected against the persisted PostGIS polygon (`filterBounds` + `filterDate`).
- Acquisition date filtering (`start_date` inclusive, `end_date` exclusive), row-count selection, and validation.
- Observation metadata table showing acquisition date, satellite platform (`Sentinel-2A`, `Sentinel-2B`, `Sentinel-2C`), scene-level cloud percentage (`CLOUDY_PIXEL_PERCENTAGE` explicitly labeled as full-scene metadata), MGRS tile, and copyable image/product identifiers.

### Satellite Image Visualization
- On-demand **View Satellite Image** action per observation row (`GET /api/forest-areas/{forest_id}/satellite-images/{image_id}/visualization`).
- Server-side clipping of the selected `COPERNICUS/S2_SR_HARMONIZED` acquisition to the registered PostGIS polygon.
- True-color RGB rendering using bands `B4` (Red), `B3` (Green), and `B2` (Blue) with initial surface reflectance stretch (`min: 0`, `max: 3000`, `gamma: 1.2`, `format: png` for transparent exterior clipping).
- Validated backend tile proxy serving clipped `256x256` PNG raster tiles (`GET .../tiles/{z}/{x}/{y}`) directly into a **MapLibre GL JS** viewer.
- Registered forest boundary vector overlay, automatic boundary fit, context basemap switcher (`Streets`, `Basemap`, `Dark`), observation switching (`Newer`/`Older` or table selection without stale imagery), and URL-synced reload persistence (`?image=...`).

> **Note:** Cloud masking, spectral indices (NDVI/EVI/SAVI), change detection, biomass/carbon analytics, Reports, and Settings are **planned** and not yet implemented (see [Current Implementation Status and Roadmap](#current-implementation-status-and-roadmap)).

---

## Technology Stack

### Frontend
- **React 19** (JavaScript, JSX)
- **Vite 8** (development server & bundler)
- **Tailwind CSS 4** (`@tailwindcss/vite`)
- **React Router DOM 7**
- **Axios**
- **Lucide React**
- **MapLibre GL JS 6**
- **@mapbox/mapbox-gl-draw**
- **Turf.js** (`@turf/turf`)

### Backend
- **Python 3.13**
- **FastAPI**
- **Uvicorn**
- **SQLAlchemy 2.0**
- **GeoAlchemy2**
- **Shapely**
- **Pydantic & Pydantic Settings**
- **Psycopg 3** (`psycopg[binary]`)
- **Alembic**
- **httpx & pytest** (testing)

### Database & Geospatial Storage
- **PostgreSQL 16**
- **PostGIS 3.4** (`postgis/postgis:16-3.4-alpine`)

### Satellite & Geospatial Processing
- **Google Earth Engine Python API** (`earthengine-api`)
- **Sentinel-2 Surface Reflectance Harmonized** (`COPERNICUS/S2_SR_HARMONIZED`)

### Infrastructure
- **Docker**
- **Docker Compose**

---

## System Architecture

FOREST IQ runs as a three-service Docker Compose stack separating the React SPA, FastAPI geospatial API, and PostGIS database. For satellite imagery, FastAPI acts as a **validated backend tile proxy**: Earth Engine generates clipped RGB map IDs server-side and FastAPI streams authorized `image/png` tiles to MapLibre GL JS over an opaque, time-limited session token (`TILE_SESSION_TTL_SECONDS = 1800`). Neither `EE_PROJECT_ID`, Google Cloud credentials, nor raw `earthengine.googleapis.com` URLs are exposed to the browser.

```mermaid
flowchart TB
    Browser["React Frontend (Vite + MapLibre GL JS + Tailwind CSS)"]
    API["FastAPI Backend (Python 3.13 + SQLAlchemy + GeoAlchemy2)"]
    DB[("PostgreSQL 16 + PostGIS 3.4")]
    EE["Google Earth Engine Python API"]
    S2[("COPERNICUS/S2_SR_HARMONIZED")]
    TileCache["In-Memory Bounded Tile Session & PNG Cache"]

    Browser -->|"REST JSON over HTTP (:8000)"| API
    API -->|"GeoJSON Polygon / Point CRUD & Spatial Metrics"| DB
    API -->|"filterBounds / filterDate / clip / getMapId"| EE
    EE -->|"Scene Metadata & Clipped RGB Imagery"| S2
    API -->|"Registers Scoped Map Session Token"| TileCache
    EE -->|"Authenticated TileFetcher PNG Bytes"| API
    API -->|"Validated PNG Proxy Tiles (/tiles/{z}/{x}/{y}?token=...)"| Browser
```

### Component Responsibilities

| Component | Responsibility |
| :--- | :--- |
| **React Frontend** | Interactive Live Map drawing/editing, Registered Areas CRUD UI, Analysis workspace, observation filtering/pagination, and MapLibre satellite RGB + vector boundary rendering. |
| **FastAPI Backend** | GeoJSON validation and RFC 7946 normalization (`Shapely`), authoritative PostGIS metric persistence, Earth Engine client lifecycle, Sentinel-2 metadata querying, and authenticated PNG tile proxying. |
| **PostgreSQL + PostGIS** | Persistent source of truth for registered forest boundaries (`GEOMETRY(POLYGON, 4326)`), centroids (`GEOMETRY(POINT, 4326)`), geodesic areas, and spatial indexing. |
| **Google Earth Engine** | Server-side filtering of `COPERNICUS/S2_SR_HARMONIZED`, scene metadata extraction, polygon clipping, and map tile computation. |

---

## Application Workflow

```mermaid
flowchart LR
    S1["1. Open Live Map"] --> S2["2. Draw & Validate Forest Polygon"]
    S2 --> S3["3. Submit Registration Modal"]
    S3 --> S4["4. Persist Geometry & Metrics in PostgreSQL/PostGIS"]
    S4 --> S5["5. Review, Edit, or Delete in Registered Areas"]
    S4 --> S6["6. Select Forest in Analysis"]
    S6 --> S7["7. Fetch Sentinel-2 Observations via Earth Engine"]
    S7 --> S8["8. Click View Satellite Image on an Observation"]
    S8 --> S9["9. View Clipped True-Color RGB + Forest Overlay in MapLibre"]
```

---

## Database Architecture

The database schema is managed through Alembic migrations ([f2cfe31ed4aa_create_forest_areas_table.py](backend/alembic/versions/f2cfe31ed4aa_create_forest_areas_table.py)) and mapped via the `ForestArea` SQLAlchemy 2.0 model ([forest_area.py](backend/app/models/forest_area.py)).

### Table: `forest_areas`

| Column | Type | Constraints / Default | Description |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | Primary key, `server_default=gen_random_uuid()` | Server-generated permanent forest identifier. |
| `name` | `VARCHAR(150)` | `NOT NULL`, `char_length(trim(name)) >= 2` | Human-readable forest area name. |
| `description` | `TEXT` | `NULL` | Optional descriptive notes. |
| `boundary` | `GEOMETRY(POLYGON, 4326)` | `NOT NULL`, GiST indexed | Registered forest polygon normalized to WGS84 (`EPSG:4326`). |
| `area_hectares` | `NUMERIC(14, 4)` | `NOT NULL`, `area_hectares > 0` | Authoritative geodesic area in hectares computed in PostGIS (`ST_Area(boundary::geography) / 10000`). |
| `area_sq_km` | `NUMERIC(14, 6)` | `NOT NULL`, `area_sq_km > 0` | Authoritative geodesic area in square kilometres (`ST_Area(boundary::geography) / 1000000`). |
| `centroid` | `GEOMETRY(POINT, 4326)` | `NOT NULL` | Geometric centroid point (`ST_Centroid(boundary)`). |
| `vertex_count` | `INTEGER` | `NOT NULL`, `vertex_count >= 3` | Unique exterior ring vertex count (excluding closing coordinate). |
| `status` | `VARCHAR(32)` | `NOT NULL`, `server_default='registered'` | Record lifecycle status (`registered`). |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL`, `server_default=now()` | UTC creation timestamp. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL`, `server_default=now()` | UTC last-updated timestamp. |

### Indexes & Spatial Support
- **Extension:** `CREATE EXTENSION IF NOT EXISTS postgis;` enabled before table creation.
- **Spatial Index:** `ix_forest_areas_boundary` using **GiST** on `forest_areas(boundary)` for fast spatial bounding queries.
- Temporary Earth Engine map IDs and proxy session tokens are kept exclusively in backend process memory and are **not** stored in PostgreSQL.

---

## Project Directory Structure

```text
FOREST IQ/
├── backend/
│   ├── alembic/
│   │   ├── versions/
│   │   │   └── f2cfe31ed4aa_create_forest_areas_table.py
│   │   ├── env.py
│   │   ├── README
│   │   └── script.py.mako
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── endpoints/
│   │   │       │   ├── forest_areas.py
│   │   │       │   └── health.py
│   │   │       └── router.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── database.py
│   │   │   ├── earth_engine.py
│   │   │   └── exceptions.py
│   │   ├── models/
│   │   │   └── forest_area.py
│   │   ├── repositories/
│   │   │   ├── forest_area_repository.py
│   │   │   └── health_repository.py
│   │   ├── schemas/
│   │   │   ├── forest_area.py
│   │   │   ├── health.py
│   │   │   └── satellite_imagery.py
│   │   ├── services/
│   │   │   ├── forest_area_service.py
│   │   │   ├── health_service.py
│   │   │   ├── satellite_imagery_service.py
│   │   │   └── satellite_visualization_service.py
│   │   ├── utils/
│   │   │   └── geometry.py
│   │   └── main.py
│   ├── tests/
│   │   ├── test_earth_engine.py
│   │   ├── test_forest_areas.py
│   │   ├── test_health.py
│   │   ├── test_satellite_imagery.py
│   │   └── test_satellite_visualization.py
│   ├── .dockerignore
│   ├── .env.example
│   ├── alembic.ini
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/
│   ├── public/
│   │   ├── favicon.svg
│   │   └── icons.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── analysis/
│   │   │   │   ├── SatelliteImageViewer.jsx
│   │   │   │   └── SatelliteObservationsTable.jsx
│   │   │   ├── common/
│   │   │   │   └── StatusBadge.jsx
│   │   │   ├── forest/
│   │   │   │   ├── DeleteEditingPolygonModal.jsx
│   │   │   │   ├── DeleteForestModal.jsx
│   │   │   │   ├── ForestInfoPanel.jsx
│   │   │   │   ├── ForestRegistrationModal.jsx
│   │   │   │   ├── GeoJSONViewer.jsx
│   │   │   │   └── RegisteredAreaDetailPanel.jsx
│   │   │   ├── layout/
│   │   │   │   ├── Header.jsx
│   │   │   │   └── Sidebar.jsx
│   │   │   └── map/
│   │   │       ├── DrawingToolbar.jsx
│   │   │       ├── ForestMap.jsx
│   │   │       ├── LocationSearch.jsx
│   │   │       ├── MapControls.jsx
│   │   │       ├── MapStyleSwitcher.jsx
│   │   │       └── PolygonLayer.jsx
│   │   ├── constants/
│   │   │   ├── config.js
│   │   │   └── mapConfig.js
│   │   ├── context/
│   │   │   ├── ForestAreasContext.jsx
│   │   │   └── forestAreasStore.js
│   │   ├── hooks/
│   │   │   ├── useForestAreas.js
│   │   │   ├── useForestMap.js
│   │   │   ├── useForestRegistration.js
│   │   │   ├── usePolygonDrawing.js
│   │   │   └── useSystemHealth.js
│   │   ├── layouts/
│   │   │   └── MainLayout.jsx
│   │   ├── pages/
│   │   │   ├── AnalysisPage.jsx
│   │   │   ├── ForestAnalysisWorkspacePage.jsx
│   │   │   ├── ForestAreaPage.jsx
│   │   │   ├── FoundationStatusPage.jsx
│   │   │   └── RegisteredAreasPage.jsx
│   │   ├── routes/
│   │   │   └── AppRoutes.jsx
│   │   ├── services/
│   │   │   ├── apiClient.js
│   │   │   ├── forestAreaService.js
│   │   │   ├── geocodingService.js
│   │   │   └── healthService.js
│   │   ├── utils/
│   │   │   ├── geoJsonUtils.js
│   │   │   └── geoUtils.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

---

## Prerequisites

### For Docker Compose (Recommended)
- **Git**
- **Docker Desktop** (or Docker Engine) with **Docker Compose v2+**
- **Google Cloud Project** with the **Google Earth Engine API** enabled and registered
- **Google Earth Engine CLI authentication** completed on your host machine (`~/.config/earthengine/credentials`)

### Additional Prerequisites for Non-Docker Local Execution
- **Python 3.13+** (`python:3.13-slim` is used in `backend/Dockerfile`)
- **Node.js 22+** and **npm** (`node:22-alpine` is used in `frontend/Dockerfile`)
- **PostgreSQL 16** with the **PostGIS 3.4+** extension

---

## Environment Configuration

Never commit real `.env` files or Earth Engine credentials. `.gitignore` excludes `.env`, `.env.*`, `.config/earthengine/`, and `credentials`.

### 1. Root `.env` (used by Docker Compose)

Create a root `.env` from `.env.example`:

```bash
cp .env.example .env
```

Recommended root `.env` structure:

```env
# PostgreSQL + PostGIS (Docker Compose)
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_local_password
POSTGRES_DB=forest_iq
POSTGRES_PORT=5432

# Backend Application
APP_NAME=FOREST IQ API
APP_VERSION=0.1.0
DEBUG=true
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
EE_PROJECT_ID=your-google-cloud-project-id

# Frontend Application (browser-accessible backend URL)
VITE_API_BASE_URL=http://localhost:8000
```

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `POSTGRES_USER` | Yes | PostgreSQL username for container initialization and SQLAlchemy `DATABASE_URL`. |
| `POSTGRES_PASSWORD` | Yes | PostgreSQL password. Choose a strong local password and never commit it. |
| `POSTGRES_DB` | No (`forest_iq`) | Target PostGIS database name. |
| `POSTGRES_PORT` | No (`5432`) | Host port mapped to container PostgreSQL `5432` (set e.g. `5435` if host `5432` is occupied). |
| `CORS_ORIGINS` | Yes | Comma-separated or JSON list of allowed frontend origins. |
| `EE_PROJECT_ID` | Yes (for Sentinel-2) | Google Cloud Project ID enabled for Earth Engine. Supplied only to `backend`. |
| `VITE_API_BASE_URL` | Yes | Browser-facing FastAPI base URL (`http://localhost:8000`). |

### 2. Optional Local Overrides (`backend/.env` and `frontend/.env`)

When running services directly outside Docker:

- `backend/.env.example` documents `DATABASE_URL`, `APP_NAME`, `APP_VERSION`, `DEBUG`, `CORS_ORIGINS`, and `EE_PROJECT_ID` (plus optional `EE_REQUEST_TIMEOUT_SECONDS`, default `30.0`).
- `frontend/.env.example` documents optional UI map & geocoding overrides:
  - `VITE_API_BASE_URL=http://localhost:8000`
  - `VITE_MAPTILER_API_KEY=` — optional MapTiler key; leave blank to use built-in zero-key **Esri World Imagery**, **Esri World Boundaries & Places**, and **OpenFreeMap Liberty** styles.
  - `VITE_MAP_STYLE_SATELLITE_URL`, `VITE_MAP_STYLE_HYBRID_URL`, `VITE_MAP_STYLE_STREETS_URL` — optional custom MapLibre style URLs.
  - `VITE_GEOCODING_API_URL` — defaults to `https://nominatim.openstreetmap.org/search`.

**Security boundary:** Earth Engine project identifiers and credentials must **never** be placed in `VITE_*` variables or exposed to the React frontend.

---

## Google Earth Engine Authentication

FOREST IQ's FastAPI backend initializes the Earth Engine Python SDK (`earthengine-api`) inside the `backend` container while keeping credentials outside the repository.

1. **Enable Earth Engine on Google Cloud:** Enable the Earth Engine API on your Google Cloud project and ensure your account has permission to initialize against it.
2. **Authenticate on your host machine:** Install `earthengine-api` (or use a local Python virtual environment) and run interactive OAuth authentication on your host:
   ```bash
   pip install earthengine-api
   earthengine authenticate
   ```
   This generates user credentials at `~/.config/earthengine/credentials` on your host machine.
3. **Configure Project ID:** Set `EE_PROJECT_ID=your-google-cloud-project-id` in root `.env`.
4. **Read-Only Docker Credential Mount:** `docker-compose.yml` mounts host credentials into the backend container (which runs as `root` inside `python:3.13-slim`):
   ```yaml
   volumes:
     - ${HOME}/.config/earthengine:/root/.config/earthengine:ro
   ```
   The container reads your host credentials without copying them into source files or Docker build layers.
5. **Backend Initialization:** FastAPI calls `initialize_earth_engine(settings.EE_PROJECT_ID)` during application lifespan startup (`backend/app/main.py`) and reuses that client across Sentinel-2 requests.

Verify Earth Engine connectivity inside the running backend container:

```bash
docker compose exec -T backend python -c '
import os, ee
ee.Initialize(project=os.environ["EE_PROJECT_ID"])
print(ee.String("FOREST IQ DOCKER CONNECTED").getInfo())
'
```

---

## Installation and Execution

### 1. Clone the repository

```bash
git clone YOUR_REPOSITORY_URL
cd "YOUR_PROJECT_DIRECTORY"
```

### 2. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` to set `POSTGRES_PASSWORD`, `CORS_ORIGINS`, `VITE_API_BASE_URL`, and `EE_PROJECT_ID` (and `POSTGRES_PORT` if `5432` is already in use locally).

### 3. Start the application with Docker Compose

```bash
docker compose up -d --build
```

If initializing a fresh database for the first time, apply Alembic migrations inside the backend container:

```bash
docker compose exec -T backend alembic upgrade head
```

### 4. Check running containers and health

```bash
docker compose ps
curl http://localhost:8000/api/v1/health
```

### 5. View backend logs

```bash
docker compose logs -f backend
```

### 6. Access the application

- **Frontend (FOREST IQ App):** http://localhost:5173
  - **Live Map:** http://localhost:5173/
  - **Registered Areas:** http://localhost:5173/registered-areas
  - **Analysis Workspace:** http://localhost:5173/analysis
  - **Foundation Status View:** http://localhost:5173/system-status
- **Backend API Base:** http://localhost:8000
- **Interactive Swagger UI:** http://localhost:8000/docs
- **ReDoc API Reference:** http://localhost:8000/redoc
- **OpenAPI Schema JSON:** http://localhost:8000/openapi.json

### Stopping and Restarting Safely

```bash
# Stop containers safely while preserving PostgreSQL data in forest_iq_pgdata
docker compose down

# Restart containers later
docker compose up -d
```

> **Important:** PostgreSQL data is stored in the named Docker volume `forest_iq_pgdata`. **Never run `docker compose down -v` during normal shutdown**, as `-v` permanently deletes the named database volume and all registered forest records.

### Running Tests

Run backend unit/integration tests inside the Dockerized backend:

```bash
docker compose exec -T backend pytest -v
```

Run frontend linting and production build check:

```bash
cd frontend
npm run lint
npm run build
```

---

## API Documentation

Interactive OpenAPI documentation is served at **http://localhost:8000/docs** (Swagger UI) and **http://localhost:8000/redoc** (ReDoc).

### Health Checks

#### `GET /`
Returns API status and documentation entry points.

#### `GET /api/v1/health`
Verifies real PostgreSQL + PostGIS connectivity via SQL queries (`503` if disconnected).

Example response (`200 OK`):

```json
{
  "api_status": "ok",
  "database_status": "connected",
  "database_name": "forest_iq",
  "postgis_enabled": true,
  "postgis_version": "3.4.3",
  "version": "0.1.0",
  "detail": null
}
```

### Forest Area Registration, Retrieval, Editing & Deletion

> **Note:** Individual forest details on the frontend are hydrated from the record returned by `GET /api/forest-areas` (or route state); there is no separate single-record `GET /api/forest-areas/{forest_id}` endpoint.

#### `POST /api/forest-areas`
Registers a new forest boundary. Validates GeoJSON `Polygon` coordinates, enforces WGS84 closure/orientation via Shapely, computes authoritative area and centroid in PostGIS, and persists to `forest_areas`.

- **Request body:** `{ "name": "string", "description": "string | null", "boundary": GeoJSONFeatureOrPolygon }`
- **Response (`201 Created`):** Persisted `ForestAreaResponse` with server-generated UUID `id`, `boundary` Feature, `area_hectares`, `area_sq_km`, `centroid`, `vertex_count`, `status`, `created_at`, `updated_at`.

#### `GET /api/forest-areas`
Lists all registered forest areas ordered by `created_at DESC` (`200 OK`, `list[ForestAreaResponse]`).

#### `PUT /api/forest-areas/{forest_id}`
Updates an existing forest area's boundary and optional `name` / `description`, recalculating area, centroid, and vertex count in PostGIS.

- **Path parameters:** `forest_id` (UUID)
- **Responses:** `200 OK` (updated `ForestAreaResponse`), `404` if not found, `422` on invalid geometry/input.

#### `DELETE /api/forest-areas/{forest_id}`
Deletes a single registered forest area from PostgreSQL.

- **Path parameters:** `forest_id` (UUID)
- **Responses:** `204 No Content` on success, `404` if not found, `409` on referential integrity conflict.

### Sentinel-2 Metadata Retrieval

#### `GET /api/forest-areas/{forest_id}/satellite-images`
Retrieves paginated `COPERNICUS/S2_SR_HARMONIZED` observation metadata intersecting the persisted forest boundary in Earth Engine, sorted descending by `system:time_start`.

- **Path parameters:** `forest_id` (UUID)
- **Query parameters:**
  - `start_date` (optional `YYYY-MM-DD`, inclusive; defaults to 90 days before `end_date`)
  - `end_date` (optional `YYYY-MM-DD`, **exclusive** upper bound in Earth Engine `filterDate`; defaults to current UTC date)
  - `page` (optional `int >= 1`, default `1`)
  - `page_size` (optional `int`, `1–100`, default `20`)

Example response (`200 OK`):

```json
{
  "forest_id": "490dab9c-e2ca-4103-9945-3b93b61d09d5",
  "forest_name": "Nilgiri Buffer East",
  "dataset": "COPERNICUS/S2_SR_HARMONIZED",
  "date_range": {
    "start_date": "2026-09-12",
    "end_date": "2026-12-11",
    "end_date_exclusive": true
  },
  "total_images": 22,
  "returned_count": 20,
  "page": 1,
  "page_size": 20,
  "total_pages": 2,
  "has_next": true,
  "has_previous": false,
  "cloud_percentage_scope": "scene_level",
  "images": [
    {
      "image_id": "20261208T051219_20261208T052441_T43PFN",
      "acquisition_date": "2026-12-08",
      "acquisition_timestamp": 1796707554276,
      "cloud_percentage": 8.73643,
      "mgrs_tile": "43PFN",
      "spacecraft_name": "Sentinel-2B",
      "product_id": "S2B_MSIL2A_20261208T051219_N0513_R019_T43PFN_20261208T084600"
    }
  ],
  "message": null
}
```

### Satellite Visualization & Raster Tile Proxy

#### `GET /api/forest-areas/{forest_id}/satellite-images/{image_id}/visualization`
Verifies the requested `image_id` intersects the saved forest boundary, clips it to the polygon, creates an Earth Engine true-color RGB map (`B4`, `B3`, `B2`; `min=0`, `max=3000`, `gamma=1.2`, PNG), and returns a scoped backend proxy tile URL template.

- **Path parameters:** `forest_id` (UUID), `image_id` (Sentinel-2 `system:index`)

Example response (`200 OK`):

```json
{
  "forest_id": "490dab9c-e2ca-4103-9945-3b93b61d09d5",
  "forest_name": "Nilgiri Buffer East",
  "image_id": "20261123T051121_20261123T052047_T43PFN",
  "acquisition_date": "2026-11-23",
  "acquisition_timestamp": 1795411550854,
  "cloud_percentage": 0.186936,
  "cloud_percentage_scope": "scene_level",
  "mgrs_tile": "43PFN",
  "spacecraft_name": "Sentinel-2C",
  "product_id": "S2C_MSIL2A_20261123T051121_N0513_R019_T43PFN_20261123T095510",
  "dataset": "COPERNICUS/S2_SR_HARMONIZED",
  "visualization": {
    "type": "true_color_rgb",
    "bands": ["B4", "B3", "B2"],
    "min": 0.0,
    "max": 3000.0,
    "gamma": 1.2,
    "format": "png"
  },
  "tile_url_template": "http://localhost:8000/api/forest-areas/490dab9c-e2ca-4103-9945-3b93b61d09d5/satellite-images/20261123T051121_20261123T052047_T43PFN/tiles/{z}/{x}/{y}?token=OPAQUE_SESSION_TOKEN",
  "tile_delivery": "backend_proxy",
  "tile_size": 256,
  "expires_at": null
}
```

#### `GET /api/forest-areas/{forest_id}/satellite-images/{image_id}/tiles/{z}/{x}/{y}`
Serves PNG raster tiles for an active, server-issued proxy session.

- **Path parameters:** `forest_id` (UUID), `image_id`, `z` (`0–22`), `x` (`0..2^z - 1`), `y` (`0..2^z - 1`)
- **Query parameters:** `token` (required opaque session token bound to `(forest_id, image_id)`)
- **Responses:** `200 OK` (`image/png`), `403` invalid/mismatched token, `410` expired session, `422` invalid coordinates/image ID, `502`/`504` upstream Earth Engine error or timeout.

---

## Current Implementation Status and Roadmap

### Implemented and Verified
- Full-stack Docker Compose environment (React/Vite + FastAPI + PostgreSQL/PostGIS).
- Real DB health diagnostics (`GET /api/v1/health`) and Alembic geospatial migrations (`forest_areas`).
- **Live Map:** Global MapLibre map, style switcher, location/coordinate search, polygon draw/edit/delete, GeoJSON normalization, and forest registration.
- **Registered Areas:** DB-backed summary cards, list/search/details, GeoJSON inspection, **View on Map**, **Edit Forest Area** (vertex edit & boundary replacement), and **Delete**.
- **Google Earth Engine Integration:** Host credential mount (`:ro`), FastAPI startup initialization, `EE_PROJECT_ID` config.
- **Sentinel-2 Analysis & Visualization:** Paginated `COPERNICUS/S2_SR_HARMONIZED` metadata retrieval with date filters, true-color RGB (`B4`/`B3`/`B2`) polygon-clipped Earth Engine visualization, validated backend PNG tile proxy, MapLibre satellite viewer with forest boundary overlay, and observation switching.
- Automated backend `pytest` suite (22 tests) and frontend `oxlint`/`vite build` checks.

### Partially Implemented / UI Placeholders
- **Reports** and **Settings** sidebar navigation items exist in `Sidebar.jsx` as disabled `Soon` placeholders with no backing routes or APIs.

### Planned
- Cloud masking & polygon-level clear-pixel filtering.
- Spectral vegetation indices (**NDVI**, **EVI**, **SAVI**).
- Multi-date forest change detection & alerts.
- Above-ground biomass, carbon stock, and CO₂ equivalent estimation.
- Historical forest monitoring time series.
- Exportable monitoring **Reports** and workspace **Settings**.
- Authentication and role-based access control.

---

## Troubleshooting

### Container name conflict (`forest_iq_backend`, `forest_iq_database`, `forest_iq_frontend`)
Stop stale containers cleanly without touching the database volume:
```bash
docker compose down
docker compose up -d
```

### PostgreSQL connection failure or password mismatch
- Ensure root `.env` defines `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB`.
- Note that `POSTGRES_PASSWORD` only sets the database password when the `forest_iq_pgdata` volume is initialized for the first time. If you later change `POSTGRES_PASSWORD` in `.env` against an existing volume, update the Postgres user's password via SQL rather than running `docker compose down -v`:
  ```bash
  docker compose exec database psql -U postgres -c "ALTER USER postgres WITH PASSWORD 'your_new_password';"
  ```

### Port conflicts (`5173`, `8000`, `5432`)
- Check local listeners (`lsof -i :5173`, `lsof -i :8000`, `lsof -i :5432`).
- If PostgreSQL is already running locally on `5432`, set `POSTGRES_PORT=5435` (or another free port) in `.env` and recreate containers with `docker compose up -d`.

### Missing Earth Engine credentials or authentication errors
- Symptom: Backend returns `502 Bad Gateway` with `"Google Earth Engine client is not initialized or credentials are unavailable."`
- Confirm `~/.config/earthengine/credentials` exists on your host (`ls -la ~/.config/earthengine`). If missing, run `earthengine authenticate` on the host machine.
- Confirm `EE_PROJECT_ID` in root `.env` matches a Google Cloud project with the Earth Engine API enabled, then restart the backend:
  ```bash
  docker compose restart backend
  ```

### Docker credential volume mount issues
- `docker-compose.yml` mounts `${HOME}/.config/earthengine:/root/.config/earthengine:ro`. Verify `echo $HOME` on your shell resolves to the same user home directory where `earthengine authenticate` saved credentials, and inspect the mount inside the container:
  ```bash
  docker compose exec -T backend ls -la /root/.config/earthengine
  ```

### Frontend cannot reach backend API
- Check `VITE_API_BASE_URL=http://localhost:8000` and `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173` in root `.env`.
- Verify `curl http://localhost:8000/api/v1/health` returns `200 OK`.

### Missing Sentinel-2 observations for a valid forest
- Verify the selected date range: Earth Engine `filterDate` treats `end_date` as **exclusive** (`[start_date, end_date)`), so widen `start_date` or move `end_date` to today's UTC date and click **Apply Filter** (or **Reset**).

### Satellite tile loading errors or `410 Gone`
- Active proxy tile sessions live in backend memory with a 30-minute TTL (`1800s`). If the backend container restarted or a session expired, click **Retry** on the viewer banner (or re-click **View Satellite Image**) to generate a fresh map session.
- If Earth Engine times out (`504 Gateway Timeout`), retry the request or verify outbound network access from `forest_iq_backend`.

---

## Security Considerations

- **Secrets & Environment Files:** Never commit `.env`, `backend/.env`, `frontend/.env`, or Earth Engine credential files. Only `.env.example` templates are tracked in Git.
- **Earth Engine Credential Isolation:** Host credentials are mounted read-only (`:ro`) solely into `forest_iq_backend`. Frontend code contains zero Google credentials or `EE_PROJECT_ID` values.
- **Scoped Backend Tile Proxy:** Map tile requests go through FastAPI (`/tiles/{z}/{x}/{y}?token=...`), which strictly validates integer XYZ bounds and checks that the opaque server-issued token matches the requested `(forest_id, image_id)` pair. FastAPI never acts as an open/arbitrary URL proxy.
- **Database Access:** PostgreSQL (`forest_iq_database`) receives connections via SQLAlchemy parameterized/PostGIS expressions from the backend only.
- **No Authentication in Current MVP:** User login, API authorization, rate limiting, and TLS termination are **not** yet implemented. Run FOREST IQ in trusted local/development environments and do not treat the current MVP as hardened for public production exposure.

---

## License and Contribution

### License
No `LICENSE` file is currently present in this repository. All rights are retained by the repository author until an explicit license is added.

### Contributing
1. Fork or branch from `main` (`git checkout -b feat/your-feature`).
2. Keep changes scoped and verify both backend tests (`docker compose exec -T backend pytest -v`) and frontend checks (`npm run lint && npm run build`).
3. Ensure no `.env` files or credential artifacts are staged (`git status`).
4. Open a pull request describing the change and verification performed.
