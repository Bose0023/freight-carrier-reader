from sqlalchemy.orm import Session
from app.models import AppSetting
from app.services.extractors.base import BaseRateCardExtractor
from app.services.extractors.heuristic_extractor import HeuristicRateCardExtractor
from app.services.extractors.llm_extractor import LLMRateCardExtractor

class ExtractorFactory:
    @staticmethod
    def get_extractor(db: Session, requested_provider: str = None) -> BaseRateCardExtractor:
        """
        Dynamically returns the appropriate extractor based on database settings
        and/or user request parameters.
        """
        # Fetch settings from DB
        settings_dict = {}
        try:
            records = db.query(AppSetting).all()
            settings_dict = {r.key: r.value for r in records}
        except Exception:
            pass

        provider = requested_provider or settings_dict.get("ai_provider", "heuristic")
        threshold = float(settings_dict.get("confidence_threshold", 80.0))

        if provider.lower() == "gemini":
            api_key = settings_dict.get("gemini_api_key")
            return LLMRateCardExtractor(provider="gemini", api_key=api_key, confidence_threshold=threshold)
        elif provider.lower() == "openai":
            api_key = settings_dict.get("openai_api_key")
            return LLMRateCardExtractor(provider="openai", api_key=api_key, confidence_threshold=threshold)
        else:
            return HeuristicRateCardExtractor(confidence_threshold=threshold)
