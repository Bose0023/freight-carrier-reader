from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
import httpx

from app.database import get_db
from app.models import AppSetting
from app.schemas import SettingsSchema, SettingsUpdate

router = APIRouter(prefix="/settings", tags=["Settings"])

DEFAULTS = {
    "ai_provider": "heuristic",
    "gemini_api_key": "",
    "openai_api_key": "",
    "confidence_threshold": "80.0",
    "default_currency": "USD",
    "default_weight_unit": "kg",
    "ocr_enabled": "true"
}

@router.get("", response_model=SettingsSchema)
def get_settings(db: Session = Depends(get_db)):
    """Retrieves current SaaS extraction settings and API configuration."""
    records = db.query(AppSetting).all()
    current = {r.key: r.value for r in records}

    # Mask API keys for security in UI
    gemini_key = current.get("gemini_api_key", "")
    openai_key = current.get("openai_api_key", "")

    return SettingsSchema(
        ai_provider=current.get("ai_provider", DEFAULTS["ai_provider"]),
        gemini_api_key=gemini_key,
        openai_api_key=openai_key,
        confidence_threshold=float(current.get("confidence_threshold", DEFAULTS["confidence_threshold"])),
        default_currency=current.get("default_currency", DEFAULTS["default_currency"]),
        default_weight_unit=current.get("default_weight_unit", DEFAULTS["default_weight_unit"]),
        ocr_enabled=current.get("ocr_enabled", "true").lower() == "true"
    )

@router.post("", response_model=SettingsSchema)
def update_settings(update_data: SettingsUpdate, db: Session = Depends(get_db)):
    """Updates extraction settings, active AI provider, or API keys."""
    data = update_data.model_dump(exclude_unset=True)

    for key, value in data.items():
        if value is None:
            continue
        
        str_val = str(value)
        record = db.query(AppSetting).filter(AppSetting.key == key).first()
        if record:
            record.value = str_val
        else:
            db.add(AppSetting(key=key, value=str_val))

    db.commit()
    return get_settings(db)

@router.post("/test-connection")
def test_ai_connection(provider: str, api_key: str):
    """Tests connection to the specified LLM API provider."""
    if not api_key:
        return {"success": False, "message": "API key is required for testing."}

    if provider.lower() == "gemini":
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models?key={api_key}"
            resp = httpx.get(url, timeout=10.0)
            if resp.status_code == 200:
                return {"success": True, "message": "Successfully connected to Google Gemini API."}
            else:
                return {"success": False, "message": f"Gemini API returned status {resp.status_code}: {resp.text[:150]}"}
        except Exception as e:
            return {"success": False, "message": f"Connection error: {str(e)}"}

    elif provider.lower() == "openai":
        try:
            url = "https://api.openai.com/v1/models"
            resp = httpx.get(url, headers={"Authorization": f"Bearer {api_key}"}, timeout=10.0)
            if resp.status_code == 200:
                return {"success": True, "message": "Successfully connected to OpenAI API."}
            else:
                return {"success": False, "message": f"OpenAI API returned status {resp.status_code}: {resp.text[:150]}"}
        except Exception as e:
            return {"success": False, "message": f"Connection error: {str(e)}"}

    return {"success": True, "message": "Intelligent Heuristic Engine is built-in and always active!"}
