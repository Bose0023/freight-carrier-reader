from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import List, Dict, Any, Optional

@dataclass
class ExtractedRateItem:
    origin: str = ""
    destination: str = ""
    service: Optional[str] = None
    weight_slab: Optional[str] = None
    base_rate: float = 0.0
    fuel_surcharge: Optional[float] = None
    gst: Optional[float] = None
    confidence: float = 100.0
    extraction_status: str = "Extracted"
    weight_min: Optional[float] = 0.0
    weight_max: Optional[float] = None
    weight_unit: str = "kg"
    rate_type: str = "flat"  # flat, per_kg, per_lb, per_100lb, per_container
    currency: str = "USD"
    transit_time: Optional[str] = None
    handling_fee: Optional[float] = None
    minimum_charge: Optional[float] = None
    additional_fees: Dict[str, Any] = field(default_factory=dict)
    confidence_score: float = 100.0  # 0.0 to 100.0
    field_confidence: Dict[str, float] = field(default_factory=dict)
    needs_review: bool = False
    order_index: int = 0

@dataclass
class ExtractionOutput:
    carrier_name: Optional[str] = None
    service_type: Optional[str] = None
    currency: str = "USD"
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    fuel_surcharge_percent: Optional[float] = None
    handling_fee: Optional[float] = None
    minimum_charge: Optional[float] = None
    dimensional_factor: Optional[str] = None
    overall_confidence: float = 0.0
    field_confidences: Dict[str, float] = field(default_factory=dict)
    items: List[ExtractedRateItem] = field(default_factory=list)
    extractor_used: str = "heuristic"
    status: Optional[str] = None
    notes: Optional[str] = None

class BaseRateCardExtractor(ABC):
    @abstractmethod
    def extract(self, raw_text: str, tables: List[List[List[str]]], file_type: str) -> ExtractionOutput:
        """
        Extracts structured rate card metadata and rate items from raw document text and tabular data.
        """
        pass
