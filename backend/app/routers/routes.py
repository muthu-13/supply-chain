"""
Route optimization router: ORS-based route calculation for the Leaflet map.
Returns distance, estimated travel time, and polyline coordinates.
Supports both coordinate-based and city-name-based lookups.
"""
from fastapi import APIRouter, Depends, Query, HTTPException
from app.core.dependencies import get_current_user
from app.models.models import User, Shipment
from app.services.maps import get_route_info, get_route_by_cities
from app.services.optimization import optimize_route
from app.schemas.schemas import RouteOptimizationRequest, RouteOptimizationResponse
from app.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

router = APIRouter(prefix="/api/routes", tags=["Route Optimization"])


@router.get("/info")
async def route_info(
    origin_lat:  float = Query(..., description="Origin latitude"),
    origin_lng:  float = Query(..., description="Origin longitude"),
    dest_lat:    float = Query(..., description="Destination latitude"),
    dest_lng:    float = Query(..., description="Destination longitude"),
    profile:     str   = Query("driving-car", description="ORS routing profile"),
    current_user: User = Depends(get_current_user),
):
    """
    Calculate the best route between two coordinates using OpenRouteService.
    Returns total distance (km), estimated travel time (hours), and
    the route polyline as a list of [lat, lng] pairs for Leaflet display.
    """
    result = await get_route_info(origin_lat, origin_lng, dest_lat, dest_lng, profile)
    return result


@router.get("/by-city")
async def route_by_city(
    source:      str = Query(..., description="Source city name"),
    destination: str = Query(..., description="Destination city name"),
    profile:     str = Query("driving-car", description="ORS routing profile"),
    current_user: User = Depends(get_current_user),
):
    """
    Calculate the best driving route between two cities by name.
    Geocodes both city names via ORS, then fetches the route.

    Returns:
        {
            "distance":      "... km",
            "duration":      "... hrs",
            "coordinates":   [[lat, lng], ...],
            "source_coords": [lat, lng],
            "dest_coords":   [lat, lng],
            "distance_km":   float,
            "duration_hours": float,
        }
    """
    result = await get_route_by_cities(source.strip(), destination.strip(), profile)

    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])

    return result


@router.post("/optimize", response_model=RouteOptimizationResponse)
async def optimize_shipment_route(
    request: RouteOptimizationRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """
    Compare multiple available routes and select the safest one using ML.
    If a shipment_id is provided, the selected routes are saved to the database.
    """
    try:
        tracking_num = "SC-GENERIC"
        shipment = None
        if request.shipment_id:
            stmt = select(Shipment).where(Shipment.id == request.shipment_id)
            shipment = (await db.execute(stmt)).scalar_one_or_none()
            if shipment:
                tracking_num = shipment.tracking_number
                if shipment.selected_route and shipment.alternative_routes:
                    return {
                        "original_route": shipment.original_route,
                        "selected_route": shipment.selected_route,
                        "alternative_routes": shipment.alternative_routes,
                        "recommended_route": shipment.recommended_route,
                        "recommendation": shipment.recommendation,
                    }

        result = await optimize_route(
            origin_lat=request.origin_lat,
            origin_lng=request.origin_lng,
            dest_lat=request.dest_lat,
            dest_lng=request.dest_lng,
            origin_city=request.origin_city,
            origin_country=request.origin_country,
            dest_city=request.dest_city,
            dest_country=request.dest_country,
            carrier=request.carrier or "Standard Carrier",
            tracking_number=tracking_num,
        )
        
        # Save to database if shipment_id is provided
        if shipment:
            shipment.original_route = result["original_route"]
            shipment.selected_route = result["selected_route"]
            shipment.alternative_routes = result["alternative_routes"]
            shipment.recommended_route = result["recommended_route"]
            shipment.recommendation = result["recommendation"]
            db.add(shipment)
            await db.commit()
                
        return result
    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Route optimization failed: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Optimization failed: {str(e)}")
