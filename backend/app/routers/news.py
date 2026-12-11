"""Indian Financial News & AI Sentiment Feed endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Query

from app.schemas import NewsFeedResponse
from app.services.news_fetcher import get_indian_market_news

router = APIRouter(prefix="/news", tags=["Indian Market News"])


@router.get("/feed", response_model=NewsFeedResponse)
def fetch_news_feed(
    sector: Optional[str] = Query(default=None),
    refresh: bool = Query(default=False),
):
    return get_indian_market_news(sector_filter=sector, force_refresh=refresh)
