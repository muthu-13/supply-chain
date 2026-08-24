"""
Weather router: full weather data endpoint for the UI.
Returns structured weather data including temperature, humidity,
wind speed, rain probability, and condition icons.
"""
from fastapi import APIRouter, Depends, Query
from app.core.dependencies import get_current_user
from app.models.models import User
from app.services.weather import get_full_weather, get_combined_weather_score

router = APIRouter(prefix="/api/weather", tags=["Weather"])


@router.get("/city")
async def weather_for_city(
    city: str = Query(..., description="City name"),
    country: str = Query("", description="Country code or name"),
    current_user: User = Depends(get_current_user),
):
    """
    Get full weather data for a given city.
    Returns temperature, humidity, wind speed, rain probability, and condition icon.
    """
    return await get_full_weather(city, country)


@router.get("/shipment")
async def weather_for_shipment(
    origin_city: str    = Query(...),
    origin_country: str = Query(""),
    dest_city: str      = Query(...),
    dest_country: str   = Query(""),
    current_user: User  = Depends(get_current_user),
):
    """
    Get full weather data for both origin and destination of a shipment.
    Returns a dict with 'origin' and 'destination' weather objects.
    """
    origin_weather = await get_full_weather(origin_city, origin_country)
    dest_weather   = await get_full_weather(dest_city, dest_country)

    return {
        "origin":      origin_weather,
        "destination": dest_weather,
    }
