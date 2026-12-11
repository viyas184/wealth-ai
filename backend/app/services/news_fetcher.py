"""Live Indian Financial & Market News Aggregator with Gemini Sentiment & Impact Analysis."""

from __future__ import annotations

import hashlib
import logging
import re
import time
from typing import Dict, List, Optional, Tuple

import feedparser
import httpx

from app.config import get_settings
from app.schemas import NewsArticleOut, NewsBatchTagSchema, NewsFeedResponse
from app.services.gemini_client import gemini_service

logger = logging.getLogger(__name__)

INDIAN_FINANCE_RSS_FEEDS = [
    ("Economic Times Markets", "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms"),
    ("LiveMint Markets", "https://www.livemint.com/rss/markets"),
    ("Moneycontrol Markets", "https://www.moneycontrol.com/rss/marketreports.xml"),
    ("Economic Times Wealth", "https://economictimes.indiatimes.com/wealth/rssfeeds/837555174.cms"),
]

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_news_cache: Tuple[float, Optional[NewsFeedResponse]] = (0.0, None)


def _clean_html(text: str) -> str:
    return re.sub(r"\s+", " ", _HTML_TAG_RE.sub(" ", text or "")).strip()


def _heuristic_classify(title: str, summary: str) -> Tuple[str, str, str]:
    text = f"{title} {summary}".lower()

    bullish_kw = ["rally", "surge", "record high", "gain", "jump", "growth", "beats", "inflow", "upgrade", "bull", "soar", "cut rate"]
    bearish_kw = ["fall", "slump", "crash", "drop", "plunge", "outflow", "inflation", "hawkish", "selloff", "loss", "downgrade", "warning", "penalty"]

    b_hits = sum(1 for k in bullish_kw if k in text)
    s_hits = sum(1 for k in bearish_kw if k in text)
    if b_hits > s_hits:
        sentiment = "Bullish"
    elif s_hits > b_hits:
        sentiment = "Bearish"
    else:
        sentiment = "Neutral"

    if any(k in text for k in ["rbi", "repo", "inflation", "gdp", "rupee", "fed", "macro", "cpi"]):
        sector = "Macro & RBI"
    elif any(k in text for k in ["bank", "hdfc", "icici", "sbi", "nbfc", "credit", "loan"]):
        sector = "Banking & BFSI"
    elif any(k in text for k in ["tcs", "infosys", "wipro", "hcl", "tech", "it sector", "ai"]):
        sector = "IT & Tech"
    elif any(k in text for k in ["mutual fund", "sip", "amfi", "etf", "nfo"]):
        sector = "Mutual Funds & SIP"
    elif any(k in text for k in ["tax", "itr", "sebi", "budget", "gst", "ltcg", "stcg"]):
        sector = "Tax & Policy"
    elif any(k in text for k in ["gold", "crude", "oil", "silver", "energy", "reliance"]):
        sector = "Commodities & Energy"
    else:
        sector = "Equities & Markets"

    if sentiment == "Bullish":
        impact = f"Constructive signal for {sector}; stay disciplined with staggered SIPs rather than chasing single-day spikes."
    elif sentiment == "Bearish":
        impact = f"Near-term volatility watch for {sector}; review position sizing and keep core long-term allocations diversified."
    else:
        impact = f"Key {sector} update to monitor for Indian portfolios; assess fundamental impact before rebalancing."

    return sentiment, sector, impact


def _fallback_curated_articles() -> List[Dict[str, str]]:
    """Fallback briefs only if external RSS feeds are unreachable in offline environments."""
    return [
        {
            "title": "NSE & BSE Retail SIP Inflows Stay Resilient Across Large-Cap & Flexi-Cap Funds",
            "source": "Wealth AI India Brief",
            "url": "https://www.amfiindia.com/",
            "published_at": "Today",
            "summary": "Systematic Investment Plans continue anchoring domestic equity liquidity even during global FII rotation.",
        },
        {
            "title": "RBI Liquidity & Rate Outlook: What Fixed-Income & Home Loan Borrowers Should Track",
            "source": "Wealth AI India Brief",
            "url": "https://www.rbi.org.in/",
            "published_at": "Today",
            "summary": "Bond yields, FD reset cycles, and floating home-loan EMIs remain sensitive to CPI inflation trajectories.",
        },
        {
            "title": "SEBI Investor Protection Reminder: Verify Registered Intermediaries & F&O Risk Disclosures",
            "source": "Wealth AI India Brief",
            "url": "https://www.sebi.gov.in/",
            "published_at": "Today",
            "summary": "Retail traders should evaluate post-tax, post-brokerage returns and maintain strict asset allocation discipline.",
        },
        {
            "title": "FY 2025-26 Tax Planning: Comparing New Regime ₹12L Rebate vs Old Regime Deductions",
            "source": "Wealth AI India Brief",
            "url": "https://www.incometax.gov.in/",
            "published_at": "Today",
            "summary": "Salaried taxpayers with moderate deductions often benefit from New Regime simplicity without 80C lock-ins.",
        },
    ]


def _fetch_raw_articles(limit: int = 16) -> Tuple[List[Dict[str, str]], List[str]]:
    raw_items: List[Dict[str, str]] = []
    sources_used: List[str] = []

    # 1) Optional NewsAPI if user provided NEWS_API_KEY
    settings = get_settings()
    if settings.news_api_key.strip():
        try:
            resp = httpx.get(
                "https://newsapi.org/v2/everything",
                params={
                    "q": "(NIFTY OR SENSEX OR RBI OR SEBI OR \"Indian stock market\")",
                    "language": "en",
                    "sortBy": "publishedAt",
                    "pageSize": 8,
                    "apiKey": settings.news_api_key.strip(),
                },
                timeout=7.0,
            )
            if resp.status_code == 200:
                sources_used.append("NewsAPI")
                for art in resp.json().get("articles", []):
                    if art.get("title") and art.get("url"):
                        raw_items.append(
                            {
                                "title": _clean_html(art["title"]),
                                "source": (art.get("source") or {}).get("name") or "NewsAPI",
                                "url": art["url"],
                                "published_at": art.get("publishedAt") or "Recent",
                                "summary": _clean_html(art.get("description") or "")[:280],
                            }
                        )
        except Exception as exc:
            logger.debug("NewsAPI fetch failed: %s", exc)

    # 2) Live Indian financial RSS feeds
    headers = {"User-Agent": "WealthAI-India/1.0 (+https://localhost)"}
    for source_name, feed_url in INDIAN_FINANCE_RSS_FEEDS:
        try:
            resp = httpx.get(feed_url, headers=headers, timeout=6.0, follow_redirects=True)
            if resp.status_code != 200:
                continue
            parsed = feedparser.parse(resp.text)
            if parsed.entries:
                sources_used.append(source_name)
                for entry in parsed.entries[:5]:
                    title = _clean_html(entry.get("title", ""))
                    link = entry.get("link", "")
                    if not title or not link:
                        continue
                    raw_items.append(
                        {
                            "title": title,
                            "source": source_name,
                            "url": link,
                            "published_at": entry.get("published", "Recent"),
                            "summary": _clean_html(entry.get("summary", entry.get("description", "")))[:280],
                        }
                    )
        except Exception as exc:
            logger.debug("RSS fetch failed for %s: %s", source_name, exc)

    # Deduplicate by normalized title
    seen = set()
    deduped: List[Dict[str, str]] = []
    for item in raw_items:
        key = item["title"].lower()[:70]
        if key not in seen:
            seen.add(key)
            deduped.append(item)

    if not deduped:
        deduped = _fallback_curated_articles()
        sources_used = ["Wealth AI Offline Briefs"]

    return deduped[:limit], sources_used


def get_indian_market_news(sector_filter: Optional[str] = None, force_refresh: bool = False) -> NewsFeedResponse:
    """Return sentiment-tagged Indian financial news with 10-minute cache."""
    global _news_cache
    now = time.time()
    expires_at, cached_feed = _news_cache

    if cached_feed is None or force_refresh or now > expires_at:
        raw_articles, sources_used = _fetch_raw_articles(limit=15)

        ai_tags_by_idx = {}
        ai_powered = False

        if gemini_service.is_configured and raw_articles:
            lines = [
                f"[{i}] {a['title']} — {a['summary'][:160]}"
                for i, a in enumerate(raw_articles)
            ]
            prompt = (
                "Analyze these Indian financial & market news headlines. For each index, assign sentiment "
                "(Bullish/Bearish/Neutral), Indian market sector, and one crisp sentence explaining "
                "what it means for an Indian retail investor.\n\n" + "\n".join(lines)
            )
            batch_result = gemini_service.generate_structured(
                prompt=prompt,
                response_schema=NewsBatchTagSchema,
                system_instruction="You are an Indian equity & personal finance market intelligence analyst.",
                temperature=0.1,
            )
            if batch_result and batch_result.items:
                ai_powered = True
                for item in batch_result.items:
                    ai_tags_by_idx[item.index] = item

        articles: List[NewsArticleOut] = []
        bull_count = 0
        bear_count = 0

        for idx, raw in enumerate(raw_articles):
            if idx in ai_tags_by_idx:
                tag = ai_tags_by_idx[idx]
                sentiment = tag.sentiment
                sector = tag.sector
                retail_impact = tag.retail_impact
            else:
                sentiment, sector, retail_impact = _heuristic_classify(raw["title"], raw["summary"])

            if sentiment == "Bullish":
                bull_count += 1
            elif sentiment == "Bearish":
                bear_count += 1

            art_id = hashlib.md5(f"{raw['title']}{raw['url']}".encode("utf-8")).hexdigest()[:12]
            articles.append(
                NewsArticleOut(
                    id=art_id,
                    title=raw["title"],
                    source=raw["source"],
                    url=raw["url"],
                    published_at=raw["published_at"],
                    summary=raw["summary"] or raw["title"],
                    sentiment=sentiment,  # type: ignore[arg-type]
                    sector=sector,
                    retail_impact=retail_impact,
                    ai_powered=ai_powered,
                )
            )

        if bull_count > bear_count + 1:
            mood = "Constructive"
        elif bear_count > bull_count + 1:
            mood = "Cautious"
        else:
            mood = "Mixed"

        cached_feed = NewsFeedResponse(
            articles=articles,
            market_mood=mood,  # type: ignore[arg-type]
            ai_powered=ai_powered,
            sources_used=sources_used,
        )
        _news_cache = (now + 600, cached_feed)

    if sector_filter and sector_filter.lower() != "all":
        filtered = [a for a in cached_feed.articles if a.sector.lower() == sector_filter.lower()]
        return NewsFeedResponse(
            articles=filtered,
            market_mood=cached_feed.market_mood,
            ai_powered=cached_feed.ai_powered,
            sources_used=cached_feed.sources_used,
        )

    return cached_feed
