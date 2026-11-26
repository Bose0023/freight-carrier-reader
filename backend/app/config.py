import os
from pathlib import Path

class Settings:
    PROJECT_NAME: str = "Carrier Rate Card AI Extraction SaaS"
    API_V1_STR: str = "/api"
    
    # Paths
    BASE_DIR: Path = Path(__file__).resolve().parent.parent
    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    SAMPLES_DIR: Path = BASE_DIR / "samples"
    
    # Database (SQLite with foreign keys enabled, easy switch to PostgreSQL by setting DATABASE_URL)
    DATABASE_URL: str = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'ratecards.db'}")
    
    # CORS
    CORS_ORIGINS: list = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "*"
    ]
    
    # Default settings
    DEFAULT_CONFIDENCE_THRESHOLD: float = 80.0
    DEFAULT_CURRENCY: str = "USD"
    MAX_FILE_SIZE_MB: int = 25
    ALLOWED_EXTENSIONS: set = {".pdf", ".xlsx", ".xls", ".csv", ".png", ".jpg", ".jpeg", ".json"}

settings = Settings()

# Ensure directories exist
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.SAMPLES_DIR.mkdir(parents=True, exist_ok=True)
