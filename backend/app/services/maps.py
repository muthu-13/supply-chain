"""
OpenRouteService (ORS) API integration for route optimization.

Strategy:
  1. Try ORS driving-car directions -> returns full road geometry (hundreds of points)
  2. If ORS fails (sea / cross-ocean routes, 404 / no routable point):
       -> Generate a smooth geodesic great-circle arc (120 interpolated points)
          so the polyline curves realistically on the globe instead of a straight line.

Coordinate convention:
  ORS returns  [longitude, latitude]
  Leaflet needs [latitude, longitude]
  -> We always convert before returning.
"""
import httpx
import math
from app.core.config import settings

ORS_BASE        = "https://api.openrouteservice.org/v2"
ORS_GEOCODE_BASE = "https://api.openrouteservice.org/geocode"

# ---- Geodesic arc helper -----------------------------------------------------

def _geodesic_arc(lat1: float, lon1: float, lat2: float, lon2: float,
                  n_points: int = 120) -> list:
    """
    Interpolate n_points along the great-circle path between two coordinates.
    Returns [[lat, lng], ...] ready for Leaflet Polyline.
    Uses spherical linear interpolation (slerp) on unit vectors.
    """
    def to_rad(d): return d * math.pi / 180
    def to_deg(r): return r * 180 / math.pi

    phi1 = to_rad(lat1); lam1 = to_rad(lon1)
    phi2 = to_rad(lat2); lam2 = to_rad(lon2)

    # Convert to Cartesian unit vectors
    x1 = math.cos(phi1) * math.cos(lam1)
    y1 = math.cos(phi1) * math.sin(lam1)
    z1 = math.sin(phi1)

    x2 = math.cos(phi2) * math.cos(lam2)
    y2 = math.cos(phi2) * math.sin(lam2)
    z2 = math.sin(phi2)

    # Angular distance
    dot   = max(-1.0, min(1.0, x1*x2 + y1*y2 + z1*z2))
    omega = math.acos(dot)

    if omega < 1e-10:          # same point
        return [[lat1, lon1], [lat2, lon2]]

    points = []
    for i in range(n_points + 1):
        t = i / n_points
        if abs(math.sin(omega)) < 1e-10:
            xi, yi, zi = x1, y1, z1
        else:
            a = math.sin((1 - t) * omega) / math.sin(omega)
            b = math.sin(t * omega) / math.sin(omega)
            xi = a * x1 + b * x2
            yi = a * y1 + b * y2
            zi = a * z1 + b * z2

        lat_i = to_deg(math.atan2(zi, math.sqrt(xi**2 + yi**2)))
        lon_i = to_deg(math.atan2(yi, xi))
        points.append([round(lat_i, 6), round(lon_i, 6)])

    return points


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Haversine great-circle distance in km."""
    R    = 6371
    p1   = math.radians(lat1); p2   = math.radians(lat2)
    dp   = math.radians(lat2 - lat1)
    dl   = math.radians(lon2 - lon1)
    a    = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _geodesic_fallback(lat1: float, lon1: float, lat2: float, lon2: float,
                       route_type: str = "sea") -> dict:
    """
    Build a curved arc fallback when ORS cannot route (sea / air routes).
    Returns the same shape as get_route_info() but with a geodesic arc polyline.
    Never returns only 2 points (no straight lines).
    """
    dist_km   = _haversine_km(lat1, lon1, lat2, lon2)
    # Rough speed estimates: sea ~46 km/h, air ~800 km/h
    speed     = 46 if route_type == "sea" else 800
    dur_hours = dist_km / speed

    polyline = _geodesic_arc(lat1, lon1, lat2, lon2, n_points=120)
    return {
        "id":             "route_0",
        "distance_km":    round(dist_km, 1),
        "duration_hours": round(dur_hours, 2),
        "polyline":       polyline,
        "coordinates":    polyline,
        "bbox":           [],
        "route_type":     route_type,
    }


# ---- Geocoding ---------------------------------------------------------------

async def geocode_city(city_name: str) -> tuple | None:
    """
    Convert a city name to (lat, lng) via ORS Geocode API.
    Returns None if geocoding fails or no API key is configured.
    """
    if not settings.ORS_API_KEY:
        return None

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{ORS_GEOCODE_BASE}/search",
                params={
                    "api_key": settings.ORS_API_KEY,
                    "text":    city_name,
                    "size":    1,
                    "layers":  "locality,region,county",
                },
            )
            if resp.status_code == 200:
                data     = resp.json()
                features = data.get("features", [])
                if features:
                    coords = features[0]["geometry"]["coordinates"]  # [lng, lat]
                    return coords[1], coords[0]                      # -> (lat, lng)
    except Exception:
        pass

    return None


# ---- Main route function -----------------------------------------------------

# In-memory cache to make repeated route lookups instant
ROUTE_CACHE = {}


async def get_route_info(
    origin_lat: float, origin_lng: float,
    dest_lat:   float, dest_lng:   float,
    profile:    str = "driving-car",
) -> dict:
    """
    Get full route geometry from ORS Directions API.

    Returns:
        distance_km     (float)
        duration_hours  (float)
        polyline        (list of [lat, lng] -- Leaflet-ready, ALL road points)
        bbox            (list of float)
        route_type      ("road" | "sea" | "air")

    Behaviour:
      ORS success  -> real road polyline with hundreds of turn-by-turn points
      ORS 404/fail -> smooth geodesic arc (120 great-circle points)
                      NEVER returns a 2-point straight line.
    """
    if not settings.ORS_API_KEY:
        # No API key -- geodesic arc (still curved, not straight)
        return _geodesic_fallback(origin_lat, origin_lng, dest_lat, dest_lng, "sea")

    # Check cache first for instant response
    cache_key = (origin_lat, origin_lng, dest_lat, dest_lng, profile)
    if cache_key in ROUTE_CACHE:
        return ROUTE_CACHE[cache_key]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(
                f"{ORS_BASE}/directions/{profile}",
                params={
                    "api_key": settings.ORS_API_KEY,
                    "start":   f"{origin_lng},{origin_lat}",   # ORS wants lng,lat
                    "end":     f"{dest_lng},{dest_lat}",
                },
                headers={"Accept": "application/geo+json"},
            )

            if resp.status_code == 200:
                data     = resp.json()
                features = data.get("features", [])
                if features:
                    props  = features[0]["properties"]["summary"]
                    # ORS geometry.coordinates = [[lng, lat], ...]
                    coords = features[0]["geometry"]["coordinates"]
                    bbox   = data.get("bbox", [])

                    # Convert every point: [lng, lat] -> [lat, lng] for Leaflet
                    polyline = [[c[1], c[0]] for c in coords]

                    result = {
                        "distance_km":    round(props["distance"] / 1000, 1),
                        "duration_hours": round(props["duration"] / 3600, 2),
                        "polyline":       polyline,
                        "bbox":           bbox,
                        "route_type":     "road",
                    }
                    ROUTE_CACHE[cache_key] = result
                    return result

            # ORS returned an error (e.g. 404 = no drivable road, sea/ocean gap)
            # Fall through to geodesic arc below

    except Exception:
        pass   # timeout or network error -> fall through

    # ORS could not route (sea gap, islands, cross-ocean) — mark as no_road
    # so the frontend knows NOT to draw any polyline, just A and B markers.
    rtype = "no_road"

    result = _geodesic_fallback(origin_lat, origin_lng, dest_lat, dest_lng, rtype)
    ROUTE_CACHE[cache_key] = result
    return result


# ---- By-city convenience wrapper --------------------------------------------

async def get_route_by_cities(
    origin_city:      str,
    destination_city: str,
    profile:          str = "driving-car",
) -> dict:
    """
    Geocode two city names, then return their route.
    """
    origin_coords = await geocode_city(origin_city)
    dest_coords   = await geocode_city(destination_city)

    if not origin_coords:
        return {"error": f"Could not geocode origin city: '{origin_city}'"}
    if not dest_coords:
        return {"error": f"Could not geocode destination city: '{destination_city}'"}

    origin_lat, origin_lng = origin_coords
    dest_lat,   dest_lng   = dest_coords

    route = await get_route_info(origin_lat, origin_lng, dest_lat, dest_lng, profile)

    return {
        "distance":       f"{route['distance_km']} km",
        "duration":       f"{route['duration_hours']} hrs",
        "coordinates":    route["polyline"],
        "source_coords":  [origin_lat, origin_lng],
        "dest_coords":    [dest_lat,   dest_lng],
        "bbox":           route.get("bbox", []),
        "distance_km":    route["distance_km"],
        "duration_hours": route["duration_hours"],
        "route_type":     route.get("route_type", "road"),
    }


# ---- Multiple Alternatives ---------------------------------------------------

async def get_multiple_routes(
    origin_lat: float, origin_lng: float,
    dest_lat:   float, dest_lng:   float,
    profile:    str = "driving-car",
    target_count: int = 3
) -> list[dict]:
    """
    Get multiple route options between two points using ORS POST API.
    Returns a list of route dicts, each with distance_km, duration_hours, and polyline.
    """
    if not settings.ORS_API_KEY:
        # If no API key, return a single geodesic fallback route
        return [_geodesic_fallback(origin_lat, origin_lng, dest_lat, dest_lng, "road")]

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            payload = {
                "coordinates": [[origin_lng, origin_lat], [dest_lng, dest_lat]],
                "alternative_routes": {
                    "target_count": target_count
                }
            }
            headers = {
                "Authorization": settings.ORS_API_KEY,
                "Accept": "application/json, application/geo+json; charset=utf-8",
                "Content-Type": "application/json; charset=utf-8"
            }
            resp = await client.post(
                f"{ORS_BASE}/directions/{profile}/geojson",
                json=payload,
                headers=headers,
            )

            if resp.status_code == 200:
                data = resp.json()
                features = data.get("features", [])
                
                routes = []
                for idx, feature in enumerate(features):
                    props = feature["properties"]["summary"]
                    coords = feature["geometry"]["coordinates"]
                    
                    # Ensure coords are deeply nested properly depending on geometry type (LineString vs MultiLineString)
                    # For directions, it's usually LineString: [[lng, lat], ...]
                    if feature["geometry"]["type"] == "LineString":
                        polyline = [[c[1], c[0]] for c in coords]
                    else:
                        # Fallback for MultiLineString
                        polyline = [[c[1], c[0]] for part in coords for c in part]

                    routes.append({
                        "id": f"route_{idx}",
                        "distance_km": round(props["distance"] / 1000, 1),
                        "duration_hours": round(props["duration"] / 3600, 2),
                        "polyline": polyline,
                        "coordinates": polyline,
                        "bbox": data.get("bbox", []),
                        "route_type": "road",
                    })
                    
                if routes:
                    return routes
            elif resp.status_code == 400:
                # If distance > 100km, ORS alternative routes algorithm fails.
                # Fallback: Fetch just 1 standard route.
                payload_single = {
                    "coordinates": [[origin_lng, origin_lat], [dest_lng, dest_lat]]
                }
                resp_single = await client.post(
                    f"{ORS_BASE}/directions/{profile}/geojson",
                    json=payload_single,
                    headers=headers,
                )
                if resp_single.status_code == 200:
                    data = resp_single.json()
                    features = data.get("features", [])
                    if features:
                        props = features[0]["properties"]["summary"]
                        coords = features[0]["geometry"]["coordinates"]
                        if features[0]["geometry"]["type"] == "LineString":
                            polyline = [[c[1], c[0]] for c in coords]
                        else:
                            polyline = [[c[1], c[0]] for part in coords for c in part]

                        return [{
                            "id": "route_0",
                            "distance_km": round(props["distance"] / 1000, 1),
                            "duration_hours": round(props["duration"] / 3600, 2),
                            "polyline": polyline,
                            "coordinates": polyline,
                            "bbox": data.get("bbox", []),
                            "route_type": "road",
                        }]

    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Error fetching ORS multiple routes: {e}")

    # Fallback to geodesic if API fails
    return [_geodesic_fallback(origin_lat, origin_lng, dest_lat, dest_lng, "road")]


async def reverse_geocode(lat: float, lng: float) -> str | None:
    """Reverse geocode coordinates to a city/locality name via ORS."""
    if not settings.ORS_API_KEY:
        return None
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{ORS_GEOCODE_BASE}/reverse",
                params={
                    "api_key": settings.ORS_API_KEY,
                    "point.lat": lat,
                    "point.lon": lng,
                    "size": 1,
                },
            )
            if resp.status_code == 200:
                data = resp.json()
                features = data.get("features", [])
                if features:
                    props = features[0].get("properties", {})
                    city = props.get("locality") or props.get("region") or props.get("county") or props.get("name")
                    return city
    except Exception:
        pass
    return None
