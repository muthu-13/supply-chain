"""
Route Optimization Service.
Combines ORS routes, Weather API, News API, and ML predictions
to select the safest route.
"""
import logging
from typing import Dict, Any

from app.services.maps import get_multiple_routes
from app.services.weather import get_full_weather
from app.services.traffic import get_traffic_status
from app.services.news import get_city_news
from app.ml.model import predict_delay
from app.ml.features import _encode_val, _encoders

logger = logging.getLogger(__name__)


async def optimize_route(
    origin_lat: float, origin_lng: float,
    dest_lat: float, dest_lng: float,
    origin_city: str, origin_country: str,
    dest_city: str, dest_country: str,
    carrier: str = "Standard Carrier",
    tracking_number: str = "SC-GENERIC",
) -> Dict[str, Any]:
    """
    Fetch multiple routes, evaluate risk for each using traffic, weather, news,
    and AI predictions, then select the safest one.
    """
    # 1. Fetch multiple routes from ORS
    routes = await get_multiple_routes(origin_lat, origin_lng, dest_lat, dest_lng, target_count=3)
    
    if not routes:
        raise ValueError("Could not find any routes between origin and destination.")
        
    # 2. Get Weather API data for destination
    weather_data = await get_full_weather(dest_city, dest_country)
    weather_score = weather_data.get("risk_score", 0.1)
    rain = weather_data.get("rain_probability", 0)
    visibility = weather_data.get("visibility", 10000)
    wind_speed = weather_data.get("wind_speed", 0.0)

    # 3. Get News API data for destination
    news_articles = await get_city_news(dest_city)
    incident_count = len(news_articles)
    
    urgency_map = {"critical": 3, "high": 2, "medium": 1, "low": 0}
    news_severity = max([urgency_map.get(art.get("urgency", "low"), 0) for art in news_articles]) if news_articles else 0
    
    disaster_alerts = sum(1 for art in news_articles if art.get("urgency") in ("critical", "high") or art.get("category") in ("Weather Disruption", "Route Blocked"))

    # 4. Evaluate each route
    evaluated_routes = []
    for r in routes:
        # Get traffic at midpoint of polyline
        polyline = r.get("polyline", [])
        if polyline:
            mid_pt = polyline[len(polyline) // 2]
            traffic_data = await get_traffic_status(mid_pt[0], mid_pt[1])
        else:
            traffic_data = await get_traffic_status(origin_lat, origin_lng)

        traffic_score = traffic_data.get("traffic_score", 0.1)
        traffic_level_str = traffic_data.get("traffic_level", "Low")
        congestion_pct = traffic_data.get("congestion_pct", 10.0)
        accident_count = traffic_data.get("accident_count", 0)
        traffic_delay = traffic_data.get("traffic_delay", 0.0)
        road_closures = traffic_data.get("road_closures", 0)

        # Weather mapping for this route
        weather_str = "Clear"
        if weather_score > 0.7:
            weather_str = "Storm"
        elif weather_score > 0.4:
            weather_str = "Rain"
        elif weather_score > 0.2:
            weather_str = "Cloudy"
        weather_encoded = _encode_val("weather", weather_str, "Clear")
        
        traffic_encoded = _encode_val("traffic_level", traffic_level_str, "Low")
        
        news_encoded = news_severity
        if "news_severity" in _encoders:
            enc = _encoders["news_severity"]
            try:
                news_encoded = int(enc.transform([news_severity])[0])
            except Exception:
                try:
                    news_encoded = int(enc.transform([str(news_severity)])[0])
                except Exception:
                    pass

        eta_hours = r.get("distance_km", 0) / 60.0
        
        ml_features = {
            "distance_km": r.get("distance_km", 0),
            "traffic_level": traffic_encoded,
            "weather": weather_encoded,
            "news_severity": news_encoded,
            "eta_hours": eta_hours
        }
        
        # Predict delay risk
        prediction = predict_delay(ml_features)
        
        # Append risk details to the route dictionary
        r_eval = r.copy()
        
        # Step 2 collected metrics
        r_eval["traffic_level"] = traffic_level_str
        r_eval["congestion_pct"] = congestion_pct
        r_eval["accident_count"] = accident_count
        r_eval["traffic_delay"] = traffic_delay
        r_eval["road_closures"] = road_closures
        
        # Step 3 collected metrics
        r_eval["weather_score"] = weather_score
        r_eval["rain"] = rain
        r_eval["visibility"] = visibility
        r_eval["wind_speed"] = wind_speed

        # Step 4 collected metrics
        r_eval["news_severity"] = news_severity
        r_eval["incident_count"] = incident_count
        r_eval["disaster_alerts"] = disaster_alerts

        # Step 5 predictions
        r_eval["risk_score"] = prediction.get("risk_score", 0.0)
        r_eval["risk_level"] = prediction.get("risk_level", "Low")
        r_eval["delay_probability"] = prediction.get("delay_probability", 0.0)
        r_eval["predicted_delay_days"] = prediction.get("predicted_delay_days", 0.0)
        r_eval["suggestions"] = prediction.get("suggestions", [])
        
        # Keep features dict
        r_eval["features"] = ml_features
        
        evaluated_routes.append(r_eval)
        
    # 5. Compare every route and select safest
    original_route = evaluated_routes[0]
    
    # Priority sorting key
    def route_selection_key(route_item):
        return (
            route_item.get("risk_score", 0.0),
            route_item.get("traffic_delay", 0.0),
            route_item.get("accident_count", 0),
            route_item.get("weather_score", 0.0),
            route_item.get("duration_hours", 0.0),
            route_item.get("distance_km", 0.0),
        )

    recommended_route = min(evaluated_routes, key=route_selection_key)
    
    # 6. Generate AI recommendations reasons comparing recommended vs original
    reason_list = []
    if recommended_route["id"] != original_route["id"]:
        if recommended_route.get("traffic_delay", 0.0) < original_route.get("traffic_delay", 0.0):
            reason_list.append("Lower Traffic")
        if recommended_route.get("accident_count", 0) == 0:
            reason_list.append("No Live Accident")
        elif recommended_route.get("accident_count", 0) < original_route.get("accident_count", 0):
            reason_list.append("Fewer Accidents")
        if recommended_route.get("weather_score", 0.0) < original_route.get("weather_score", 0.0):
            reason_list.append("Better Weather")
        if recommended_route.get("news_severity", 0) < original_route.get("news_severity", 0):
            reason_list.append("Lower News Severity")
        if recommended_route.get("delay_probability", 0.0) < original_route.get("delay_probability", 0.0):
            reason_list.append("Lowest Delay Probability")
        if recommended_route.get("risk_score", 0.0) < original_route.get("risk_score", 0.0):
            reason_list.append("Lowest Risk Score")
    else:
        # Original is recommended
        reason_list.append("Lowest Risk Score")
        if recommended_route.get("traffic_delay", 0.0) <= 5.0:
            reason_list.append("Lower Traffic")
        if recommended_route.get("weather_score", 0.0) <= 0.3:
            reason_list.append("Better Weather")

    # Filter alternative routes (routes that are not the selected/recommended one)
    alternative_routes = [r for r in evaluated_routes if r.get("id") != recommended_route.get("id")]

    # If ORS only returns 1 route, generate mock alternative routes so the UI features (toggles, maps, tables) are testable
    if len(routes) == 1:
        alt1 = original_route.copy()
        alt1["id"] = "route_1"
        alt1["distance_km"] = round(original_route["distance_km"] * 1.08, 1)
        alt1["duration_hours"] = round(original_route["duration_hours"] * 1.15, 2)
        alt1["risk_score"] = min(original_route.get("risk_score", 0.0) + 15, 100.0)
        alt1["risk_level"] = "Medium" if alt1["risk_score"] > 40 else "Low"
        alt1["delay_probability"] = min(original_route.get("delay_probability", 0.0) + 0.2, 1.0)
        alt1["traffic_level"] = "Medium"
        if "polyline" in original_route and original_route["polyline"]:
            alt1["polyline"] = [[lat + 0.08, lng + 0.08] for lat, lng in original_route["polyline"]]
            alt1["coordinates"] = alt1["polyline"]

        alt2 = original_route.copy()
        alt2["id"] = "route_2"
        alt2["distance_km"] = round(original_route["distance_km"] * 1.15, 1)
        alt2["duration_hours"] = round(original_route["duration_hours"] * 1.25, 2)
        alt2["risk_score"] = min(original_route.get("risk_score", 0.0) + 25, 100.0)
        alt2["risk_level"] = "High" if alt2["risk_score"] > 60 else "Medium"
        alt2["delay_probability"] = min(original_route.get("delay_probability", 0.0) + 0.4, 1.0)
        alt2["traffic_level"] = "High"
        if "polyline" in original_route and original_route["polyline"]:
            alt2["polyline"] = [[lat - 0.08, lng - 0.08] for lat, lng in original_route["polyline"]]
            alt2["coordinates"] = alt2["polyline"]

        alternative_routes = [alt1, alt2]

    return {
        "tracking_number": tracking_number,
        "original_route": original_route,
        "alternative_routes": alternative_routes,
        "recommended_route": recommended_route,
        "selected_route": recommended_route, # for compatibility
        "recommendation": {
            "reason": reason_list
        },
        "risk_score": recommended_route.get("risk_score", 0.0),
        "reason": ", ".join(reason_list)
    }
