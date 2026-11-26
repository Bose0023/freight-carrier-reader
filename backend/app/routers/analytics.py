from collections import defaultdict
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.database import get_db
from app.models import RateCardDocument, RateCardItem
from app.schemas import AnalyticsSummary, CarrierStat, RateCardDocumentSummary

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/dashboard", response_model=AnalyticsSummary)
def get_dashboard_metrics(response: Response, db: Session = Depends(get_db)):
    """Computes SaaS dashboard KPIs, carrier distribution, and pending reviews."""
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"
    docs = db.query(RateCardDocument).order_by(desc(RateCardDocument.created_at)).all()
    total_docs = len(docs)

    all_items = db.query(RateCardItem).all()
    total_rates = len(all_items)

    # Average confidence across extracted documents
    extracted_docs = [d for d in docs if d.status in ["extracted", "verified"] and d.overall_confidence > 0]
    avg_conf = (
        round(sum(d.overall_confidence for d in extracted_docs) / len(extracted_docs), 1)
        if extracted_docs else 0.0
    )

    verified_count = sum(1 for d in docs if d.status == "verified")
    pending_reviews = sum(1 for it in all_items if it.needs_review)

    # Carrier stats
    carrier_groups = defaultdict(list)
    for d in extracted_docs:
        c_name = d.carrier_name or "Other Carriers"
        carrier_groups[c_name].append(d.overall_confidence)

    carrier_stats = [
        CarrierStat(
            carrier=c,
            count=len(confs),
            avg_confidence=round(sum(confs) / len(confs), 1)
        )
        for c, confs in carrier_groups.items()
    ]
    carrier_stats.sort(key=lambda x: x.count, reverse=True)

    # Status distribution
    status_dist = defaultdict(int)
    for d in docs:
        status_dist[d.status] += 1

    # Recent 5 documents
    recent_activity = []
    for d in docs[:5]:
        total_items = len(d.items)
        low_conf = sum(1 for it in d.items if it.needs_review or (it.confidence_score is not None and it.confidence_score < 80.0))
        recent_activity.append(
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
                overall_confidence=d.overall_confidence or 0.0,
                total_items=total_items,
                low_confidence_items=low_conf,
                extractor_used=d.extractor_used or "heuristic",
                created_at=d.created_at,
                updated_at=d.updated_at
            )
        )

    return AnalyticsSummary(
        total_documents=total_docs,
        total_rates_extracted=total_rates,
        average_confidence=avg_conf,
        verified_documents=verified_count,
        pending_reviews=pending_reviews,
        carriers=carrier_stats[:6],
        status_distribution=dict(status_dist),
        recent_activity=recent_activity
    )
