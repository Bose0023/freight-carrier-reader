from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field

# ============================
# Rate Card Item Schemas
# ============================

class RateCardItemBase(BaseModel):
    origin: str = ""
    destination: str = ""
    service: Optional[str] = None
    weight_slab: Optional[str] = None
    base_rate: float = 0.0
    fuel_surcharge: Optional[float] = None
    gst: Optional[float] = None
    confidence: Optional[float] = None
    extraction_status: Optional[str] = None
    weight_min: Optional[float] = 0.0
    weight_max: Optional[float] = None
    min_weight: Optional[float] = None
    max_weight: Optional[float] = None
    weight_unit: str = "kg"
    rate_type: str = "flat"
    currency: str = "USD"
    transit_time: Optional[str] = None
    handling_fee: Optional[float] = None
    minimum_charge: Optional[float] = None
    additional_fees: Dict[str, Any] = Field(default_factory=dict)
    confidence_score: float = 100.0
    field_confidence: Dict[str, float] = Field(default_factory=dict)
    is_manually_edited: bool = False
    needs_review: bool = False
    order_index: int = 0

class RateCardItemCreate(RateCardItemBase):
    pass

class RateCardItemUpdate(BaseModel):
    origin: Optional[str] = None
    destination: Optional[str] = None
    service: Optional[str] = None
    weight_slab: Optional[str] = None
    base_rate: Optional[float] = None
    fuel_surcharge: Optional[float] = None
    gst: Optional[float] = None
    confidence: Optional[float] = None
    extraction_status: Optional[str] = None
    weight_min: Optional[float] = None
    weight_max: Optional[float] = None
    min_weight: Optional[float] = None
    max_weight: Optional[float] = None
    weight_unit: Optional[str] = None
    rate_type: Optional[str] = None
    currency: Optional[str] = None
    transit_time: Optional[str] = None
    handling_fee: Optional[float] = None
    minimum_charge: Optional[float] = None
    additional_fees: Optional[Dict[str, Any]] = None
    is_manually_edited: Optional[bool] = True
    needs_review: Optional[bool] = False

class RateCardItemResponse(RateCardItemBase):
    id: str
    document_id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ============================
# Document Schemas
# ============================

class RateCardDocumentBase(BaseModel):
    carrier_name: Optional[str] = None
    service_type: Optional[str] = None
    currency: str = "USD"
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    validity_start: Optional[str] = None
    validity_end: Optional[str] = None
    fuel_surcharge_percent: Optional[float] = None
    handling_fee: Optional[float] = None
    minimum_charge: Optional[float] = None
    dimensional_factor: Optional[str] = None
    notes: Optional[str] = None

class RateCardDocumentUpdate(BaseModel):
    carrier_name: Optional[str] = None
    service_type: Optional[str] = None
    currency: Optional[str] = None
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    validity_start: Optional[str] = None
    validity_end: Optional[str] = None
    fuel_surcharge_percent: Optional[float] = None
    handling_fee: Optional[float] = None
    minimum_charge: Optional[float] = None
    dimensional_factor: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None

class RateCardDocumentSummary(BaseModel):
    id: str
    filename: str
    original_filename: str
    file_type: str
    file_size_bytes: int
    status: str
    carrier_name: Optional[str] = None
    service_type: Optional[str] = None
    currency: str
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    validity_start: Optional[str] = None
    validity_end: Optional[str] = None
    overall_confidence: Optional[float] = 0.0
    total_items: int = 0
    low_confidence_items: int = 0
    extractor_used: Optional[str] = "heuristic"
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

class RateCardDocumentResponse(RateCardDocumentBase):
    id: str
    filename: str
    original_filename: str
    file_path: str
    file_type: str
    file_size_bytes: int
    status: str
    error_message: Optional[str] = None
    overall_confidence: Optional[float] = 0.0
    field_confidences: Dict[str, Any] = Field(default_factory=dict)
    raw_text: Optional[str] = None
    extractor_used: Optional[str] = "heuristic"
    created_at: datetime
    updated_at: datetime
    items: List[RateCardItemResponse] = Field(default_factory=list)

    class Config:
        from_attributes = True


# ============================
# Extraction Schemas
# ============================

class ExtractionTriggerRequest(BaseModel):
    provider: Optional[str] = None  # "heuristic", "gemini", "openai"
    force_reextract: bool = False

class ExtractionResultResponse(BaseModel):
    document_id: str
    status: str
    carrier_name: Optional[str] = None
    service_type: Optional[str] = None
    currency: str = "USD"
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    fuel_surcharge_percent: Optional[float] = None
    handling_fee: Optional[float] = None
    minimum_charge: Optional[float] = None
    dimensional_factor: Optional[str] = None
    overall_confidence: float
    items_count: int
    low_confidence_count: int
    extractor_used: str
    processing_time_seconds: float
    message: str


# ============================
# Settings & Analytics Schemas
# ============================

class SettingsSchema(BaseModel):
    ai_provider: str = "heuristic"  # heuristic, gemini, openai
    gemini_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None
    confidence_threshold: float = 80.0
    default_currency: str = "USD"
    default_weight_unit: str = "kg"
    ocr_enabled: bool = True

class SettingsUpdate(BaseModel):
    ai_provider: Optional[str] = None
    gemini_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None
    confidence_threshold: Optional[float] = None
    default_currency: Optional[str] = None
    default_weight_unit: Optional[str] = None
    ocr_enabled: Optional[bool] = None

class CarrierStat(BaseModel):
    carrier: str
    count: int
    avg_confidence: float

class AnalyticsSummary(BaseModel):
    total_documents: int
    total_rates_extracted: int
    average_confidence: float
    verified_documents: int
    pending_reviews: int
    carriers: List[CarrierStat]
    status_distribution: Dict[str, int]
    recent_activity: List[RateCardDocumentSummary]


# ============================
# Rate Calculator Schemas
# ============================

class RateCalculationRequest(BaseModel):
    carrier: str
    origin: str
    destination: str
    service: Optional[str] = None
    weight: float
    weight_unit: str = "kg"
    quantity: Optional[int] = 1
    length: Optional[float] = None
    width: Optional[float] = None
    height: Optional[float] = None
    dimension_unit: Optional[str] = "cm"

class CalculationBreakdown(BaseModel):
    base_freight: float
    base_freight_display: str
    fuel_surcharge: Optional[float] = None
    fuel_surcharge_display: str = "Not specified"
    fuel_surcharge_percent: Optional[float] = None
    additional_charges: Optional[float] = None
    additional_charges_display: str = "Not specified"
    taxable_amount: float
    taxable_amount_display: str
    gst: Optional[float] = None
    gst_display: str = "Not specified"
    gst_percent: Optional[float] = None
    final_freight: float
    final_freight_display: str
    currency: str = "USD"

class CalculationSourceInfo(BaseModel):
    carrier_name: str
    document_id: str
    document_name: str
    service: Optional[str] = None
    weight_slab: Optional[str] = None
    matched_tier_id: str
    currency: str = "USD"
    effective_date: Optional[str] = None
    expiry_date: Optional[str] = None
    transit_time: Optional[str] = None
    chargeable_weight: float
    chargeable_weight_unit: str = "kg"
    actual_weight: float
    is_volumetric: bool = False
    volumetric_weight: Optional[float] = None
    minimum_charge_applied: bool = False
    minimum_charge: Optional[float] = None
    confidence_score: Optional[float] = None

class RateCalculationResponse(BaseModel):
    success: bool = True
    error_type: Optional[str] = None
    message: Optional[str] = None
    calculation_id: Optional[str] = None
    history_saved: Optional[bool] = None
    history_warning: Optional[str] = None
    breakdown: Optional[CalculationBreakdown] = None
    source: Optional[CalculationSourceInfo] = None

class CarrierMeta(BaseModel):
    carrier_name: str
    services: List[str] = Field(default_factory=list)
    origins: List[str] = Field(default_factory=list)
    destinations: List[str] = Field(default_factory=list)
    currencies: List[str] = Field(default_factory=list)
    document_count: int = 1

class CalculatorMetaResponse(BaseModel):
    carriers: List[CarrierMeta] = Field(default_factory=list)

class CalculationHistorySummary(BaseModel):
    id: str
    calculation_id: str
    created_at: datetime
    timestamp: Optional[datetime] = None
    carrier: str
    origin: str
    destination: str
    service_level: Optional[str] = None
    service: Optional[str] = None
    quantity: int = 1
    entered_weight: float
    weight_unit: str = "kg"
    chargeable_weight: float
    chargeable_weight_unit: str = "kg"
    is_volumetric: bool = False
    volumetric_weight: Optional[float] = None
    final_freight: float
    currency: str = "USD"
    document_name: Optional[str] = None
    weight_slab: Optional[str] = None

    class Config:
        from_attributes = True

class CalculationHistoryDetail(BaseModel):
    id: str
    calculation_id: str
    created_at: datetime
    timestamp: Optional[datetime] = None
    carrier: str
    origin: str
    destination: str
    service_level: Optional[str] = None
    service: Optional[str] = None
    quantity: int = 1
    entered_weight: float
    weight_unit: str = "kg"
    length: Optional[float] = None
    width: Optional[float] = None
    height: Optional[float] = None
    dimension_unit: Optional[str] = "cm"
    dimensions: Optional[str] = None
    chargeable_weight: float
    chargeable_weight_unit: str = "kg"
    is_volumetric: bool = False
    volumetric_weight: Optional[float] = None
    base_freight: float
    fuel_surcharge: Optional[float] = None
    fuel_surcharge_percent: Optional[float] = None
    additional_charges: Optional[float] = None
    taxable_amount: float
    gst: Optional[float] = None
    gst_percent: Optional[float] = None
    final_freight: float
    currency: str = "USD"
    document_id: Optional[str] = None
    document_name: Optional[str] = None
    weight_slab: Optional[str] = None
    matched_tier_id: Optional[str] = None
    transit_time: Optional[str] = None
    minimum_charge_applied: bool = False
    minimum_charge: Optional[float] = None

    class Config:
        from_attributes = True

