import logging
from datetime import datetime, timezone, timedelta
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.models import Shipment, ShipmentStatus

def update_shipment_tracking_state(shipment: Shipment):
    """
    Update progress, remaining ETA, status, and waypoint tracking for a shipment.
    This is the single source of truth backend tracking calculation.
    """
    if shipment.status == ShipmentStatus.cancelled:
        shipment.progress = 0
        shipment.remaining_eta = 0.0
        return

    # Step 1: Shipment Start Time
    start_time = shipment.shipment_date or shipment.created_at
    if start_time.tzinfo is None:
        start_time = start_time.replace(tzinfo=timezone.utc)

    # Step 2: Get total duration in hours
    total_duration_hours = None

    # Priority 1: Existing ORS calculated route duration / ETA
    if isinstance(shipment.selected_route, dict) and "duration_hours" in shipment.selected_route:
        try:
            total_duration_hours = float(shipment.selected_route["duration_hours"])
        except (ValueError, TypeError):
            pass

    # Priority 2: Existing shipment ETA/duration field (estimated_arrival)
    if total_duration_hours is None and shipment.estimated_arrival is not None:
        est_arrival = shipment.estimated_arrival
        if est_arrival.tzinfo is None:
            est_arrival = est_arrival.replace(tzinfo=timezone.utc)
        duration_delta = est_arrival - start_time
        total_duration_hours = duration_delta.total_seconds() / 3600.0

    # Priority 3: Existing estimated_days field if available
    if total_duration_hours is None and shipment.estimated_days is not None:
        total_duration_hours = float(shipment.estimated_days * 24.0)

    # Fallback default (14 days)
    if total_duration_hours is None or total_duration_hours <= 0:
        total_duration_hours = 14.0 * 24.0

    # Step 3: Calculate elapsed time in hours
    now = datetime.now(timezone.utc)
    elapsed_seconds = (now - start_time).total_seconds()
    if elapsed_seconds <= 5.0:
        elapsed_hours = 0.0
    else:
        elapsed_hours = elapsed_seconds / 3600.0

    # Step 4: Calculate progress (clamp 0..100)
    if elapsed_hours <= 0:
        progress = 0.0
    else:
        progress = (elapsed_hours / total_duration_hours) * 100.0
    progress = min(100.0, max(0.0, progress))

    # Step 5: Calculate remaining duration (in hours, convert to days for remaining_eta)
    remaining_hours = max(0.0, total_duration_hours - elapsed_hours)
    remaining_days = remaining_hours / 24.0

    if remaining_hours <= 0:
        remaining_days = 0.0
        progress = 100.0

    # Step 6: Waypoint tracking
    destination_reached = False
    if shipment.route_waypoints:
        wps = list(shipment.route_waypoints)
        n_wps = len(wps)
        if progress >= 100.0:
            for wp in wps:
                wp["status"] = "completed"
            shipment.current_waypoint_index = n_wps - 1
            shipment.current_location = shipment.destination_city
            destination_reached = True
        else:
            # Map progress to waypoints
            if n_wps > 1:
                current_idx = 0
                for i in range(n_wps):
                    wp_pct = (i / (n_wps - 1)) * 100.0
                    if progress >= wp_pct:
                        current_idx = i
                
                for i in range(n_wps):
                    if i < current_idx:
                        wps[i]["status"] = "completed"
                    elif i == current_idx:
                        wps[i]["status"] = "current"
                    else:
                        wps[i]["status"] = "upcoming"
                shipment.current_waypoint_index = current_idx
                shipment.current_location = wps[current_idx]["city"]
                if current_idx >= n_wps - 1:
                    destination_reached = True
            else:
                wps[0]["status"] = "current"
                shipment.current_waypoint_index = 0
                shipment.current_location = wps[0]["city"]
        shipment.route_waypoints = wps
    else:
        # Fallback if no waypoints set
        if progress >= 100.0:
            shipment.current_location = shipment.destination_city
        elif progress >= 90.0:
            shipment.current_location = f"Near {shipment.destination_city}"
        elif progress >= 40.0:
            if shipment.destination_city == "Chennai":
                shipment.current_location = "Near Nellore"
            else:
                shipment.current_location = f"Near {shipment.destination_city}"
        else:
            shipment.current_location = shipment.origin_city

    # Step 7: Determine shipment status
    from app.models.models import RiskLevel
    is_high_risk = shipment.risk_level in (RiskLevel.high, RiskLevel.critical)

    if elapsed_hours <= 0:
        if shipment.status not in (ShipmentStatus.pending, ShipmentStatus.processing):
            status = ShipmentStatus.pending
        else:
            status = shipment.status
    elif progress < 100.0:
        if is_high_risk and progress > 10.0:
            status = ShipmentStatus.delayed
        elif shipment.status == ShipmentStatus.delayed:
            status = ShipmentStatus.delayed
        elif progress < 80.0:
            status = ShipmentStatus.in_transit
        else:
            status = ShipmentStatus.near_destination
    else:
        status = ShipmentStatus.delivered

    if progress >= 100.0 or destination_reached or remaining_days <= 0:
        progress = 100.0
        remaining_days = 0.0
        status = ShipmentStatus.delivered
        shipment.current_location = shipment.destination_city
        if shipment.route_waypoints:
            wps = list(shipment.route_waypoints)
            for wp in wps:
                wp["status"] = "completed"
            shipment.route_waypoints = wps
            shipment.current_waypoint_index = len(wps) - 1
        if shipment.delivered_at is None:
            shipment.delivered_at = now

    shipment.progress = int(round(progress))
    shipment.remaining_eta = round(remaining_days, 2)
    shipment.status = status

async def update_all_active_shipments(db: AsyncSession):
    """
    Updates active shipments without updating Delivered or Cancelled shipments.
    """
    try:
        result = await db.execute(
            select(Shipment)
            .where(Shipment.status.notin_([ShipmentStatus.delivered, ShipmentStatus.cancelled]))
        )
        shipments = result.scalars().all()
        for shipment in shipments:
            update_shipment_tracking_state(shipment)
            db.add(shipment)
        await db.flush()
    except Exception as e:
        logging.error(f"Error in update_all_active_shipments: {e}")
