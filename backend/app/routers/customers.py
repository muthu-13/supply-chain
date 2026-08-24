"""
Customers router: admin-only customer management.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
import uuid

from app.database import get_db
from app.models.models import User, Shipment, UserRole
from app.schemas.schemas import UserOut
from app.core.dependencies import get_current_admin

router = APIRouter(prefix="/api/customers", tags=["Customers"])


@router.get("/", response_model=List[UserOut])
async def list_customers(
    skip: int = 0,
    limit: int = 100,
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all customer accounts (admin only)."""
    query = select(User).where(User.role == UserRole.customer).order_by(desc(User.created_at))

    if search:
        query = query.where(
            (User.full_name.ilike(f"%{search}%")) |
            (User.email.ilike(f"%{search}%")) |
            (User.company.ilike(f"%{search}%"))
        )

    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    return [UserOut.model_validate(u) for u in result.scalars().all()]


@router.get("/{customer_id}", response_model=UserOut)
async def get_customer(
    customer_id: uuid.UUID,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Get a single customer's profile (admin only)."""
    result = await db.execute(select(User).where(User.id == customer_id, User.role == UserRole.customer))
    customer = result.scalar_one_or_none()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    return UserOut.model_validate(customer)


@router.patch("/{customer_id}/deactivate", response_model=UserOut)
async def deactivate_customer(
    customer_id: uuid.UUID,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Deactivate a customer account (admin only)."""
    result = await db.execute(select(User).where(User.id == customer_id))
    customer = result.scalar_one_or_none()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    customer.is_active = False
    await db.flush()
    return UserOut.model_validate(customer)


@router.patch("/{customer_id}/activate", response_model=UserOut)
async def activate_customer(
    customer_id: uuid.UUID,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Activate a customer account (admin only)."""
    result = await db.execute(select(User).where(User.id == customer_id))
    customer = result.scalar_one_or_none()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer not found")
    customer.is_active = True
    await db.flush()
    return UserOut.model_validate(customer)
