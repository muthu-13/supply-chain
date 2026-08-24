"""
Reports router: analytics, KPI stats, and chart data for the dashboard.
"""
from datetime import datetime, timezone, timedelta
from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, case

from app.database import get_db
from app.models.models import User, Shipment, Alert, UserRole, ShipmentStatus, RiskLevel
from app.schemas.schemas import DashboardStats, ChartDataPoint, MonthlyTrend, CustomerDashboardStats
from app.core.dependencies import get_current_admin, get_current_user
from app.services.tracking import update_all_active_shipments

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("/dashboard-stats", response_model=DashboardStats)
async def dashboard_stats(
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return key performance indicators for the admin dashboard."""
    await update_all_active_shipments(db)
    # Total shipments
    total = await db.execute(select(func.count(Shipment.id)))
    total_shipments = total.scalar() or 0

    # Active (in_transit + processing + pending)
    active = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.status.in_([ShipmentStatus.in_transit, ShipmentStatus.processing, ShipmentStatus.pending])
        )
    )
    active_shipments = active.scalar() or 0

    # Delayed
    delayed = await db.execute(
        select(func.count(Shipment.id)).where(Shipment.status == ShipmentStatus.delayed)
    )
    delayed_shipments = delayed.scalar() or 0

    # Delivered
    delivered = await db.execute(
        select(func.count(Shipment.id)).where(Shipment.status == ShipmentStatus.delivered)
    )
    delivered_shipments = delivered.scalar() or 0

    # Total customers
    customers = await db.execute(
        select(func.count(User.id)).where(User.role == UserRole.customer)
    )
    total_customers = customers.scalar() or 0

    # High risk
    high_risk = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.risk_level == RiskLevel.high
        )
    )
    high_risk_shipments = high_risk.scalar() or 0

    # Avg delay days (only delayed/delivered shipments with actual_days)
    avg_delay_result = await db.execute(
        select(func.avg(Shipment.predicted_delay_days)).where(Shipment.predicted_delay_days > 0)
    )
    avg_delay_days = round(avg_delay_result.scalar() or 0.0, 1)

    # On-time rate
    on_time_rate = 0.0
    if total_shipments > 0:
        on_time_count = total_shipments - delayed_shipments
        on_time_rate = round((on_time_count / total_shipments) * 100, 1)

    return DashboardStats(
        total_shipments=total_shipments,
        active_shipments=active_shipments,
        delayed_shipments=delayed_shipments,
        delivered_shipments=delivered_shipments,
        total_customers=total_customers,
        high_risk_shipments=high_risk_shipments,
        avg_delay_days=avg_delay_days,
        on_time_rate=on_time_rate,
    )


@router.get("/status-breakdown", response_model=List[ChartDataPoint])
async def status_breakdown(
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Shipment count by status — for pie/donut chart."""
    await update_all_active_shipments(db)
    result = await db.execute(
        select(Shipment.status, func.count(Shipment.id))
        .group_by(Shipment.status)
    )
    return [ChartDataPoint(label=row[0].value, value=row[1]) for row in result.all()]


@router.get("/risk-breakdown", response_model=List[ChartDataPoint])
async def risk_breakdown(
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Shipment count by risk level — for pie chart."""
    await update_all_active_shipments(db)
    result = await db.execute(
        select(Shipment.risk_level, func.count(Shipment.id))
        .group_by(Shipment.risk_level)
    )
    
    # Map Critical to High to only output 3 categories
    data_map = {"Low": 0, "Medium": 0, "High": 0}
    for row in result.all():
        label = row[0].value
        val = row[1]
        if label == "Critical":
            data_map["High"] += val
        elif label in data_map:
            data_map[label] += val
            
    return [ChartDataPoint(label=k, value=v) for k, v in data_map.items()]


@router.get("/transport-mode-breakdown", response_model=List[ChartDataPoint])
async def transport_mode_breakdown(
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Shipment count by transport mode — for bar chart."""
    await update_all_active_shipments(db)
    result = await db.execute(
        select(Shipment.transport_mode, func.count(Shipment.id))
        .group_by(Shipment.transport_mode)
    )
    return [ChartDataPoint(label=row[0], value=row[1]) for row in result.all()]


@router.get("/monthly-trends", response_model=List[MonthlyTrend])
async def monthly_trends(
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Monthly shipment/delay/delivery trends for the past 6 months."""
    await update_all_active_shipments(db)
    trends = []
    now = datetime.now(timezone.utc)

    for i in range(5, -1, -1):
        month_start = (now.replace(day=1) - timedelta(days=i * 30)).replace(
            day=1, hour=0, minute=0, second=0, microsecond=0
        )
        month_end = (month_start.replace(month=month_start.month % 12 + 1)
                     if month_start.month < 12
                     else month_start.replace(year=month_start.year + 1, month=1))

        total_res = await db.execute(
            select(func.count(Shipment.id)).where(
                Shipment.created_at >= month_start,
                Shipment.created_at < month_end
            )
        )
        delayed_res = await db.execute(
            select(func.count(Shipment.id)).where(
                Shipment.created_at >= month_start,
                Shipment.created_at < month_end,
                Shipment.status == ShipmentStatus.delayed,
            )
        )
        delivered_res = await db.execute(
            select(func.count(Shipment.id)).where(
                Shipment.created_at >= month_start,
                Shipment.created_at < month_end,
                Shipment.status == ShipmentStatus.delivered,
            )
        )

        trends.append(MonthlyTrend(
            month=month_start.strftime("%b %Y"),
            shipments=total_res.scalar() or 0,
            delayed=delayed_res.scalar() or 0,
            delivered=delivered_res.scalar() or 0,
        ))

    return trends


@router.get("/top-routes", response_model=List[ChartDataPoint])
async def top_routes(
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Top 5 most active shipping routes."""
    await update_all_active_shipments(db)
    result = await db.execute(
        select(
            func.concat(Shipment.origin_country, " → ", Shipment.destination_country),
            func.count(Shipment.id)
        )
        .group_by(Shipment.origin_country, Shipment.destination_country)
        .order_by(func.count(Shipment.id).desc())
        .limit(5)
    )
    return [ChartDataPoint(label=row[0], value=row[1]) for row in result.all()]


@router.get("/customer-stats", response_model=CustomerDashboardStats)
async def customer_dashboard_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return personal dashboard stats for the logged-in customer."""
    await update_all_active_shipments(db)
    uid = current_user.id

    total = await db.execute(
        select(func.count(Shipment.id)).where(Shipment.customer_id == uid)
    )
    my_shipments = total.scalar() or 0

    active = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.customer_id == uid,
            Shipment.status.in_([ShipmentStatus.in_transit, ShipmentStatus.processing, ShipmentStatus.pending])
        )
    )
    delayed = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.customer_id == uid,
            Shipment.status == ShipmentStatus.delayed
        )
    )
    delivered = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.customer_id == uid,
            Shipment.status == ShipmentStatus.delivered
        )
    )
    high_risk = await db.execute(
        select(func.count(Shipment.id)).where(
            Shipment.customer_id == uid,
            Shipment.risk_level == RiskLevel.high
        )
    )
    avg_risk_res = await db.execute(
        select(func.avg(Shipment.risk_score)).where(Shipment.customer_id == uid)
    )
    unread_res = await db.execute(
        select(func.count(Alert.id)).where(
            Alert.user_id == uid,
            Alert.is_read == False
        )
    )

    return CustomerDashboardStats(
        my_shipments=my_shipments,
        active_shipments=active.scalar() or 0,
        delayed_shipments=delayed.scalar() or 0,
        delivered_shipments=delivered.scalar() or 0,
        avg_risk_score=round(avg_risk_res.scalar() or 0.0, 1),
        high_risk_count=high_risk.scalar() or 0,
        unread_alerts=unread_res.scalar() or 0,
    )
