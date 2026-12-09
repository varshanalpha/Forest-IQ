# FOREST IQ

**Global Forest Monitoring & Intelligence Platform**

FOREST IQ is a modular, geospatial-ready full-stack platform designed for global forest monitoring, spatial analytics, and future satellite/AI-ML workflows. This repository establishes the foundational architecture separating the React frontend, FastAPI backend, and PostgreSQL + PostGIS database.

---

## 1. Technology Stack

### Frontend
- **React.js** (JavaScript)
- **Vite** (Development server & bundler)
- **Tailwind CSS** (`@tailwindcss/vite`)
- **React Router DOM**
- **Lucide React**
- **Axios** (Centralized HTTP client)
- **MapLibre GL JS** (Installed for upcoming geospatial map views)

### Backend
- **Python 3.13+**
- **FastAPI**
- **Uvicorn**
- **SQLAlchemy 2.0**
- **Pydantic & Pydantic Settings**
- **Psycopg 3** (`psycopg[binary]`)
- **Alembic** (Database schema migrations)

### Database & Infrastructure
- **PostgreSQL 16** with **PostGIS 3.4**
- **Docker** & **Docker Compose**

---

## 2. Project Folder Structure

```text
FOREST-IQ/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/
│   │   │   └── layout/
│   │   ├── pages/
│   │   ├── layouts/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── utils/
│   │   ├── constants/
│   │   ├── routes/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── .dockerignore
│   ├── .env.example
│   ├── .gitignore
│   ├── Dockerfile
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
│
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── endpoints/
│   │   │       └── router.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── database.py
│   │   │   └── exceptions.py
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── repositories/
│   │   ├── utils/
│   │   └── main.py
│   ├── alembic/
│   ├── tests/
│   ├── .dockerignore
│   ├── .env.example
│   ├── .gitignore
│   ├── alembic.ini
│   ├── Dockerfile
│   └── requirements.txt
│
├── .env.example
├── .gitignore
├── docker-compose.yml
└── README.md
```

---

## 3. Prerequisites

### For Local Development
- **Node.js** 20+ and **npm** 10+
- **Python** 3.13+
- **PostgreSQL** with **PostGIS** extension installed

### For Docker Development
- **Docker** and **Docker Compose** (v2+)

---

## 4. Environment Configuration

Environment templates are provided in `.env.example` files. Never commit real `.env` files.

### Root `.env` (for Docker Compose)
```bash
cp .env.example .env
```
Variables:
- `POSTGRES_USER` — PostgreSQL username
- `POSTGRES_PASSWORD` — PostgreSQL password
- `POSTGRES_DB` — Database name (`forest_iq`)
- `APP_NAME` — Backend display name
- `APP_VERSION` — Backend API version
- `DEBUG` — Debug flag (`true` / `false`)
- `CORS_ORIGINS` — Comma-separated allowed frontend origins (e.g. `http://localhost:5173,http://127.0.0.1:5173`)
- `VITE_API_BASE_URL` — Browser-accessible backend base URL (`http://localhost:8000`)

### Backend `backend/.env` (for Local Development)
```bash
cp backend/.env.example backend/.env
```
Variables:
- `DATABASE_URL` — e.g. `postgresql+psycopg://<user>:<password>@localhost:5432/forest_iq`
- `APP_NAME`
- `APP_VERSION`
- `DEBUG`
- `CORS_ORIGINS`

### Frontend `frontend/.env` (for Local Development)
```bash
cp frontend/.env.example frontend/.env
```
Variables:
- `VITE_API_BASE_URL` — e.g. `http://localhost:8000`
- `VITE_MAPTILER_API_KEY` — Optional MapTiler API key for MapTiler Satellite, Hybrid (`Satellite + Labels`), and Streets vector styles. Leave blank to use the built-in zero-key provider (**Esri World Imagery** + **Esri World Boundaries & Places** + **OpenFreeMap Liberty**).
- `VITE_MAP_STYLE_SATELLITE_URL` / `VITE_MAP_STYLE_HYBRID_URL` / `VITE_MAP_STYLE_STREETS_URL` — Optional custom MapLibre style URLs overriding the default provider per basemap mode.
- `VITE_GEOCODING_API_URL` — Geocoding endpoint (defaults to OpenStreetMap Nominatim `https://nominatim.openstreetmap.org/search`; no API key required)
- `VITE_GEOCODING_API_KEY` — Optional API key if switching to a commercial geocoding provider

---

## 5. Docker Installation & Startup (Recommended)

1. Copy the root environment template and set your credentials:
   ```bash
   cp .env.example .env
   ```

2. Build and start all three services (`database`, `backend`, `frontend`):
   ```bash
   docker compose up --build -d
   ```

3. Check container status and logs:
   ```bash
   docker compose ps
   docker compose logs -f
   ```

4. Access the running services:
   - **Frontend:** http://localhost:5173
   - **Backend API:** http://localhost:8000
   - **Swagger Docs:** http://localhost:8000/docs
   - **Health Endpoint:** http://localhost:8000/api/v1/health

5. Stop containers (persisting database volume):
   ```bash
   docker compose down
   ```

---

## 6. Local Installation & Startup

### Database Setup (PostgreSQL + PostGIS)
Ensure PostgreSQL is running locally, then create the `forest_iq` database and enable PostGIS:
```bash
createdb forest_iq
psql -d forest_iq -c "CREATE EXTENSION IF NOT EXISTS postgis;"
```

### Backend Setup & Start
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your local PostgreSQL credentials
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Run backend unit tests:
```bash
cd backend
.venv/bin/pytest -v
```

### Frontend Setup & Start
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```
The frontend runs on **http://localhost:5173**.

---

## 7. Accessing API Documentation

With the backend running:
- **Swagger UI:** http://localhost:8000/docs
- **ReDoc:** http://localhost:8000/redoc
- **OpenAPI JSON:** http://localhost:8000/openapi.json

---

## 8. Verifying Database Connectivity

1. **Via API Health Endpoint:**
   ```bash
   curl http://localhost:8000/api/v1/health
   ```
   Expected response (`200 OK`):
   ```json
   {
     "api_status": "ok",
     "database_status": "connected",
     "database_name": "forest_iq",
     "postgis_enabled": true,
     "postgis_version": "3.5 USE_GEOS=1 ...",
     "version": "0.1.0",
     "detail": null
   }
   ```

2. **Via PostgreSQL / Docker Container:**
   ```bash
   docker compose exec database psql -U postgres -d forest_iq -c "SELECT current_database(), PostGIS_Version();"
   ```

3. **Via Frontend Status Screen:**
   Open http://localhost:5173 in your browser to view live Frontend, Backend API, and Database connection indicators.
