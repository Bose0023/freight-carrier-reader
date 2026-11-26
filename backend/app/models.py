import uuid
from datetime import datetime
from typing import Optional
from sqlalchemy import (
    Column,
    String,
    Float,
    Integer,
    Boolean,
    DateTime,
    Text,
    ForeignKey,
    JSON
)
from sqlalchemy.orm import relationship
from app.database import Base

def generate_uuid():
    return str(uuid.uuid4())

class RateCardDocument(Base):
    __tablename__ = "rate_card_documents"

    id = Column(String(36), primary_key=True, default=generate_uuid, index=True)
    filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(50), nullable=False)  # pdf, excel, csv, image
    file_size_bytes = Column(Integer, default=0)
    
    # Status: 'uploaded', 'processing', 'extracted', 'verified', 'failed'
    status = Column(String(50), default="uploaded", index=True)
    error_message = Column(Text, nullable=True)

    # Header Level Metadata
    carrier_name = Column(String(150), nullable=True)
    service_type = Column(String(150), nullable=True)  # Express, Standard, Ground, LTL, FCL, Air
    currency = Column(String(10), default="USD")
    effective_date = Column(String(50), nullable=True)
    expiry_date = Column(String(50), nullable=True)

    @property
    def validity_start(self) -> Optional[str]:
        return self.effective_date

    @validity_start.setter
    def validity_start(self, value: Optional[str]):
        self.effective_date = value

    @property
    def validity_end(self) -> Optional[str]:
        return self.expiry_date

    @validity_end.setter
    def validity_end(self, value: Optional[str]):
        self.expiry_date = value
    fuel_surcharge_percent = Column(Float, nullable=True)
    handling_fee = Column(Float, nullable=True)
    minimum_charge = Column(Float, nullable=True)
    dimensional_factor = Column(String(50), nullable=True)  # e.g., "5000 cc/kg" or "139 in3/lb"
    
    # Confidence Metrics
    overall_confidence = Column(Float, default=0.0)  # 0.0 - 100.0
    field_confidences = Column(JSON, default=dict)    # e.g. {"carrier_name": 95, "currency": 98}

    # Summary & Content
    raw_text = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    extractor_used = Column(String(50), default="heuristic")  # heuristic, gemini, openai

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    items = relationship(
        "RateCardItem",
        back_populates="document",
        cascade="all, delete-orphan",
        order_by="RateCardItem.order_index"
    )


class RateCardItem(Base):
    __tablename__ = "rate_card_items"

    id = Column(String(36), primary_key=True, default=generate_uuid, index=True)
    document_id = Column(String(36), ForeignKey("rate_card_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    
    order_index = Column(Integer, default=0)
    origin = Column(String(150), nullable=False, default="")
    destination = Column(String(150), nullable=False, default="")
    
    # Weight slabs / breaks
    weight_min = Column(Float, nullable=True, default=0.0)
    weight_max = Column(Float, nullable=True)
    weight_unit = Column(String(20), default="kg")  # kg, lbs, cwt, cbm

    @property
    def min_weight(self) -> Optional[float]:
        return self.weight_min

    @min_weight.setter
    def min_weight(self, value: Optional[float]):
        self.weight_min = value

    @property
    def max_weight(self) -> Optional[float]:
        return self.weight_max

    @max_weight.setter
    def max_weight(self, value: Optional[float]):
        self.weight_max = value
    
    # Rate structure
    base_rate = Column(Float, nullable=False, default=0.0)
    rate_type = Column(String(50), default="flat")  # flat, per_kg, per_lb, per_100lb, per_container

    @property
    def service(self) -> Optional[str]:
        return self.rate_type

    @service.setter
    def service(self, value: Optional[str]):
        self.rate_type = value

    currency = Column(String(10), default="USD")
    transit_time = Column(String(100), nullable=True)
    
    # Surcharges and Fees
    fuel_surcharge = Column(Float, nullable=True)
    gst = Column(Float, nullable=True)
    handling_fee = Column(Float, nullable=True)
    minimum_charge = Column(Float, nullable=True)
    additional_fees = Column(JSON, default=dict)  # e.g. {"liftgate": 35.0, "peak_season": 12.5}
    
    # Confidence & Verification
    confidence_score = Column(Float, default=100.0)  # 0.0 - 100.0
    field_confidence = Column(JSON, default=dict)   # {"origin": 95, "destination": 90, "base_rate": 88}
    is_manually_edited = Column(Boolean, default=False)
    needs_review = Column(Boolean, default=False)

    @property
    def weight_slab(self) -> Optional[str]:
        if self.weight_min is not None and self.weight_max is not None:
            return f"{self.weight_min:g} - {self.weight_max:g} {self.weight_unit or 'kg'}"
        elif self.weight_min is not None and self.weight_min > 0:
            return f">{self.weight_min:g} {self.weight_unit or 'kg'}"
        elif self.weight_max is not None:
            return f"0 - {self.weight_max:g} {self.weight_unit or 'kg'}"
        return None

    @property
    def confidence(self) -> float:
        return self.confidence_score

    @confidence.setter
    def confidence(self, value: float):
        self.confidence_score = value

    @property
    def extraction_status(self) -> str:
        if self.is_manually_edited:
            return "Edited"
        if self.needs_review:
            return "Needs Review"
        if self.document and self.document.status == "verified":
            return "Verified"
        return "Extracted"
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationship
    document = relationship("RateCardDocument", back_populates="items")


class AppSetting(Base):
    __tablename__ = "app_settings"

    key = Column(String(100), primary_key=True, index=True)
    value = Column(Text, nullable=False)
    description = Column(String(255), nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


def generate_calc_id():
    return f"CALC-{uuid.uuid4().hex[:8].upper()}"


class CalculationHistory(Base):
    __tablename__ = "calculation_history"

    id = Column(String(50), primary_key=True, default=generate_uuid, index=True)
    calculation_id = Column(String(50), nullable=False, unique=True, index=True, default=generate_calc_id)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    carrier = Column(String(150), nullable=False, index=True)
    origin = Column(String(150), nullable=False)
    destination = Column(String(150), nullable=False)
    service_level = Column(String(150), nullable=True)
    quantity = Column(Integer, default=1)

    # Weights and Dimensions
    entered_weight = Column(Float, nullable=False)
    weight_unit = Column(String(20), default="kg")
    length = Column(Float, nullable=True)
    width = Column(Float, nullable=True)
    height = Column(Float, nullable=True)
    dimension_unit = Column(String(20), default="cm")

    chargeable_weight = Column(Float, nullable=False)
    chargeable_weight_unit = Column(String(20), default="kg")
    is_volumetric = Column(Boolean, default=False)
    volumetric_weight = Column(Float, nullable=True)

    # Cost Breakdown
    base_freight = Column(Float, nullable=False)
    fuel_surcharge = Column(Float, nullable=True)
    fuel_surcharge_percent = Column(Float, nullable=True)
    additional_charges = Column(Float, nullable=True)
    taxable_amount = Column(Float, nullable=False)
    gst = Column(Float, nullable=True)
    gst_percent = Column(Float, nullable=True)
    final_freight = Column(Float, nullable=False)
    currency = Column(String(10), default="USD")

    # Rate Card Source Reference
    document_id = Column(String(36), ForeignKey("rate_card_documents.id", ondelete="SET NULL"), nullable=True, index=True)
    document_name = Column(String(255), nullable=True)
    weight_slab = Column(String(100), nullable=True)
    matched_tier_id = Column(String(36), nullable=True)
    transit_time = Column(String(100), nullable=True)
    minimum_charge_applied = Column(Boolean, default=False)
    minimum_charge = Column(Float, nullable=True)

    # Relationship
    document = relationship("RateCardDocument", backref="calculations", foreign_keys=[document_id])

    @property
    def service(self) -> Optional[str]:
        return self.service_level

    @service.setter
    def service(self, value: Optional[str]):
        self.service_level = value

    @property
    def timestamp(self) -> datetime:
        return self.created_at

    @property
    def dimensions(self) -> Optional[str]:
        if self.length is not None and self.width is not None and self.height is not None:
            unit = self.dimension_unit or "cm"
            return f"{self.length:g} × {self.width:g} × {self.height:g} {unit}"
        return None

