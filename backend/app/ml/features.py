"""
Feature engineering: converts raw shipment data into ML model features.
"""
import math
import joblib
from pathlib import Path

# Load encoders globally
BASE_DIR = Path(__file__).parent
ENCODER_PATH = BASE_DIR / "encoder.pkl"
try:
    _encoders = joblib.load(ENCODER_PATH)
except Exception:
    _encoders = {}


def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculate great-circle distance between two lat/lon points in km."""
    R = 6371  # Earth radius in km
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _encode_val(col_name: str, val: str, fallback_val: str):
    """Safely encode a string using the saved LabelEncoder."""
    if col_name not in _encoders:
        return 0
    enc = _encoders[col_name]
    if val in enc.classes_:
        return int(enc.transform([val])[0])
    # fallback
    if fallback_val in enc.classes_:
        return int(enc.transform([fallback_val])[0])
    return 0


def build_features(shipment, weather_score: float = 0.3, traffic_score: float = None) -> dict:
    """
    Build the exact ML feature vector required by the unified models:
    ['distance_km', 'traffic_level', 'weather', 'news_severity', 'eta_hours']
    """
    # 1. Distance
    if shipment.origin_lat and shipment.destination_lat:
        distance_km = haversine_distance(
            shipment.origin_lat, shipment.origin_lng,
            shipment.destination_lat, shipment.destination_lng
        )
    else:
        distance_km = 3000.0

    # 2. Weather mapping
    weather_str = "Clear"
    if weather_score > 0.7:
        weather_str = "Storm"
    elif weather_score > 0.4:
        weather_str = "Rain"
    elif weather_score > 0.2:
        weather_str = "Cloudy"
    
    weather_encoded = _encode_val("weather", weather_str, "Clear")

    # 3. Traffic level (from traffic_score or mocked fallback)
    if traffic_score is not None:
        if traffic_score >= 0.67:
            traffic_str = "High"
        elif traffic_score >= 0.34:
            traffic_str = "Medium"
        else:
            traffic_str = "Low"
    else:
        traffic_str = "Low"
        if weather_score > 0.5 or distance_km < 500:
            traffic_str = "High"
        elif distance_km < 1500:
            traffic_str = "Medium"
        
    traffic_encoded = _encode_val("traffic_level", traffic_str, "Low")

    # 4. News severity (mocked)
    news_severity = 0
    if weather_score > 0.8:
        news_severity = 2
    elif weather_score > 0.5:
        news_severity = 1
        
    # Since news_severity classes in the encoder might be strings or ints, handle safely
    if "news_severity" in _encoders:
        enc = _encoders["news_severity"]
        try:
            news_severity = int(enc.transform([news_severity])[0])
        except Exception:
            try:
                news_severity = int(enc.transform([str(news_severity)])[0])
            except Exception:
                pass # keep as is

    # 5. ETA Hours (rough estimate: 60km/h average speed)
    eta_hours = distance_km / 60.0

    return {
        "distance_km": round(distance_km, 2),
        "traffic_level": traffic_encoded,
        "weather": weather_encoded,
        "news_severity": news_severity,
        "eta_hours": round(eta_hours, 1)
    }
