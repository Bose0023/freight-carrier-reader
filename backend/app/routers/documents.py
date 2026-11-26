import hashlib
import json
import shutil
import uuid
from datetime import datetime
from pathlib import Path
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status, Response
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc, asc

from app.config import settings
from app.database import get_db
from app.models import RateCardDocument, RateCardItem, AppSetting
from app.schemas import (
    RateCardDocumentResponse,
    RateCardDocumentSummary,
    RateCardDocumentUpdate,
    RateCardItemCreate,
    RateCardItemUpdate,
    RateCardItemResponse
)

router = APIRouter(prefix="/documents", tags=["Documents"])

@router.post("/upload", response_model=RateCardDocumentSummary, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Uploads a carrier rate card in PDF, Excel, CSV, or Image format, with duplicate prevention."""
    file_ext = Path(file.filename).suffix.lower()
    if file_ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{file_ext}'. Allowed formats: {', '.join(settings.ALLOWED_EXTENSIONS)}"
        )

    # Generate unique stored filename
    doc_id = str(uuid.uuid4())
    safe_filename = f"{doc_id}_{file.filename}"
    saved_path = settings.UPLOAD_DIR / safe_filename

    # Enforce maximum upload file size
    max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
    total_bytes = 0

    # Save to disk while hashing content and verifying size
    hasher = hashlib.sha256()
    try:
        with open(saved_path, "wb") as buffer:
            while chunk := await file.read(8192):
                total_bytes += len(chunk)
                if total_bytes > max_bytes:
                    buffer.close()
                    if saved_path.exists():
                        saved_path.unlink()
                    raise HTTPException(
                        status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        detail=f"File size exceeds maximum allowed limit of {settings.MAX_FILE_SIZE_MB}MB."
                    )
                buffer.write(chunk)
                hasher.update(chunk)
    except HTTPException:
        if saved_path.exists():
            try:
                saved_path.unlink()
            except Exception:
                pass
        raise
    except Exception as e:
        if saved_path.exists():
            try:
                saved_path.unlink()
            except Exception:
                pass
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to save file: {e}"
        )

    file_size = saved_path.stat().st_size

    # Validate JSON syntax if JSON file format
    if file_ext == ".json":
        try:
            with open(saved_path, "r", encoding="utf-8") as f:
                json.load(f)
        except Exception as e:
            if saved_path.exists():
                saved_path.unlink()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid JSON file: Malformed JSON syntax ({e})"
            )

    file_type = "pdf" if file_ext == ".pdf" else (
        "excel" if file_ext in [".xlsx", ".xls"] else (
            "csv" if file_ext == ".csv" else (
                "json" if file_ext == ".json" else "image"
            )
        )
    )

    # Duplicate upload prevention: reuse existing document if exact filename and size match
    existing_doc = db.query(RateCardDocument).filter(
        RateCardDocument.original_filename == file.filename,
        RateCardDocument.file_size_bytes == file_size
    ).order_by(desc(RateCardDocument.created_at)).first()

    if existing_doc:
        if saved_path.exists():
            try:
                saved_path.unlink()
            except Exception:
                pass
        return RateCardDocumentSummary(
            id=existing_doc.id,
            filename=existing_doc.filename,
            original_filename=existing_doc.original_filename,
            file_type=existing_doc.file_type,
            file_size_bytes=existing_doc.file_size_bytes,
            status=existing_doc.status,
            carrier_name=existing_doc.carrier_name,
            service_type=existing_doc.service_type,
            currency=existing_doc.currency,
            effective_date=existing_doc.effective_date,
            expiry_date=existing_doc.expiry_date,
            overall_confidence=existing_doc.overall_confidence,
            total_items=len(existing_doc.items) if existing_doc.items else 0,
            low_confidence_items=sum(1 for it in existing_doc.items if it.needs_review) if existing_doc.items else 0,
            extractor_used=existing_doc.extractor_used,
            created_at=existing_doc.created_at,
            updated_at=existing_doc.updated_at
        )

    # Create document record (every upload produces an archived rate card document)
    doc = RateCardDocument(
        id=doc_id,
        filename=safe_filename,
        original_filename=file.filename,
        file_path=str(saved_path),
        file_type=file_type,
        file_size_bytes=file_size,
        status="uploaded"
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return RateCardDocumentSummary(
        id=doc.id,
        filename=doc.filename,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        file_size_bytes=doc.file_size_bytes,
        status=doc.status,
        carrier_name=doc.carrier_name,
        service_type=doc.service_type,
        currency=doc.currency,
        effective_date=doc.effective_date,
        expiry_date=doc.expiry_date,
        overall_confidence=doc.overall_confidence,
        total_items=0,
        low_confidence_items=0,
        extractor_used=doc.extractor_used,
        created_at=doc.created_at,
        updated_at=doc.updated_at
    )

@router.post("/upload-batch", response_model=List[RateCardDocumentSummary], status_code=status.HTTP_201_CREATED)
async def upload_batch_documents(
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db)
):
    """Uploads multiple carrier rate cards simultaneously in PDF, Excel, CSV, or Image format."""
    summaries = []
    for file in files:
        file_ext = Path(file.filename).suffix.lower()
        if file_ext not in settings.ALLOWED_EXTENSIONS:
            continue
        
        doc_id = str(uuid.uuid4())
        safe_filename = f"{doc_id}_{file.filename}"
        saved_path = settings.UPLOAD_DIR / safe_filename

        max_bytes = settings.MAX_FILE_SIZE_MB * 1024 * 1024
        total_bytes = 0

        try:
            with open(saved_path, "wb") as buffer:
                while chunk := await file.read(8192):
                    total_bytes += len(chunk)
                    if total_bytes > max_bytes:
                        break
                    buffer.write(chunk)
        except Exception:
            if saved_path.exists():
                try:
                    saved_path.unlink()
                except Exception:
                    pass
            continue

        file_size = saved_path.stat().st_size
        file_type = "pdf" if file_ext == ".pdf" else (
            "excel" if file_ext in [".xlsx", ".xls"] else (
                "csv" if file_ext == ".csv" else (
                    "json" if file_ext == ".json" else "image"
                )
            )
        )

        doc = RateCardDocument(
            id=doc_id,
            filename=safe_filename,
            original_filename=file.filename,
            file_path=str(saved_path),
            file_type=file_type,
            file_size_bytes=file_size,
            status="uploaded"
        )
        db.add(doc)
        db.commit()
        db.refresh(doc)

        summaries.append(
            RateCardDocumentSummary(
                id=doc.id,
                filename=doc.filename,
                original_filename=doc.original_filename,
                file_type=doc.file_type,
                file_size_bytes=doc.file_size_bytes,
                status=doc.status,
                carrier_name=doc.carrier_name,
                service_type=doc.service_type,
                currency=doc.currency,
                effective_date=doc.effective_date,
                expiry_date=doc.expiry_date,
                overall_confidence=doc.overall_confidence,
                total_items=0,
                low_confidence_items=0,
                extractor_used=doc.extractor_used,
                created_at=doc.created_at,
                updated_at=doc.updated_at
            )
        )
    return summaries

@router.post("/load-sample/{sample_name}", response_model=RateCardDocumentSummary)
def load_sample_document(
    sample_name: str,
    db: Session = Depends(get_db)
):
    """Loads a pre-generated realistic sample rate card for instant testing."""
    sample_map = {
        "fedex": ("sample_fedex_express.xlsx", "excel"),
        "dhl": ("sample_dhl_freight.csv", "csv"),
        "maersk": ("sample_maersk_ocean.pdf", "pdf"),
        "ups": ("sample_ups_ground.png", "image")
    }

    key = sample_name.lower()
    if key not in sample_map:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Sample '{sample_name}' not found. Available samples: {list(sample_map.keys())}"
        )

    file_name, file_type = sample_map[key]
    source_path = settings.SAMPLES_DIR / file_name
    if not source_path.exists():
        # Auto-regenerate samples if missing
        from app.services.sample_generator import generate_all_samples
        generate_all_samples(settings.SAMPLES_DIR)

    doc_id = str(uuid.uuid4())
    dest_path = settings.UPLOAD_DIR / f"{doc_id}_{file_name}"
    shutil.copy(source_path, dest_path)

    doc = RateCardDocument(
        id=doc_id,
        filename=dest_path.name,
        original_filename=file_name,
        file_path=str(dest_path),
        file_type=file_type,
        file_size_bytes=dest_path.stat().st_size,
        status="uploaded"
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return RateCardDocumentSummary(
        id=doc.id,
        filename=doc.filename,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        file_size_bytes=doc.file_size_bytes,
        status=doc.status,
        carrier_name=doc.carrier_name,
        service_type=doc.service_type,
        currency=doc.currency,
        effective_date=doc.effective_date,
        expiry_date=doc.expiry_date,
        overall_confidence=doc.overall_confidence,
        total_items=0,
        low_confidence_items=0,
        extractor_used=doc.extractor_used,
        created_at=doc.created_at,
        updated_at=doc.updated_at
    )

@router.get("", response_model=List[RateCardDocumentSummary])
def list_documents(
    response: Response,
    search: Optional[str] = Query(None, description="Search carrier, filename, or service"),
    status_filter: Optional[str] = Query(None, alias="status"),
    file_type: Optional[str] = None,
    carrier: Optional[str] = None,
    sort_by: Optional[str] = Query("newest", description="newest, oldest, confidence_high, confidence_low, tiers_high"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    """Lists uploaded rate card documents with search, filtering, and sorting."""
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    query = db.query(RateCardDocument)

    if search:
        search_pattern = f"%{search}%"
        query = query.filter(
            or_(
                RateCardDocument.carrier_name.ilike(search_pattern),
                RateCardDocument.original_filename.ilike(search_pattern),
                RateCardDocument.service_type.ilike(search_pattern)
            )
        )

    if status_filter:
        query = query.filter(RateCardDocument.status == status_filter)

    if file_type:
        query = query.filter(RateCardDocument.file_type == file_type)

    if carrier:
        query = query.filter(RateCardDocument.carrier_name.ilike(f"%{carrier}%"))

    if sort_by == "oldest":
        query = query.order_by(asc(RateCardDocument.created_at))
    elif sort_by == "confidence_high":
        query = query.order_by(desc(RateCardDocument.overall_confidence), desc(RateCardDocument.created_at))
    elif sort_by == "confidence_low":
        query = query.order_by(asc(RateCardDocument.overall_confidence), desc(RateCardDocument.created_at))
    else:
        query = query.order_by(desc(RateCardDocument.created_at))

    docs = query.offset(offset).limit(limit).all()

    summaries = []
    for d in docs:
        total_items = len(d.items)
        low_conf = sum(1 for it in d.items if it.needs_review or it.confidence_score < 80.0)
        summaries.append(
            RateCardDocumentSummary(
                id=d.id,
                filename=d.filename,
                original_filename=d.original_filename,
                file_type=d.file_type,
                file_size_bytes=d.file_size_bytes,
                status=d.status,
                carrier_name=d.carrier_name,
                service_type=d.service_type,
                currency=d.currency,
                effective_date=d.effective_date,
                expiry_date=d.expiry_date,
                overall_confidence=d.overall_confidence,
                total_items=total_items,
                low_confidence_items=low_conf,
                extractor_used=getattr(d, 'extractor_used', 'heuristic'),
                created_at=d.created_at,
                updated_at=d.updated_at
            )
        )

    if sort_by == "tiers_high":
        summaries.sort(key=lambda s: s.total_items, reverse=True)

    return summaries

@router.get("/{doc_id}", response_model=RateCardDocumentResponse)
def get_document(doc_id: str, db: Session = Depends(get_db)):
    """Fetches a document and its extracted rate items."""
    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate card document not found")
    return doc

@router.put("/{doc_id}", response_model=RateCardDocumentResponse)
def update_document(
    doc_id: str,
    update_data: RateCardDocumentUpdate,
    db: Session = Depends(get_db)
):
    """Updates document header metadata."""
    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate card document not found")

    update_dict = update_data.model_dump(exclude_unset=True)
    if "validity_start" in update_dict and update_dict["validity_start"] is not None:
        update_dict["effective_date"] = update_dict["validity_start"]
    elif "effective_date" in update_dict and update_dict["effective_date"] is not None:
        update_dict["validity_start"] = update_dict["effective_date"]

    if "validity_end" in update_dict and update_dict["validity_end"] is not None:
        update_dict["expiry_date"] = update_dict["validity_end"]
    elif "expiry_date" in update_dict and update_dict["expiry_date"] is not None:
        update_dict["validity_end"] = update_dict["expiry_date"]

    for field, value in update_dict.items():
        if hasattr(doc, field):
            setattr(doc, field, value)

    db.commit()
    db.refresh(doc)
    return doc

@router.post("/{doc_id}/verify", response_model=RateCardDocumentResponse)
def verify_document(doc_id: str, db: Session = Depends(get_db)):
    """Marks a rate card document as verified after user review."""
    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate card document not found")

    doc.status = "verified"
    for item in doc.items:
        item.needs_review = False

    db.commit()
    db.refresh(doc)
    return doc

@router.delete("/clear", status_code=status.HTTP_200_OK)
@router.delete("", status_code=status.HTTP_200_OK)
def clear_archive(db: Session = Depends(get_db)):
    """Deletes all archived rate card documents and their items, preserving sample files and settings."""
    docs = db.query(RateCardDocument).all()
    deleted_count = len(docs)
    for doc in docs:
        if doc.file_path:
            try:
                fp = Path(doc.file_path)
                # Safety: NEVER delete files from the samples directory or test fixtures
                is_sample = str(fp.resolve()).startswith(str(settings.SAMPLES_DIR.resolve()))
                is_fixture = any(fp.name.startswith(pfx) for pfx in ("161b0750", "835907f9", "2a9632db", "b7015b69", "10891676", "sample_"))
                if fp.exists() and not is_sample and not is_fixture:
                    fp.unlink()
            except Exception:
                pass

    db.query(RateCardItem).delete(synchronize_session=False)
    db.query(RateCardDocument).delete(synchronize_session=False)
    db.commit()

    return {"message": "Archive cleared successfully", "deleted_count": deleted_count}

@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(doc_id: str, db: Session = Depends(get_db)):
    """Deletes a rate card document and its associated file on disk."""
    if doc_id == "clear":
        clear_archive(db)
        return None

    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate card document not found")

    file_path = Path(doc.file_path)
    if file_path.exists() and not str(file_path.resolve()).startswith(str(settings.SAMPLES_DIR.resolve())):
        try:
            file_path.unlink()
        except Exception:
            pass

    db.delete(doc)
    db.commit()
    return None

# ============================
# Rate Card Item Operations
# ============================

@router.post("/{doc_id}/items", response_model=RateCardItemResponse, status_code=status.HTTP_201_CREATED)
def add_item(
    doc_id: str,
    item_in: RateCardItemCreate,
    db: Session = Depends(get_db)
):
    """Adds a new rate item to an existing rate card."""
    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate card document not found")

    item_dict = item_in.model_dump()
    if "service" in item_dict and item_dict["service"]:
        item_dict["rate_type"] = item_dict["service"]
    item_dict.pop("weight_slab", None)
    item_dict.pop("confidence", None)
    item_dict.pop("extraction_status", None)

    new_item = RateCardItem(
        id=str(uuid.uuid4()),
        document_id=doc_id,
        **item_dict
    )
    new_item.is_manually_edited = True
    new_item.confidence_score = 100.0  # manually created items have 100% confidence
    new_item.needs_review = False

    db.add(new_item)
    db.commit()
    db.refresh(new_item)
    return new_item

@router.put("/{doc_id}/items/{item_id}", response_model=RateCardItemResponse)
def update_item(
    doc_id: str,
    item_id: str,
    item_update: RateCardItemUpdate,
    db: Session = Depends(get_db)
):
    """Updates an extracted rate item inline during manual review."""
    item = db.query(RateCardItem).filter(
        RateCardItem.id == item_id,
        RateCardItem.document_id == doc_id
    ).first()

    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate card item not found")

    update_data = item_update.model_dump(exclude_unset=True)
    if "service" in update_data and update_data["service"] is not None:
        update_data["rate_type"] = update_data["service"]
    elif "rate_type" in update_data and update_data["rate_type"] is not None:
        update_data["service"] = update_data["rate_type"]

    if "confidence" in update_data and update_data["confidence"] is not None:
        update_data["confidence_score"] = update_data["confidence"]

    update_data.pop("weight_slab", None)
    update_data.pop("extraction_status", None)

    if "min_weight" in update_data and update_data["min_weight"] is not None:
        update_data["weight_min"] = update_data["min_weight"]
    elif "weight_min" in update_data and update_data["weight_min"] is not None:
        update_data["min_weight"] = update_data["weight_min"]

    if "max_weight" in update_data:
        update_data["weight_max"] = update_data["max_weight"]
    elif "weight_max" in update_data:
        update_data["max_weight"] = update_data["weight_max"]

    for field, value in update_data.items():
        if field == "base_rate" and value is None:
            continue
        if hasattr(item, field):
            setattr(item, field, value)

    item.is_manually_edited = True
    item.needs_review = False  # marked reviewed once edited
    item.confidence_score = 100.0

    db.commit()
    db.refresh(item)
    return item

@router.delete("/{doc_id}/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(
    doc_id: str,
    item_id: str,
    db: Session = Depends(get_db)
):
    """Deletes an extracted rate item."""
    item = db.query(RateCardItem).filter(
        RateCardItem.id == item_id,
        RateCardItem.document_id == doc_id
    ).first()

    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rate card item not found")

    db.delete(item)
    db.commit()
    return None
