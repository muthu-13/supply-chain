"""
Risk calculation service: combines ML prediction + weather + route factors
into a unified risk score (0–100) and risk level.
"""
import logging
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.ml.model import predict_delay, predict_compare
from app.ml.features import _encode_val, haversine_distance, _encoders
from app.services.weather import get_combined_weather_score
from app.services.traffic import get_traffic_status
from app.services.news import get_city_news
from app.models.models import RiskLevel, Prediction, Alert, AlertSeverity

logger = logging.getLogger(__name__)


def _score_to_level(score: float) -> RiskLevel:
    """Convert numeric risk score (0–100) to categorical risk level."""
    if score >= 67:
        return RiskLevel.high
    elif score >= 34:
        return RiskLevel.medium
    else:
        return RiskLevel.low


async def predict_shipment_risk(shipment, db: AsyncSession, force_recalculate: bool = False) -> dict:
    """
    Centralized prediction function that is the single source of truth for:
    - risk_score, risk_level, delay_probability, weather_risk, predicted_delay, AI recommendation.
    If prediction is already stored and force_recalculate is False, uses the stored data.
    """
    # 1. Check if prediction is already stored in the database
    if not force_recalculate and shipment.risk_score > 0.0:
        suggestions = ["Proceed with standard route monitoring"]
        reasons = []
        if shipment.recommendation:
            suggestions = shipment.recommendation.get("suggestions", suggestions)
            reasons = shipment.recommendation.get("reasons", reasons)
            
        return {
            "risk_score":           shipment.risk_score,
            "risk_level":           shipment.risk_level,
            "delay_probability":    shipment.delay_probability,
            "predicted_delay_days": shipment.predicted_delay_days,
            "weather_score":        shipment.weather_risk_score,
            "suggestions":          suggestions,
            "reasons":              reasons,
            "model_available":      True
        }

    # 2. Get latest required data from APIs
    # Distance
    if shipment.origin_lat and shipment.destination_lat:
        distance_km = haversine_distance(
            shipment.origin_lat, shipment.origin_lng,
            shipment.destination_lat, shipment.destination_lng
        )
    else:
        distance_km = 3000.0

    # Weather API
    weather_score = await get_combined_weather_score(
        shipment.origin_city, shipment.origin_country,
        shipment.destination_city, shipment.destination_country,
    )

    # Traffic API
    origin_traffic = await get_traffic_status(shipment.origin_lat, shipment.origin_lng)
    dest_traffic = await get_traffic_status(shipment.destination_lat, shipment.destination_lng)
    traffic_score = round((origin_traffic["traffic_score"] + dest_traffic["traffic_score"]) / 2, 2)
    traffic_level_str = "High" if (origin_traffic["traffic_level"] == "High" or dest_traffic["traffic_level"] == "High") else ("Medium" if (origin_traffic["traffic_level"] == "Medium" or dest_traffic["traffic_level"] == "Medium") else "Low")
    traffic_delay = round((origin_traffic["traffic_delay"] + dest_traffic["traffic_delay"]) / 2, 2)
    accident_count = origin_traffic["accident_count"] + dest_traffic["accident_count"]

    # News API
    news_articles = await get_city_news(shipment.destination_city)
    urgency_map = {"critical": 3, "high": 2, "medium": 1, "low": 0}
    news_severity = max([urgency_map.get(art.get("urgency", "low"), 0) for art in news_articles]) if news_articles else 0

    # 3. Categorical Encodings (identical to Random Forest training pipeline)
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

    eta_hours = distance_km / 60.0

    ml_features = {
        "distance_km": round(distance_km, 2),
        "traffic_level": traffic_encoded,
        "weather": weather_encoded,
        "news_severity": news_encoded,
        "eta_hours": round(eta_hours, 1)
    }

    # 4. Centralized Inference
    prediction = predict_delay(ml_features)
    delay_prob = prediction.get("delay_probability", 0.0)
    delay_days = prediction.get("predicted_delay_days", 0.0)
    risk_score = prediction.get("risk_score", 0.0)
    risk_level = _score_to_level(risk_score)

    # Backend Debug Logging
    print(f"\nShipment: {shipment.tracking_number}")
    print(f"distance_km: {round(distance_km, 2)}")
    print(f"eta_hours: {round(eta_hours, 1)}")
    print(f"traffic_level: {traffic_encoded}")
    print(f"traffic_delay: {traffic_delay}")
    print(f"weather_score: {weather_score}")
    print(f"news_severity: {news_encoded}")
    print(f"accident_count: {accident_count}")
    print(f"risk_score: {risk_score}")
    print(f"risk_level: {risk_level.value}\n")

    # Generate reasons and suggestions
    reasons = []
    suggestions = []
    if traffic_score >= 0.67:
        reasons.append("Heavy Traffic")
        suggestions.append("Use Alternative Route")
    elif traffic_score >= 0.34:
        reasons.append("Moderate Traffic")
        suggestions.append("Monitor traffic updates")

    if weather_score > 0.7:
        reasons.append("Severe Weather / Storms")
        suggestions.append("Delay departure or secure cargo")
    elif weather_score > 0.4:
        reasons.append("Heavy Rain")
        suggestions.append("Exercise caution on wet routes")

    if news_severity >= 2:
        reasons.append("Accident Near Route")
        suggestions.append("Use Alternative Route")
    elif news_severity >= 1:
        reasons.append("Active Incidents Near Route")
        suggestions.append("Re-route if blockages occur")

    suggestions = list(dict.fromkeys(suggestions))
    if not suggestions:
        suggestions.append("Proceed with standard route monitoring")

    # 5. Persist prediction attributes to database
    shipment.risk_score = risk_score
    shipment.risk_level = risk_level
    shipment.delay_probability = delay_prob
    shipment.predicted_delay_days = delay_days
    shipment.weather_risk_score = weather_score
    shipment.recommendation = {
        "suggestions": suggestions,
        "reasons": reasons
    }
    db.add(shipment)
    await db.flush()

    return {
        "risk_score":           risk_score,
        "risk_level":           risk_level,
        "delay_probability":    delay_prob,
        "predicted_delay_days": delay_days,
        "weather_score":        weather_score,
        "suggestions":          suggestions,
        "reasons":              reasons,
        "features":             ml_features,
        "model_available":      prediction.get("model_available", False)
    }


async def calculate_risk(shipment, db: AsyncSession) -> dict:
    """Legacy entry point wrapper calling the centralized prediction service."""
    return await predict_shipment_risk(shipment, db, force_recalculate=True)


async def compare_risk(shipment, db: AsyncSession) -> dict:
    """Runs prediction comparison using identical centralized features encoding."""
    # Get distance
    if shipment.origin_lat and shipment.destination_lat:
        distance_km = haversine_distance(
            shipment.origin_lat, shipment.origin_lng,
            shipment.destination_lat, shipment.destination_lng
        )
    else:
        distance_km = 3000.0

    # Weather
    weather_score = await get_combined_weather_score(
        shipment.origin_city, shipment.origin_country,
        shipment.destination_city, shipment.destination_country,
    )

    # Traffic
    origin_traffic = await get_traffic_status(shipment.origin_lat, shipment.origin_lng)
    dest_traffic = await get_traffic_status(shipment.destination_lat, shipment.destination_lng)
    traffic_level_str = "High" if (origin_traffic["traffic_level"] == "High" or dest_traffic["traffic_level"] == "High") else ("Medium" if (origin_traffic["traffic_level"] == "Medium" or dest_traffic["traffic_level"] == "Medium") else "Low")

    # News
    news_articles = await get_city_news(shipment.destination_city)
    urgency_map = {"critical": 3, "high": 2, "medium": 1, "low": 0}
    news_severity = max([urgency_map.get(art.get("urgency", "low"), 0) for art in news_articles]) if news_articles else 0

    # Model Features & Encodings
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

    eta_hours = distance_km / 60.0

    ml_features = {
        "distance_km": round(distance_km, 2),
        "traffic_level": traffic_encoded,
        "weather": weather_encoded,
        "news_severity": news_encoded,
        "eta_hours": round(eta_hours, 1)
    }

    results = predict_compare(ml_features)
    if "error" in results:
        return {"error": results["error"]}
        
    return {
        "rf": results.get("rf"),
        "xgboost": results.get("xgboost"),
        "weather_score": weather_score,
        "features": ml_features
    }
