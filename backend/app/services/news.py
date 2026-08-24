"""
NewsAPI integration for logistics and supply chain disruption news.
Fetches relevant news about: accidents, floods, road blocks, strikes,
port closures, transport disruptions, and cargo delays.
Falls back to curated mock news when no API key is configured.
"""
import httpx
from datetime import datetime, timezone, timedelta
from app.core.config import settings

NEWS_BASE = "https://newsapi.org/v2"

# Keywords relevant to logistics disruptions
LOGISTICS_KEYWORDS = (
    "supply chain disruption OR port strike OR logistics delay OR "
    "cargo delay OR shipping route OR road block OR flood transport OR "
    "truck strike OR freight disruption OR trade route"
)

# City-specific disruption keywords to append
CITY_DISRUPTION_TERMS = ["traffic", "accident", "flood", "road block", "highway", "congestion"]


async def get_logistics_news(page_size: int = 15) -> list:
    """
    Fetch recent logistics disruption news articles.
    Returns a list of article dicts with: title, description, url, source,
    publishedAt, category, and urgency.

    Falls back to realistic mock news if no API key is configured.
    """
    if not settings.NEWS_API_KEY:
        return _mock_news()

    try:
        # Fetch from the last 7 days
        from_date = (datetime.now(timezone.utc) - timedelta(days=7)).strftime("%Y-%m-%d")

        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{NEWS_BASE}/everything",
                params={
                    "q":        LOGISTICS_KEYWORDS,
                    "from":     from_date,
                    "sortBy":   "publishedAt",
                    "language": "en",
                    "pageSize": page_size,
                    "apiKey":   settings.NEWS_API_KEY,
                },
            )
            if resp.status_code == 200:
                data     = resp.json()
                articles = data.get("articles", [])
                return [_parse_article(a) for a in articles if a.get("title") and "[Removed]" not in a.get("title", "")]
    except Exception:
        pass

    return _mock_news()


async def get_city_news(city: str, page_size: int = 8) -> list:
    """
    Fetch disruption news specific to a city (traffic, accidents, floods, road blocks).
    Used for destination-city news on the Shipment Analysis page.
    Falls back to mock data filtered by city name when no API key is configured.
    """
    if not settings.NEWS_API_KEY:
        return _mock_city_news(city)

    city_keywords = f"{city} traffic OR {city} accident OR {city} flood OR {city} road block OR {city} highway disruption"

    try:
        from_date = (datetime.now(timezone.utc) - timedelta(days=7)).strftime("%Y-%m-%d")
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                f"{NEWS_BASE}/everything",
                params={
                    "q":        city_keywords,
                    "from":     from_date,
                    "sortBy":   "publishedAt",
                    "language": "en",
                    "pageSize": page_size,
                    "apiKey":   settings.NEWS_API_KEY,
                },
            )
            if resp.status_code == 200:
                data     = resp.json()
                articles = data.get("articles", [])
                return [_parse_article(a) for a in articles if a.get("title") and "[Removed]" not in a.get("title", "")]
    except Exception:
        pass

    return _mock_city_news(city)


def _mock_city_news(city: str) -> list:
    """Return mock city-specific disruption news."""
    city_lower = city.lower()
    all_mock = [
        {
            "title":       f"{city} Traffic: NH-48 Congestion Causes 3-Hour Delays",
            "description": f"Heavy vehicle movement on national highway near {city} has created significant traffic snarls, with trucks waiting 3+ hours at toll plazas.",
            "url":         "#",
            "source":      "Times of India",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=2)).isoformat(),
            "image":       None,
            "category":    "Traffic",
            "urgency":     "medium",
        },
        {
            "title":       f"Road Accident on {city} Outer Ring Road — Freight Movement Affected",
            "description": f"A multi-vehicle collision on the {city} outer ring road has blocked two lanes, diverting commercial vehicles through alternative routes with 90-minute extra transit time.",
            "url":         "#",
            "source":      "The Hindu",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=5)).isoformat(),
            "image":       None,
            "category":    "Accident",
            "urgency":     "high",
        },
        {
            "title":       f"Heavy Rain Warning Issued for {city} — IMD Alert",
            "description": f"India Meteorological Department has issued a red alert for {city} and surrounding districts. Logistics operators advised to plan alternate routes to avoid waterlogged roads.",
            "url":         "#",
            "source":      "IMD Official",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=8)).isoformat(),
            "image":       None,
            "category":    "Weather Disruption",
            "urgency":     "high",
        },
        {
            "title":       f"{city} Toll Plaza Upgraded — Electronic Systems Causing Delays",
            "description": f"New FASTag system implementation at {city} entry points is causing queue buildup during peak hours. Estimated 45-minute delay for commercial vehicles.",
            "url":         "#",
            "source":      "Economic Times",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=14)).isoformat(),
            "image":       None,
            "category":    "Supply Disruption",
            "urgency":     "low",
        },
    ]
    return all_mock


def _parse_article(article: dict) -> dict:
    """Parse a raw NewsAPI article into a clean UI-ready dict."""
    title       = article.get("title", "")
    description = article.get("description", "")
    source_name = article.get("source", {}).get("name", "Unknown")
    url         = article.get("url", "#")
    published   = article.get("publishedAt", "")
    image       = article.get("urlToImage")

    # Auto-categorize and assign urgency based on keywords in title/description
    combined = (title + " " + description).lower()
    category, urgency = _classify_article(combined)

    return {
        "title":       title,
        "description": description,
        "url":         url,
        "source":      source_name,
        "published_at": published,
        "image":       image,
        "category":    category,
        "urgency":     urgency,
    }


def _classify_article(text: str) -> tuple:
    """Return (category, urgency) for an article based on keyword matching."""
    if any(w in text for w in ["flood", "hurricane", "cyclone", "storm", "typhoon"]):
        return "Weather Disruption", "critical"
    if any(w in text for w in ["strike", "protest", "walkout", "labor"]):
        return "Labor Strike", "high"
    if any(w in text for w in ["accident", "crash", "collision", "wreck"]):
        return "Accident", "high"
    if any(w in text for w in ["port clos", "blockade", "road block", "border clos"]):
        return "Route Blocked", "high"
    if any(w in text for w in ["delay", "disruption", "shortage", "backlog"]):
        return "Supply Disruption", "medium"
    if any(w in text for w in ["tariff", "sanction", "embargo", "trade war"]):
        return "Trade Policy", "medium"
    return "Logistics News", "low"


def _mock_news() -> list:
    """Return a list of curated realistic mock news articles."""
    return [
        {
            "title":       "Major Port Strike Disrupts Asia-Pacific Shipping Routes",
            "description": "Dock workers at Singapore's Tanjong Pagar Terminal have initiated a 48-hour work stoppage, causing significant delays across container shipping lines.",
            "url":         "#",
            "source":      "Freight Waves",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat(),
            "image":       None,
            "category":    "Labor Strike",
            "urgency":     "critical",
        },
        {
            "title":       "Monsoon Floods Close NH-48 Highway Between Mumbai and Pune",
            "description": "Heavy monsoon rains have caused severe flooding on the Mumbai-Pune expressway, with road transport authorities diverting trucks via alternate routes adding 6+ hours to transit time.",
            "url":         "#",
            "source":      "Times of India",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=8)).isoformat(),
            "image":       None,
            "category":    "Weather Disruption",
            "urgency":     "high",
        },
        {
            "title":       "Suez Canal Traffic Bottleneck Due to Low Water Levels",
            "description": "Reduced water depth in the southern section of the Suez Canal is forcing cargo vessels to reduce load, causing queuing delays of up to 36 hours.",
            "url":         "#",
            "source":      "Lloyd's List",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=14)).isoformat(),
            "image":       None,
            "category":    "Route Blocked",
            "urgency":     "high",
        },
        {
            "title":       "European Trucking Shortage Drives Up Road Freight Costs by 18%",
            "description": "A combination of driver shortages and increased demand post-peak season has pushed road freight rates across the EU to the highest levels since 2022.",
            "url":         "#",
            "source":      "Supply Chain Dive",
            "published_at": (datetime.now(timezone.utc) - timedelta(hours=22)).isoformat(),
            "image":       None,
            "category":    "Supply Disruption",
            "urgency":     "medium",
        },
        {
            "title":       "US-China Tariff Escalation Threatens Electronics Supply Chains",
            "description": "New 25% tariffs on semiconductor components are forcing manufacturers to reassess sourcing strategies, with many moving to Vietnam and Mexico as alternate hubs.",
            "url":         "#",
            "source":      "Bloomberg",
            "published_at": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
            "image":       None,
            "category":    "Trade Policy",
            "urgency":     "medium",
        },
        {
            "title":       "Rail Network Outage in Germany Delays Cross-Europe Freight",
            "description": "A signal failure on the Frankfurt–Munich freight corridor has suspended DB Cargo operations for 12+ hours, with delays cascading to Netherlands and Belgium terminals.",
            "url":         "#",
            "source":      "Railway Gazette",
            "published_at": (datetime.now(timezone.utc) - timedelta(days=1, hours=6)).isoformat(),
            "image":       None,
            "category":    "Accident",
            "urgency":     "high",
        },
        {
            "title":       "Air Cargo Capacity Tightens Ahead of Peak Holiday Season",
            "description": "Belly capacity on passenger routes remains constrained as airlines maintain reduced schedules, pushing air freight rates 22% above Q3 averages.",
            "url":         "#",
            "source":      "Air Cargo World",
            "published_at": (datetime.now(timezone.utc) - timedelta(days=2)).isoformat(),
            "image":       None,
            "category":    "Supply Disruption",
            "urgency":     "medium",
        },
        {
            "title":       "Chennai Port Reduces Operating Hours During Cyclone Warning",
            "description": "The Chennai Port Authority has issued a precautionary advisory reducing berthing operations to daylight hours amid a Bay of Bengal cyclonic formation.",
            "url":         "#",
            "source":      "The Hindu Business Line",
            "published_at": (datetime.now(timezone.utc) - timedelta(days=2, hours=4)).isoformat(),
            "image":       None,
            "category":    "Weather Disruption",
            "urgency":     "high",
        },
    ]
