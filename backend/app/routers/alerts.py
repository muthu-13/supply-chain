"""
Alerts router: smart alert management for admins and customers.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, update
import uuid

from app.database import get_db
from app.models.models import User, Alert, UserRole
from app.schemas.schemas import AlertOut, AlertCreate
from app.core.dependencies import get_current_user, get_current_admin

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.get("/", response_model=List[AlertOut])
async def list_alerts(
    skip: int = 0,
    limit: int = 50,
    unread_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    List alerts.
    - Admins see all alerts (user_id is None) + their own.
    - Customers see only their own alerts.
    """
    if current_user.role == UserRole.admin:
        query = select(Alert).order_by(desc(Alert.created_at))
    else:
        query = select(Alert).where(Alert.user_id == current_user.id).order_by(desc(Alert.created_at))

    if unread_only:
        query = query.where(Alert.is_read == False)

    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    return [AlertOut.model_validate(a) for a in result.scalars().all()]


@router.post("/", response_model=AlertOut, status_code=201)
async def create_alert(
    data: AlertCreate,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new alert (admin only)."""
    alert = Alert(**data.model_dump())
    db.add(alert)
    await db.flush()
    return AlertOut.model_validate(alert)


@router.patch("/{alert_id}/read", response_model=AlertOut)
async def mark_alert_read(
    alert_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark an alert as read."""
    result = await db.execute(select(Alert).where(Alert.id == alert_id))
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.is_read = True
    await db.flush()
    return AlertOut.model_validate(alert)


@router.patch("/read-all", status_code=200)
async def mark_all_read(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Mark all of a user's alerts as read."""
    if current_user.role == UserRole.customer:
        await db.execute(
            update(Alert).where(Alert.user_id == current_user.id).values(is_read=True)
        )
    else:
        await db.execute(update(Alert).values(is_read=True))
    return {"message": "All alerts marked as read"}


@router.delete("/{alert_id}", status_code=204)
async def delete_alert(
    alert_id: uuid.UUID,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete an alert (admin only)."""
    result = await db.execute(select(Alert).where(Alert.id == alert_id))
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    await db.delete(alert)


@router.get("/count/unread")
async def unread_count(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return count of unread alerts for the current user."""
    if current_user.role == UserRole.admin:
        result = await db.execute(select(Alert).where(Alert.is_read == False))
    else:
        result = await db.execute(
            select(Alert).where(Alert.user_id == current_user.id, Alert.is_read == False)
        )
    count = len(result.scalars().all())
    return {"unread_count": count}
