import json
import re
from typing import List, Dict, Any, Optional
import httpx
from app.services.extractors.base import BaseRateCardExtractor, ExtractedRateItem, ExtractionOutput
from app.services.extractors.heuristic_extractor import HeuristicRateCardExtractor

EXTRACTION_SYSTEM_PROMPT = """You are an expert AI logistics and freight rate card parsing engineer.
Extract structured rate card details from the provided document text and tables into strict, valid JSON format.

JSON Schema to return:
{
  "carrier_name": "string (e.g. FedEx, DHL, Maersk, UPS)",
  "service_type": "string (e.g. Priority Overnight, Air Express, Standard LTL, FCL 40ft)",
  "currency": "string (e.g. USD, EUR, GBP)",
  "effective_date": "string or null (YYYY-MM-DD or as listed)",
  "expiry_date": "string or null (YYYY-MM-DD or as listed)",
  "fuel_surcharge_percent": "number or null (e.g. 14.5)",
  "handling_fee": "number or null",
  "minimum_charge": "number or null",
  "dimensional_factor": "string or null (e.g. 5000 cc/kg)",
  "field_confidences": {
    "carrier_name": 95,
    "service_type": 90,
    "currency": 98,
    "effective_date": 90,
    "expiry_date": 85,
    "fuel_surcharge_percent": 90,
    "handling_fee": 85,
    "minimum_charge": 90
  },
  "items": [
    {
      "origin": "string",
      "destination": "string",
      "weight_min": "number (e.g. 0.0)",
      "weight_max": "number or null (e.g. 5.0, null if unlimited)",
      "weight_unit": "string (kg, lbs, cwt, ton)",
      "base_rate": "number (positive numeric rate)",
      "rate_type": "string (flat, per_kg, per_lb, per_container)",
      "transit_time": "string or null (e.g. 2-3 Days)",
      "confidence_score": "number between 0 and 100",
      "field_confidence": {
        "origin": 95,
        "destination": 95,
        "base_rate": 90,
        "weight": 90
      }
    }
  ]
}

Ensure all extracted rates are accurate and realistic. Confidence scores should honestly reflect how clear or ambiguous the source text is. Return ONLY the JSON object, without markdown formatting or commentary.
"""

class LLMRateCardExtractor(BaseRateCardExtractor):
    def __init__(
        self,
        provider: str = "gemini",
        api_key: Optional[str] = None,
        confidence_threshold: float = 80.0
    ):
        self.provider = provider.lower()
        self.api_key = api_key
        self.confidence_threshold = confidence_threshold
        self.heuristic_fallback = HeuristicRateCardExtractor(confidence_threshold)

    def extract(self, raw_text: str, tables: List[List[List[str]]], file_type: str) -> ExtractionOutput:
        if not self.api_key:
            # Fallback smoothly to Heuristic if no key
            print("Notice: No API key provided for LLM extractor, falling back to Intelligent Heuristic engine.")
            output = self.heuristic_fallback.extract(raw_text, tables, file_type)
            output.notes = "Processed using Intelligent Heuristic Engine (LLM API key not configured)."
            return output

        # Format input context for LLM
        table_snippets = []
        for idx, table in enumerate(tables[:5]):  # limit to first 5 tables to fit token budgets
            t_str = "\n".join(["\t".join(row) for row in table[:50]])
            table_snippets.append(f"--- Table {idx + 1} ---\n{t_str}")
        
        tables_context = "\n\n".join(table_snippets)
        prompt_content = f"Document Text:\n{raw_text[:8000]}\n\nExtracted Tables:\n{tables_context[:8000]}"

        try:
            if self.provider == "gemini":
                json_data = self._call_gemini(prompt_content)
            elif self.provider == "openai":
                json_data = self._call_openai(prompt_content)
            else:
                raise ValueError(f"Unknown LLM provider: {self.provider}")

            return self._parse_llm_json(json_data)
        except Exception as e:
            print(f"Warning: LLM extraction failed with {e}. Falling back to Heuristic engine.")
            fallback_res = self.heuristic_fallback.extract(raw_text, tables, file_type)
            fallback_res.notes = f"LLM failed ({str(e)[:100]}). Successfully extracted via Heuristic Engine fallback."
            return fallback_res

    def _call_gemini(self, prompt: str) -> Dict[str, Any]:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={self.api_key}"
        payload = {
            "contents": [
                {
                    "parts": [
                        {"text": EXTRACTION_SYSTEM_PROMPT},
                        {"text": prompt}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.1,
                "response_mime_type": "application/json"
            }
        }
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
            return json.loads(raw_text)

    def _call_openai(self, prompt: str) -> Dict[str, Any]:
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
                {"role": "user", "content": prompt}
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.1
        }
        with httpx.Client(timeout=30.0) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            data = resp.json()
            raw_text = data["choices"][0]["message"]["content"]
            return json.loads(raw_text)

    def _parse_llm_json(self, data: Dict[str, Any]) -> ExtractionOutput:
        carrier = data.get("carrier_name")
        service = data.get("service_type")
        currency = data.get("currency", "USD")
        eff_date = data.get("effective_date")
        exp_date = data.get("expiry_date")
        fsc = data.get("fuel_surcharge_percent")
        handling = data.get("handling_fee")
        min_chg = data.get("minimum_charge")
        dim_factor = data.get("dimensional_factor")
        field_confs = data.get("field_confidences", {})

        items: List[ExtractedRateItem] = []
        raw_items = data.get("items", [])
        for idx, it in enumerate(raw_items):
            conf = float(it.get("confidence_score", 90.0))
            item_fc = it.get("field_confidence", {})
            needs_rev = conf < self.confidence_threshold or any(v < self.confidence_threshold for v in item_fc.values())
            
            items.append(ExtractedRateItem(
                origin=str(it.get("origin", "")),
                destination=str(it.get("destination", "")),
                weight_min=float(it.get("weight_min", 0.0)) if it.get("weight_min") is not None else 0.0,
                weight_max=float(it.get("weight_max")) if it.get("weight_max") is not None else None,
                weight_unit=str(it.get("weight_unit", "kg")),
                base_rate=float(it.get("base_rate", 0.0)),
                rate_type=str(it.get("rate_type", "flat")),
                currency=currency,
                transit_time=it.get("transit_time"),
                fuel_surcharge=fsc,
                handling_fee=handling,
                minimum_charge=min_chg,
                confidence_score=conf,
                field_confidence=item_fc,
                needs_review=needs_rev,
                order_index=idx
            ))

        # Overall confidence
        avg_item_conf = sum(i.confidence_score for i in items) / len(items) if items else 85.0
        avg_hdr_conf = sum(field_confs.values()) / len(field_confs) if field_confs else 90.0
        overall = round((avg_hdr_conf * 0.3) + (avg_item_conf * 0.7), 1)

        return ExtractionOutput(
            carrier_name=carrier,
            service_type=service,
            currency=currency,
            effective_date=eff_date,
            expiry_date=exp_date,
            fuel_surcharge_percent=fsc,
            handling_fee=handling,
            minimum_charge=min_chg,
            dimensional_factor=dim_factor,
            overall_confidence=overall,
            field_confidences=field_confs,
            items=items,
            extractor_used=f"llm_{self.provider}",
            notes=f"Successfully extracted using {self.provider.upper()} AI model. {len(items)} rate tiers parsed."
        )
