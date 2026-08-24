"""
News router: logistics disruption news feed endpoint.
Returns categorized and urgency-tagged articles from NewsAPI.
"""
from fastapi import APIRouter, Depends, Query
from app.core.dependencies import get_current_user
from app.models.models import User
from app.services.news import get_logistics_news, get_city_news

router = APIRouter(prefix="/api/news", tags=["News"])


@router.get("/")
async def logistics_news(
    limit: int = Query(15, ge=1, le=30, description="Number of articles to return"),
    current_user: User = Depends(get_current_user),
):
    """
    Fetch recent logistics and supply chain disruption news.
    Covers: port strikes, floods, road blocks, accidents, trade disputes, cargo delays.
    Results are categorized and tagged with an urgency level (low/medium/high/critical).
    """
    articles = await get_logistics_news(page_size=limit)
    return {"articles": articles, "total": len(articles)}


@router.get("/city")
async def city_disruption_news(
    city: str = Query(..., description="Destination city to search news for"),
    limit: int = Query(8, ge=1, le=20, description="Number of articles to return"),
    current_user: User = Depends(get_current_user),
):
    """
    Fetch disruption news specific to a destination city.
    Searches for: traffic, accidents, floods, road blocks, highway issues.
    Used on the Shipment Analysis page after order creation.
    """
    articles = await get_city_news(city=city, page_size=limit)
    return {"articles": articles, "total": len(articles), "city": city}
