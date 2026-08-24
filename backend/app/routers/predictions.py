"""
AI Predictions router: run predictions on-demand and retrieve prediction history.
"""
from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc
from sqlalchemy.orm import selectinload
import uuid

from app.database import get_db
from app.models.models import User, Shipment, Prediction, Alert, AlertSeverity, UserRole
from app.schemas.schemas import PredictionOut, PredictionRequest
from app.core.dependencies import get_current_user, get_current_admin
from app.services.risk import calculate_risk, compare_risk
from sqlalchemy import text

router = APIRouter(prefix="/api/predictions", tags=["AI Predictions"])

@router.get("/test-risk")
async def test_risk_endpoint(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Shipment).limit(1))
    shipment = result.scalar_one_or_none()
    risk_result = await calculate_risk(shipment, db)
    return risk_result

@router.post("/run", response_model=PredictionOut)
async def run_prediction(
    request: PredictionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Run AI prediction for a shipment.
    Stores result in the predictions table and updates the shipment's risk fields.
    Also auto-creates an alert if risk is High/Critical.
    """
    # Fetch shipment
    result = await db.execute(select(Shipment).where(Shipment.id == request.shipment_id))
    shipment = result.scalar_one_or_none()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    # Permission: customers can only predict their own shipments
    if current_user.role == UserRole.customer and shipment.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    # Run risk calculation
    risk_result = await calculate_risk(shipment, db)

    # Update shipment risk fields
    shipment.risk_score = risk_result["risk_score"]
    shipment.risk_level = risk_result["risk_level"]
    shipment.delay_probability = risk_result["delay_probability"]
    shipment.predicted_delay_days = risk_result["predicted_delay_days"]
    shipment.weather_risk_score = risk_result["weather_score"]

    # Store prediction log — include suggestions + model_available in feature_inputs JSON
    suggestions = risk_result.get("suggestions", [])
    feature_data = risk_result["features"]
    feature_data["suggestions"] = suggestions
    feature_data["model_available"] = risk_result.get("model_available", False)

    prediction = Prediction(
        shipment_id=shipment.id,
        delay_probability=risk_result["delay_probability"],
        predicted_delay_days=risk_result["predicted_delay_days"],
        risk_score=risk_result["risk_score"],
        risk_level=risk_result["risk_level"].value,
        weather_score=risk_result["weather_score"],
        feature_inputs=feature_data,
        model_version="rf-v2-synthetic",
    )
    db.add(prediction)

    # Auto-create alert for high risk
    risk_level_str = risk_result["risk_level"].value
    if risk_level_str == "High":
        severity = AlertSeverity.critical
        alert = Alert(
            user_id=shipment.customer_id,
            shipment_id=shipment.id,
            title=f"⚠️ {risk_level_str} Risk Detected",
            message=(
                f"Shipment {shipment.tracking_number} has been flagged as {risk_level_str} risk. "
                f"Delay probability: {risk_result['delay_probability'] * 100:.1f}%. "
                f"Estimated delay: {risk_result['predicted_delay_days']:.1f} days."
            ),
            severity=severity,
            alert_type="risk",
        )
        db.add(alert)

    await db.flush()
    await db.commit()
    out = PredictionOut.model_validate(prediction)
    out.suggestions = suggestions
    return out


@router.post("/compare")
async def compare_predictions(
    request: PredictionRequest,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Run AI prediction for a shipment using both Random Forest and XGBoost models.
    Does NOT store the result in the database.
    """
    # Fetch shipment
    result = await db.execute(select(Shipment).where(Shipment.id == request.shipment_id))
    shipment = result.scalar_one_or_none()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    # Run risk comparison calculation
    comparison_result = await compare_risk(shipment, db)
    
    if "error" in comparison_result:
        raise HTTPException(status_code=500, detail=comparison_result["error"])

    return comparison_result


@router.get("/shipment/{shipment_id}", response_model=List[PredictionOut])
async def get_shipment_predictions(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get prediction history for a specific shipment."""
    result = await db.execute(
        select(Prediction)
        .where(Prediction.shipment_id == shipment_id)
        .order_by(desc(Prediction.created_at))
    )
    predictions = result.scalars().all()
    for p in predictions:
        if p.risk_level == "Critical":
            p.risk_level = "High"
    return [PredictionOut.model_validate(p) for p in predictions]


@router.get("/latest", response_model=List[PredictionOut])
async def get_latest_predictions(
    limit: int = 10,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Get the most recent AI predictions across all shipments (admin only)."""
    result = await db.execute(
        select(Prediction).order_by(desc(Prediction.created_at)).limit(limit)
    )
    predictions = result.scalars().all()
    for p in predictions:
        if p.risk_level == "Critical":
            p.risk_level = "High"
    return [PredictionOut.model_validate(p) for p in predictions]
