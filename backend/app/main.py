import sys
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import engine, Base, init_db
from app.routers import documents, extraction, export, analytics, settings as settings_router, calculator
from app.services.sample_generator import generate_all_samples

# Create tables immediately
init_db()

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    generate_all_samples(settings.SAMPLES_DIR)
    yield

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="Production-Ready AI-Powered Carrier Rate Card Extraction SaaS API",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Routers
app.include_router(documents.router, prefix=settings.API_V1_STR)
app.include_router(extraction.router, prefix=settings.API_V1_STR)
app.include_router(export.router, prefix=settings.API_V1_STR)
app.include_router(analytics.router, prefix=settings.API_V1_STR)
app.include_router(settings_router.router, prefix=settings.API_V1_STR)
app.include_router(calculator.router, prefix=settings.API_V1_STR)

@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "service": settings.PROJECT_NAME,
        "database": "sqlite/sql-alchemy-connected",
        "allowed_formats": list(settings.ALLOWED_EXTENSIONS)
    }

@app.get("/", tags=["Root"])
def root():
    return {
        "message": "Welcome to Carrier Rate Card AI Extraction SaaS API",
        "docs": "/docs",
        "health": "/api/health"
    }
