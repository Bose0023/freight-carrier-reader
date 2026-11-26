from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    RateCalculationRequest,
    RateCalculationResponse,
    CalculatorMetaResponse,
    CalculationHistoryDetail,
)
from app.services.calculator_service import FreightCalculatorService

router = APIRouter(prefix="/calculator", tags=["Calculator"])

@router.get("/meta", response_model=CalculatorMetaResponse)
def get_calculator_metadata(db: Session = Depends(get_db)):
    """
    Returns real available carriers, distinct service levels, origins, and destinations
    directly extracted from stored rate cards.
    """
    return FreightCalculatorService.get_calculator_metadata(db)

@router.post("/calculate", response_model=RateCalculationResponse)
def calculate_rate(
    request: RateCalculationRequest,
    db: Session = Depends(get_db)
):
    """
    Calculates freight rate based on shipment inputs and stored rate cards.
    Matches carrier, origin, destination, service level, and weight tier.
    Applies actual fuel surcharges, GST, and handling fees if present in stored rate cards.
    Persists successful calculations to calculation history.
    """
    result = FreightCalculatorService.calculate_rate(request, db)
    return result

@router.get("/history", response_model=List[CalculationHistoryDetail])
def get_calculation_history(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db)
):
    """
    Returns recent successful rate calculations in descending order of creation.
    """
    return FreightCalculatorService.get_calculation_history(db, limit=limit, offset=offset)

@router.get("/history/{calculation_id}", response_model=CalculationHistoryDetail)
def get_calculation_detail(
    calculation_id: str,
    db: Session = Depends(get_db)
):
    """
    Returns complete stored calculation details for a specific calculation/quote ID.
    """
    item = FreightCalculatorService.get_calculation_by_id(db, calculation_id)
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Calculation record '{calculation_id}' not found."
        )
    return item

@router.delete("/history", status_code=status.HTTP_200_OK)
def clear_calculation_history(db: Session = Depends(get_db)):
    """
    Permanently clears all saved calculation history records.
    Preserves all rate cards, uploaded documents, settings, and database schema.
    """
    deleted_count = FreightCalculatorService.clear_calculation_history(db)
    return {
        "success": True,
        "message": "Calculation history cleared successfully",
        "deleted_count": deleted_count
    }

