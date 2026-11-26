import time
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import RateCardDocument, RateCardItem
from app.schemas import ExtractionTriggerRequest, ExtractionResultResponse
from app.services.parsers.pdf_parser import PDFParser
from app.services.parsers.excel_parser import ExcelParser
from app.services.parsers.image_ocr import ImageOCRParser
from app.services.parsers.json_parser import JSONParser
from app.services.extractors.factory import ExtractorFactory

router = APIRouter(prefix="/extraction", tags=["Extraction"])

@router.post("/{doc_id}", response_model=ExtractionResultResponse)
def trigger_extraction(
    doc_id: str,
    request: ExtractionTriggerRequest = ExtractionTriggerRequest(),
    db: Session = Depends(get_db)
):
    """
    Triggers rate card extraction for an uploaded document using Document Parsing + AI/Heuristics.
    Extracts carrier metadata, surcharges, rate tiers, and per-field confidence scores.
    """
    start_time = time.time()

    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    file_path = Path(doc.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document file missing on disk")

    doc.status = "processing"
    db.commit()

    # Step 1: Parse Document Content & Tables
    raw_text = ""
    tables = []
    parsed_json_output = None
    try:
        if doc.file_type == "pdf":
            parsed = PDFParser.parse(file_path)
            raw_text = parsed.get("raw_text", "")
            tables = parsed.get("tables", [])
        elif doc.file_type in ["excel", "csv"]:
            parsed = ExcelParser.parse(file_path)
            raw_text = parsed.get("raw_text", "")
            tables = parsed.get("tables", [])
        elif doc.file_type == "image":
            parsed = ImageOCRParser.parse(file_path)
            raw_text = parsed.get("raw_text", "")
            tables = parsed.get("tables", [])
        elif doc.file_type == "json":
            parsed = JSONParser.parse(file_path)
            raw_text = parsed.get("raw_text", "")
            tables = parsed.get("tables", [])
            parsed_json_output = parsed.get("extracted_output")
        else:
            raise ValueError(f"Unsupported file type: {doc.file_type}")
    except Exception as parse_err:
        db.rollback()
        doc.status = "failed"
        doc.error_message = f"Parsing error: {parse_err}"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Failed to parse document: {parse_err}"
        )

    # Step 2: Run Modular Extraction Engine
    try:
        if doc.file_type == "json" and parsed_json_output and request.provider not in ["gemini", "openai"]:
            extracted = parsed_json_output
        else:
            extractor = ExtractorFactory.get_extractor(db, request.provider)
            extracted = extractor.extract(raw_text, tables, doc.file_type)
    except Exception as extract_err:
        db.rollback()
        doc.status = "failed"
        doc.error_message = f"Extraction error: {extract_err}"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Extraction failed: {extract_err}"
        )

    # Step 3, 4 & 5: Clear old items and persist extracted data
    try:
        # Clear old items if re-extracting
        db.query(RateCardItem).filter(RateCardItem.document_id == doc_id).delete()

        # Persist Extracted Document Metadata
        doc.carrier_name = extracted.carrier_name
        doc.service_type = extracted.service_type
        doc.currency = extracted.currency or "USD"
        doc.effective_date = extracted.effective_date
        doc.expiry_date = extracted.expiry_date
        doc.fuel_surcharge_percent = extracted.fuel_surcharge_percent
        doc.handling_fee = extracted.handling_fee
        doc.minimum_charge = extracted.minimum_charge
        doc.dimensional_factor = extracted.dimensional_factor
        doc.overall_confidence = extracted.overall_confidence
        doc.field_confidences = extracted.field_confidences
        doc.raw_text = raw_text[:10000]  # Store first 10k chars for inspection
        doc.extractor_used = extracted.extractor_used
        doc.notes = extracted.notes
        doc.status = getattr(extracted, "status", None) or ("extracted" if len(extracted.items) > 0 else "No Rate Tiers Detected")
        doc.error_message = None

        # Persist Extracted Items
        low_confidence_count = 0
        for idx, item in enumerate(extracted.items):
            if item.needs_review:
                low_confidence_count += 1

            db_item = RateCardItem(
                document_id=doc.id,
                order_index=idx,
                origin=item.origin,
                destination=item.destination,
                weight_min=item.weight_min,
                weight_max=item.weight_max,
                weight_unit=item.weight_unit,
                base_rate=item.base_rate,
                rate_type=item.service or item.rate_type or "flat",
                currency=item.currency or doc.currency,
                transit_time=item.transit_time,
                fuel_surcharge=item.fuel_surcharge,
                gst=item.gst,
                handling_fee=item.handling_fee,
                minimum_charge=item.minimum_charge,
                additional_fees=item.additional_fees,
                confidence_score=item.confidence_score or item.confidence,
                field_confidence=item.field_confidence,
                needs_review=item.needs_review,
                is_manually_edited=False
            )
            db.add(db_item)

        db.commit()
        db.refresh(doc)
    except Exception as save_err:
        db.rollback()
        doc.status = "failed"
        doc.error_message = f"Database save error: {save_err}"
        try:
            db.commit()
        except Exception:
            pass
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to persist extraction results: {save_err}"
        )

    print(f"Persisted tiers: {len(doc.items)}")
    print(f"API returned tiers: {len(doc.items)}")

    duration = round(time.time() - start_time, 2)

    return ExtractionResultResponse(
        document_id=doc.id,
        status=doc.status,
        carrier_name=doc.carrier_name,
        service_type=doc.service_type,
        currency=doc.currency,
        effective_date=doc.effective_date,
        expiry_date=doc.expiry_date,
        fuel_surcharge_percent=doc.fuel_surcharge_percent,
        handling_fee=doc.handling_fee,
        minimum_charge=doc.minimum_charge,
        dimensional_factor=doc.dimensional_factor,
        overall_confidence=doc.overall_confidence,
        items_count=len(extracted.items),
        low_confidence_count=low_confidence_count,
        extractor_used=doc.extractor_used,
        processing_time_seconds=duration,
        message=f"Extracted {len(extracted.items)} rate tiers in {duration}s."
    )
