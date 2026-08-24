"""
TomTom Traffic flow client & coordinate simulation service.
"""
import httpx
from app.core.config import settings

async def get_traffic_status(lat: float, lng: float) -> dict:
    """
    Fetches real-time traffic flow info from TomTom Flow Segment API.
    If the API key is invalid or not provided, falls back to a coordinate-based simulation.
    """
    if not settings.TOMTOM_API_KEY:
        return _fallback_simulation(lat, lng)

    url = f"https://api.tomtom.com/traffic/services/4/flowSegmentData/relative-delay/10/json"
    params = {
        "key": settings.TOMTOM_API_KEY,
        "point": f"{lat},{lng}",
        "unit": "KMPH",
        "thickness": 10
    }

    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.get(url, params=params)
            if res.status_code == 200:
                data = res.json().get("flowSegmentData", {})
                curr_speed = data.get("currentSpeed", 60)
                free_speed = data.get("freeFlowSpeed", 60)
                
                # Congestion ratio (0.0 to 1.0)
                ratio = 1.0
                if free_speed > 0:
                    ratio = max(0.0, min(1.0, 1.0 - (curr_speed / free_speed)))
                
                level = "Low"
                if ratio >= 0.67:
                    level = "High"
                elif ratio >= 0.34:
                    level = "Medium"
                
                # Extract or calculate delay
                delay_sec = data.get("currentDelay", 0)
                traffic_delay_min = round(delay_sec / 60.0, 1) if delay_sec else round(ratio * 15.0, 1)
                
                # Accidents and closures
                accident_count = 2 if ratio >= 0.67 else (1 if ratio >= 0.34 else 0)
                road_closures = 1 if ratio >= 0.8 else 0

                return {
                    "traffic_score": round(ratio, 2),
                    "traffic_level": level,
                    "current_speed": curr_speed,
                    "free_flow_speed": free_speed,
                    "congestion_pct": round(ratio * 100.0, 1),
                    "accident_count": accident_count,
                    "traffic_delay": traffic_delay_min,
                    "road_closures": road_closures
                }
    except Exception:
        pass

    return _fallback_simulation(lat, lng)

def _fallback_simulation(lat: float, lng: float) -> dict:
    """
    Deterministic coordinate-based simulator fallback.
    """
    sum_coords = abs(lat or 0) + abs(lng or 0)
    val = int(sum_coords * 1000) % 100
    
    if val < 40:
        return {
            "traffic_score": 0.15,
            "traffic_level": "Low",
            "current_speed": 75,
            "free_flow_speed": 80,
            "congestion_pct": 15.0,
            "accident_count": 0,
            "traffic_delay": 1.2,
            "road_closures": 0
        }
    elif val < 80:
        return {
            "traffic_score": 0.45,
            "traffic_level": "Medium",
            "current_speed": 45,
            "free_flow_speed": 75,
            "congestion_pct": 45.0,
            "accident_count": 1,
            "traffic_delay": 8.5,
            "road_closures": 0
        }
    else:
        return {
            "traffic_score": 0.82,
            "traffic_level": "High",
            "current_speed": 15,
            "free_flow_speed": 70,
            "congestion_pct": 82.0,
            "accident_count": 2,
            "traffic_delay": 24.5,
            "road_closures": 1
        }
