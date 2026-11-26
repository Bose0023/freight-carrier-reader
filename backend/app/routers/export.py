from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response, JSONResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import RateCardDocument
from app.services.export_service import ExportService

router = APIRouter(prefix="/documents", tags=["Export"])

@router.get("/{doc_id}/export/excel")
def export_excel(doc_id: str, db: Session = Depends(get_db)):
    """Exports rate card to a professionally formatted Excel spreadsheet (.xlsx)."""
    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    excel_bytes = ExportService.to_excel(doc, doc.items)
    carrier_slug = (doc.carrier_name or "carrier").lower().replace(" ", "_")
    filename = f"rate_card_{carrier_slug}_{doc_id[:8]}.xlsx"

    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"',
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    }
    return Response(content=excel_bytes, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", headers=headers)

@router.get("/{doc_id}/export/csv")
def export_csv(doc_id: str, db: Session = Depends(get_db)):
    """Exports rate card to standard CSV."""
    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    csv_text = ExportService.to_csv(doc, doc.items)
    carrier_slug = (doc.carrier_name or "carrier").lower().replace(" ", "_")
    filename = f"rate_card_{carrier_slug}_{doc_id[:8]}.csv"

    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"',
        "Content-Type": "text/csv; charset=utf-8"
    }
    return Response(content=csv_text, media_type="text/csv", headers=headers)

@router.get("/{doc_id}/export/json")
def export_json(doc_id: str, db: Session = Depends(get_db)):
    """Exports rate card to structured JSON format."""
    doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    json_data = ExportService.to_json(doc, doc.items)
    carrier_slug = (doc.carrier_name or "carrier").lower().replace(" ", "_")
    filename = f"rate_card_{carrier_slug}_{doc_id[:8]}.json"

    headers = {
        "Content-Disposition": f'attachment; filename="{filename}"'
    }
    return JSONResponse(content=json_data, headers=headers)
