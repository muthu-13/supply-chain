"""
Shipments router: full CRUD + tracking events + status management.
"""
import uuid
import random
from datetime import datetime, timezone, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models.models import User, Shipment, ShipmentEvent, UserRole, ShipmentStatus
from app.schemas.schemas import (
    ShipmentCreate, ShipmentUpdate, ShipmentOut,
    ShipmentEventCreate, ShipmentEventOut,
    WaypointItem, SetWaypointsRequest, RouteSelectRequest,
    GPSLocationUpdate,
)
from app.core.dependencies import get_current_user, get_current_admin
from app.services.tracking import update_all_active_shipments, update_shipment_tracking_state

router = APIRouter(prefix="/api/shipments", tags=["Shipments"])


def generate_tracking_number() -> str:
    """Generate a unique tracking number like SC-2024-XXXXXXXX."""
    year = datetime.now().year
    suffix = "".join(random.choices("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", k=8))
    return f"SC-{year}-{suffix}"


@router.post("/", response_model=ShipmentOut, status_code=status.HTTP_201_CREATED)
async def create_shipment(
    data: ShipmentCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Create a new shipment order.
    Customers create their own; admins can create for any customer.
    """
    shipment = Shipment(
        tracking_number=generate_tracking_number(),
        customer_id=current_user.id,
        **data.model_dump(),
    )
    db.add(shipment)
    update_shipment_tracking_state(shipment)
    await db.flush()

    # Create initial tracking event
    event = ShipmentEvent(
        shipment_id=shipment.id,
        event_type="order_placed",
        location=f"{data.origin_city}, {data.origin_country}",
        description="Shipment order placed and confirmed",
    )
    db.add(event)

    # Trigger AI prediction on creation (import lazily to avoid circular deps)
    from app.services.risk import calculate_risk
    from app.services.maps import get_route_info
    import asyncio

    risk_result = await calculate_risk(shipment, db)
    
    async def precompute_route():
        if data.origin_lat and data.destination_lat:
            await get_route_info(data.origin_lat, data.origin_lng, data.destination_lat, data.destination_lng)

    asyncio.create_task(precompute_route())

    shipment.risk_score = risk_result["risk_score"]
    shipment.risk_level = risk_result["risk_level"]
    shipment.delay_probability = risk_result["delay_probability"]
    shipment.predicted_delay_days = risk_result["predicted_delay_days"]
    shipment.weather_risk_score = risk_result.get("weather_score", 0.0)

    await db.flush()

    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment.id)
    )
    return ShipmentOut.model_validate(result.scalar_one())


@router.get("/", response_model=List[ShipmentOut])
async def list_shipments(
    skip: int = 0,
    limit: int = 50,
    status_filter: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    List shipments.
    - Admins see all shipments.
    - Customers see only their own.
    """
    await update_all_active_shipments(db)
    query = select(Shipment).options(selectinload(Shipment.customer)).order_by(desc(Shipment.created_at))

    if current_user.role == UserRole.customer:
        query = query.where(Shipment.customer_id == current_user.id)

    if status_filter:
        query = query.where(Shipment.status == status_filter)

    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    return [ShipmentOut.model_validate(s) for s in result.scalars().all()]


@router.get("/{shipment_id}", response_model=ShipmentOut)
async def get_shipment(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get a single shipment by ID."""
    await update_all_active_shipments(db)
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    shipment = result.scalar_one_or_none()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    # Customers can only view their own shipments
    if current_user.role == UserRole.customer and shipment.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    return ShipmentOut.model_validate(shipment)


@router.get("/track/{tracking_number}", response_model=ShipmentOut)
async def track_shipment(
    tracking_number: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Track a shipment by its tracking number."""
    await update_all_active_shipments(db)
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.tracking_number == tracking_number)
    )
    shipment = result.scalar_one_or_none()

    if not shipment:
        raise HTTPException(status_code=404, detail="Tracking number not found")

    if current_user.role == UserRole.customer and shipment.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    return ShipmentOut.model_validate(shipment)


@router.put("/{shipment_id}", response_model=ShipmentOut)
async def update_shipment(
    shipment_id: uuid.UUID,
    data: ShipmentUpdate,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update shipment details (admin only)."""
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    shipment = result.scalar_one_or_none()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(shipment, key, value)

    # Log status change event
    if "status" in update_data:
        event = ShipmentEvent(
            shipment_id=shipment.id,
            event_type="status_update",
            description=f"Status changed to {update_data['status']}",
        )
        db.add(event)

    # Recalculate risk after update
    from app.services.risk import calculate_risk
    risk_result = await calculate_risk(shipment, db)
    shipment.risk_score = risk_result["risk_score"]
    shipment.risk_level = risk_result["risk_level"]
    shipment.delay_probability = risk_result["delay_probability"]
    shipment.predicted_delay_days = risk_result["predicted_delay_days"]

    update_shipment_tracking_state(shipment)
    await db.flush()
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    return ShipmentOut.model_validate(result.scalar_one())


@router.delete("/{shipment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_shipment(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete a shipment (admin only)."""
    result = await db.execute(select(Shipment).where(Shipment.id == shipment_id))
    shipment = result.scalar_one_or_none()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    await db.delete(shipment)


# ─── Tracking Events ───────────────────────────────────────────────────────

@router.get("/{shipment_id}/events", response_model=List[ShipmentEventOut])
async def get_shipment_events(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get tracking event timeline for a shipment."""
    result = await db.execute(
        select(ShipmentEvent)
        .where(ShipmentEvent.shipment_id == shipment_id)
        .order_by(ShipmentEvent.timestamp)
    )
    return [ShipmentEventOut.model_validate(e) for e in result.scalars().all()]


@router.post("/{shipment_id}/events", response_model=ShipmentEventOut, status_code=201)
async def add_shipment_event(
    shipment_id: uuid.UUID,
    data: ShipmentEventCreate,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Add a tracking event to a shipment (admin only)."""
    event = ShipmentEvent(shipment_id=shipment_id, **data.model_dump())
    db.add(event)
    await db.flush()
    return ShipmentEventOut.model_validate(event)


# ─── Waypoint Tracking ────────────────────────────────────────────────

@router.post("/{shipment_id}/set-waypoints", response_model=ShipmentOut)
async def set_waypoints(
    shipment_id: uuid.UUID,
    data: SetWaypointsRequest,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Set or reset the simulated waypoint list for a shipment (admin only).
    The first waypoint becomes 'current', the rest 'upcoming'.
    If the list has only one item, it is marked 'current'.

    Example body:
        {"waypoints": [{"city": "Chennai"}, {"city": "Vellore"}, {"city": "Mumbai"}]}
    """
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    shipment = result.scalar_one_or_none()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    cities = [w.city.strip() for w in data.waypoints if w.city.strip()]
    if not cities:
        raise HTTPException(status_code=400, detail="At least one waypoint city is required")

    # Build waypoint list: first = 'current', rest = 'upcoming'
    waypoints = [
        {"city": city, "status": "current" if i == 0 else "upcoming"}
        for i, city in enumerate(cities)
    ]

    shipment.route_waypoints = waypoints
    shipment.current_waypoint_index = 0
    update_shipment_tracking_state(shipment)

    # Log event
    event = ShipmentEvent(
        shipment_id=shipment.id,
        event_type="route_initialized",
        location=cities[0],
        description=f"Simulated route set: {' → '.join(cities)}",
    )
    db.add(event)
    await db.flush()

    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    return ShipmentOut.model_validate(result.scalar_one())


@router.post("/{shipment_id}/advance-waypoint", response_model=ShipmentOut)
async def advance_waypoint(
    shipment_id: uuid.UUID,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Advance the shipment to the next waypoint stop (admin only).
    - Marks the current stop as 'completed'
    - Marks the next stop as 'current'
    - If no more stops remain, marks the shipment as 'delivered'
    """
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    shipment = result.scalar_one_or_none()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    waypoints = shipment.route_waypoints
    if not waypoints:
        raise HTTPException(status_code=400, detail="No waypoints configured for this shipment. Set them first.")

    idx = shipment.current_waypoint_index or 0

    if idx >= len(waypoints) - 1:
        # Already at last stop — mark delivered
        new_waypoints = [
            {**wp, "status": "completed"} for wp in waypoints
        ]
        shipment.route_waypoints = new_waypoints
        shipment.current_waypoint_index = len(waypoints) - 1
        shipment.status = ShipmentStatus.delivered
        shipment.progress = 100
        shipment.remaining_eta = 0.0
        shipment.current_location = shipment.destination_city
        event = ShipmentEvent(
            shipment_id=shipment.id,
            event_type="delivered",
            location=waypoints[-1]["city"],
            description=f"Shipment delivered at {waypoints[-1]['city']}!",
        )
        db.add(event)
    else:
        next_idx = idx + 1
        new_waypoints = list(waypoints)
        new_waypoints[idx] = {**new_waypoints[idx], "status": "completed"}
        new_waypoints[next_idx] = {**new_waypoints[next_idx], "status": "current"}
        shipment.route_waypoints = new_waypoints
        shipment.current_waypoint_index = next_idx
        update_shipment_tracking_state(shipment)

        event = ShipmentEvent(
            shipment_id=shipment.id,
            event_type="waypoint_reached",
            location=new_waypoints[next_idx]["city"],
            description=f"Truck arrived at {new_waypoints[next_idx]['city']} — previous stop {waypoints[idx]['city']} completed.",
        )
        db.add(event)

    await db.flush()
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    return ShipmentOut.model_validate(result.scalar_one())


@router.post("/{shipment_id}/select-route", response_model=ShipmentOut)
async def select_shipment_route(
    shipment_id: uuid.UUID,
    data: RouteSelectRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Select active route for a shipment (accessible by customer/admin)."""
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    shipment = result.scalar_one_or_none()

    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    if current_user.role == UserRole.customer and shipment.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    # Determine which route to set
    if data.route_key == "selected":
        # It's already the default recommended, or if we have optimization data:
        # Restore recommended route
        if shipment.recommended_route:
            shipment.selected_route = shipment.recommended_route
    elif data.route_key == "original":
        if shipment.original_route:
            shipment.selected_route = shipment.original_route
    elif data.route_key.startswith("alt_"):
        try:
            idx = int(data.route_key.split("_")[1])
            if shipment.alternative_routes and len(shipment.alternative_routes) > idx:
                shipment.selected_route = shipment.alternative_routes[idx]
        except (ValueError, IndexError):
            raise HTTPException(status_code=400, detail="Invalid route index")
    else:
         raise HTTPException(status_code=400, detail="Invalid route key")

    # Update risk parameters based on the new selected route
    if shipment.selected_route:
        from app.services.risk import calculate_risk
        risk_result = await calculate_risk(shipment, db)
        shipment.risk_score = risk_result["risk_score"]
        shipment.risk_level = risk_result["risk_level"]
        shipment.delay_probability = risk_result["delay_probability"]
        shipment.predicted_delay_days = risk_result["predicted_delay_days"]
        update_shipment_tracking_state(shipment)

    db.add(shipment)
    await db.commit()
    
    # Reload with customer
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    return ShipmentOut.model_validate(result.scalar_one())


@router.post("/{shipment_id}/location", response_model=ShipmentOut)
async def update_gps_location(
    shipment_id: uuid.UUID,
    data: GPSLocationUpdate,
    db: AsyncSession = Depends(get_db),
):
    """
    HTTP Webhook endpoint for actual GPS tracking hardware.
    Updates the current latitude, longitude, and description location of the truck.
    """
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    shipment = result.scalar_one_or_none()
    if not shipment:
        raise HTTPException(status_code=404, detail="Shipment not found")

    shipment.current_lat = data.latitude
    shipment.current_lng = data.longitude

    # Try reverse-geocoding to get location text
    from app.services.maps import reverse_geocode
    location_name = await reverse_geocode(data.latitude, data.longitude)
    
    if location_name:
        loc_desc = location_name
    else:
        loc_desc = f"{data.latitude:.4f}, {data.longitude:.4f}"

    shipment.current_location = loc_desc

    # Add timeline event
    event = ShipmentEvent(
        shipment_id=shipment.id,
        event_type="gps_update",
        location=loc_desc,
        description=f"GPS coordinate update received: {data.latitude}, {data.longitude}",
    )
    db.add(event)
    
    # Recalculate tracking status (ETA remaining)
    update_shipment_tracking_state(shipment)
    
    db.add(shipment)
    await db.commit()

    # Reload with customer relation
    result = await db.execute(
        select(Shipment).options(selectinload(Shipment.customer))
        .where(Shipment.id == shipment_id)
    )
    return ShipmentOut.model_validate(result.scalar_one())
