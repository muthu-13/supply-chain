"""
OpenWeatherMap API integration.
Provides:
  - get_weather_score()        → disruption risk score (0–1) for risk calculation
  - get_full_weather()         → full structured weather data for UI display
  - get_combined_weather_score() → average score for origin + destination
"""
import random
import httpx
from app.core.config import settings

BASE_URL = "https://api.openweathermap.org/data/2.5"

# Weather condition codes that significantly increase disruption risk
HIGH_RISK_CONDITIONS = {
    "Thunderstorm", "Drizzle", "Rain", "Snow", "Mist",
    "Smoke", "Haze", "Dust", "Fog", "Sand", "Ash",
    "Squall", "Tornado"
}

# Condition-to-icon emoji mapping for UI display
CONDITION_ICONS = {
    "Clear":         "☀️",
    "Clouds":        "☁️",
    "Rain":          "🌧️",
    "Drizzle":       "🌦️",
    "Thunderstorm":  "⛈️",
    "Snow":          "❄️",
    "Mist":          "🌫️",
    "Fog":           "🌫️",
    "Haze":          "🌫️",
    "Dust":          "🌪️",
    "Sand":          "🌪️",
    "Ash":           "🌋",
    "Squall":        "💨",
    "Tornado":       "🌪️",
    "Smoke":         "💨",
}


def _weather_score_from_data(data: dict) -> float:
    """
    Convert OpenWeatherMap API response to a disruption risk score (0.0–1.0).
    Factors: weather condition, wind speed, visibility.
    """
    score = 0.0

    main_condition = data.get("weather", [{}])[0].get("main", "Clear")
    if main_condition == "Clear":
        score += 0.0
    elif main_condition == "Clouds":
        score += 0.05
    elif main_condition in HIGH_RISK_CONDITIONS:
        score += 0.40

    # Wind speed (m/s) — hurricane force is 33+ m/s
    wind_speed = data.get("wind", {}).get("speed", 0)
    score += min(wind_speed / 40, 0.30)

    # Visibility (m) — low visibility is dangerous
    visibility = data.get("visibility", 10_000)
    if visibility < 1000:
        score += 0.30
    elif visibility < 5000:
        score += 0.10

    return round(min(score, 1.0), 3)


def _parse_full_weather(data: dict, city: str, country: str) -> dict:
    """
    Parse a raw OpenWeatherMap /weather response into a structured UI-ready dict.
    """
    weather_list = data.get("weather", [{}])
    condition    = weather_list[0].get("main", "Clear")
    description  = weather_list[0].get("description", "clear sky").title()
    icon_code    = weather_list[0].get("icon", "01d")

    main         = data.get("main", {})
    wind         = data.get("wind", {})
    clouds       = data.get("clouds", {})
    rain         = data.get("rain", {})
    snow         = data.get("snow", {})
    sys          = data.get("sys", {})

    # Rain probability is available in forecast (not /weather), estimate from conditions
    rain_1h      = rain.get("1h", 0.0)
    rain_prob    = min(rain_1h / 10 * 100, 100) if rain_1h else (30 if condition == "Clouds" else (80 if condition == "Rain" else 5))

    return {
        "city":            city,
        "country":         country,
        "condition":       condition,
        "description":     description,
        "icon":            CONDITION_ICONS.get(condition, "🌤️"),
        "icon_code":       icon_code,
        "temperature":     round(main.get("temp", 0), 1),
        "feels_like":      round(main.get("feels_like", 0), 1),
        "temp_min":        round(main.get("temp_min", 0), 1),
        "temp_max":        round(main.get("temp_max", 0), 1),
        "humidity":        main.get("humidity", 0),
        "pressure":        main.get("pressure", 1013),
        "wind_speed":      round(wind.get("speed", 0), 1),
        "wind_deg":        wind.get("deg", 0),
        "cloud_coverage":  clouds.get("all", 0),
        "visibility":      data.get("visibility", 10_000),
        "rain_1h":         rain_1h,
        "rain_probability": int(rain_prob),
        "sunrise":         sys.get("sunrise"),
        "sunset":          sys.get("sunset"),
        "risk_score":      _weather_score_from_data(data),
        "is_high_risk":    condition in HIGH_RISK_CONDITIONS,
    }


def _mock_weather(city: str, country: str) -> dict:
    """Generate realistic mock weather data when no API key is configured."""
    conditions = [
        ("Clear", "☀️", "clear sky"),
        ("Clouds", "☁️", "scattered clouds"),
        ("Rain",   "🌧️", "moderate rain"),
    ]
    cond, icon, desc = random.choice(conditions)
    temp = round(random.uniform(15, 35), 1)
    return {
        "city":            city,
        "country":         country,
        "condition":       cond,
        "description":     desc.title(),
        "icon":            icon,
        "icon_code":       "01d",
        "temperature":     temp,
        "feels_like":      round(temp - 2, 1),
        "temp_min":        round(temp - 3, 1),
        "temp_max":        round(temp + 3, 1),
        "humidity":        random.randint(40, 85),
        "pressure":        random.randint(1005, 1025),
        "wind_speed":      round(random.uniform(2, 12), 1),
        "wind_deg":        random.randint(0, 359),
        "cloud_coverage":  random.randint(0, 80),
        "visibility":      random.randint(5000, 10_000),
        "rain_1h":         0.0,
        "rain_probability": random.randint(5, 30),
        "sunrise":         None,
        "sunset":          None,
        "risk_score":      round(random.uniform(0.05, 0.35), 3),
        "is_high_risk":    False,
    }


async def get_full_weather(city: str, country: str) -> dict:
    """
    Fetch full weather data for a city and return a structured dict for the UI.
    Falls back to mock data when no API key is configured.
    """
    if not settings.OPENWEATHER_API_KEY:
        return _mock_weather(city, country)

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{BASE_URL}/weather",
                params={
                    "q":     f"{city},{country}",
                    "appid": settings.OPENWEATHER_API_KEY,
                    "units": "metric",
                },
            )
            if resp.status_code == 200:
                return _parse_full_weather(resp.json(), city, country)
    except Exception:
        pass

    return _mock_weather(city, country)


async def get_weather_score(city: str, country: str) -> float:
    """Fetch weather for a city and return a disruption risk score (0.0–1.0)."""
    if not settings.OPENWEATHER_API_KEY:
        return round(random.uniform(0.1, 0.5), 3)

    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(
                f"{BASE_URL}/weather",
                params={
                    "q":     f"{city},{country}",
                    "appid": settings.OPENWEATHER_API_KEY,
                    "units": "metric",
                },
            )
            if resp.status_code == 200:
                return _weather_score_from_data(resp.json())
    except Exception:
        pass

    return round(random.uniform(0.1, 0.4), 3)


async def get_combined_weather_score(
    origin_city: str, origin_country: str,
    dest_city: str, dest_country: str,
) -> float:
    """Return the average weather disruption score across origin and destination."""
    origin_score = await get_weather_score(origin_city, origin_country)
    dest_score   = await get_weather_score(dest_city, dest_country)
    return round((origin_score + dest_score) / 2, 3)
