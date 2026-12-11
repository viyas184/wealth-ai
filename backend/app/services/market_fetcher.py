"""NSE/BSE Market Data Fetcher using yfinance with curated Indian tickers & TTL cache."""

from __future__ import annotations

import logging
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import pandas as pd
import yfinance as yf

from app.schemas import IndexQuote, TickerSearchResult

logger = logging.getLogger(__name__)

# Curated directory of popular NSE/BSE stocks, Indian Index ETFs, and Benchmarks
INDIAN_TICKER_DIRECTORY: List[Dict[str, str]] = [
    {"symbol": "RELIANCE.NS", "name": "Reliance Industries Ltd", "sector": "Energy & Conglomerate", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "TCS.NS", "name": "Tata Consultancy Services Ltd", "sector": "IT Services", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "HDFCBANK.NS", "name": "HDFC Bank Ltd", "sector": "Banking & Finance", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "ICICIBANK.NS", "name": "ICICI Bank Ltd", "sector": "Banking & Finance", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "INFY.NS", "name": "Infosys Ltd", "sector": "IT Services", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "SBIN.NS", "name": "State Bank of India", "sector": "Banking & Finance", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "BHARTIARTL.NS", "name": "Bharti Airtel Ltd", "sector": "Telecom", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "ITC.NS", "name": "ITC Ltd", "sector": "FMCG", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "LT.NS", "name": "Larsen & Toubro Ltd", "sector": "Infrastructure & EPC", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "KOTAKBANK.NS", "name": "Kotak Mahindra Bank Ltd", "sector": "Banking & Finance", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "AXISBANK.NS", "name": "Axis Bank Ltd", "sector": "Banking & Finance", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "HINDUNILVR.NS", "name": "Hindustan Unilever Ltd", "sector": "FMCG", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "BAJFINANCE.NS", "name": "Bajaj Finance Ltd", "sector": "NBFC & Finance", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "MARUTI.NS", "name": "Maruti Suzuki India Ltd", "sector": "Automobile", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "TATAMOTORS.NS", "name": "Tata Motors Ltd", "sector": "Automobile", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "SUNPHARMA.NS", "name": "Sun Pharmaceutical Industries", "sector": "Pharma & Healthcare", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "TITAN.NS", "name": "Titan Company Ltd", "sector": "Consumer Discretionary", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "NTPC.NS", "name": "NTPC Ltd", "sector": "Power & Utilities", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "WIPRO.NS", "name": "Wipro Ltd", "sector": "IT Services", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "HCLTECH.NS", "name": "HCL Technologies Ltd", "sector": "IT Services", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "ZOMATO.NS", "name": "Eternal (Zomato) Ltd", "sector": "Consumer Tech", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "TRENT.NS", "name": "Trent Ltd", "sector": "Retail", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "HAL.NS", "name": "Hindustan Aeronautics Ltd", "sector": "Aerospace & Defence", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "BEL.NS", "name": "Bharat Electronics Ltd", "sector": "Aerospace & Defence", "asset_type": "equity", "exchange": "NSE"},
    {"symbol": "NIFTYBEES.NS", "name": "Nippon India ETF Nifty 50 BeES", "sector": "Index ETF", "asset_type": "etf", "exchange": "NSE"},
    {"symbol": "JUNIORBEES.NS", "name": "Nippon India ETF Nifty Next 50", "sector": "Index ETF", "asset_type": "etf", "exchange": "NSE"},
    {"symbol": "BANKBEES.NS", "name": "Nippon India ETF Bank BeES", "sector": "Sector ETF", "asset_type": "etf", "exchange": "NSE"},
    {"symbol": "GOLDBEES.NS", "name": "Nippon India ETF Gold BeES", "sector": "Gold ETF", "asset_type": "etf", "exchange": "NSE"},
    {"symbol": "LIQUIDBEES.NS", "name": "Nippon India ETF Liquid BeES", "sector": "Liquid Debt ETF", "asset_type": "etf", "exchange": "NSE"},
    {"symbol": "MON100.NS", "name": "Motilal Oswal Nasdaq 100 ETF", "sector": "International ETF", "asset_type": "etf", "exchange": "NSE"},
    {"symbol": "RELIANCE.BO", "name": "Reliance Industries Ltd (BSE)", "sector": "Energy & Conglomerate", "asset_type": "equity", "exchange": "BSE"},
    {"symbol": "TCS.BO", "name": "Tata Consultancy Services (BSE)", "sector": "IT Services", "asset_type": "equity", "exchange": "BSE"},
    {"symbol": "^NSEI", "name": "NIFTY 50 Index", "sector": "Benchmark Index", "asset_type": "index", "exchange": "NSE"},
    {"symbol": "^BSESN", "name": "BSE SENSEX Index", "sector": "Benchmark Index", "asset_type": "index", "exchange": "BSE"},
    {"symbol": "^NSEBANK", "name": "NIFTY Bank Index", "sector": "Benchmark Index", "asset_type": "index", "exchange": "NSE"},
]

INDIAN_BENCHMARKS = [
    ("^NSEI", "NIFTY 50", 24650.0),
    ("^BSESN", "SENSEX", 81200.0),
    ("^NSEBANK", "BANK NIFTY", 52800.0),
    ("^INDIAVIX", "INDIA VIX", 14.2),
    ("GOLDBEES.NS", "GOLD ETF", 68.5),
]

_DIRECTORY_BY_SYMBOL = {item["symbol"].upper(): item for item in INDIAN_TICKER_DIRECTORY}


class _TTLCache:
    def __init__(self) -> None:
        self._store: Dict[str, Tuple[float, Any]] = {}

    def get(self, key: str) -> Optional[Any]:
        entry = self._store.get(key)
        if not entry:
            return None
        expires_at, val = entry
        if time.time() > expires_at:
            self._store.pop(key, None)
            return None
        return val

    def set(self, key: str, value: Any, ttl_seconds: int = 300) -> None:
        self._store[key] = (time.time() + ttl_seconds, value)


_cache = _TTLCache()


def normalize_indian_symbol(raw_symbol: str) -> str:
    """Normalize ticker to NSE (.NS) by default unless BSE (.BO) or index (^...) is given."""
    sym = raw_symbol.strip().upper()
    if not sym:
        return "RELIANCE.NS"
    if sym.startswith("^") or sym.endswith(".NS") or sym.endswith(".BO") or sym.endswith("=X"):
        return sym
    return f"{sym}.NS"


def search_indian_tickers(query: str, limit: int = 12) -> List[TickerSearchResult]:
    q = query.strip().upper()
    if not q:
        return [TickerSearchResult(**item) for item in INDIAN_TICKER_DIRECTORY[:limit]]

    matches = []
    for item in INDIAN_TICKER_DIRECTORY:
        if q in item["symbol"].upper() or q in item["name"].upper() or q in item["sector"].upper():
            matches.append(TickerSearchResult(**item))

    if not matches:
        normalized = normalize_indian_symbol(q)
        exchange = "BSE" if normalized.endswith(".BO") else "NSE"
        matches.append(
            TickerSearchResult(
                symbol=normalized,
                name=f"{normalized} ({exchange} Custom Ticker)",
                sector="Indian Market",
                asset_type="equity",
                exchange=exchange,
            )
        )
    return matches[:limit]


def _synthetic_ohlcv(symbol: str, period: str = "1y", base_price: float = 1250.0) -> pd.DataFrame:
    """Deterministic fallback OHLCV generator if Yahoo Finance is temporarily unreachable."""
    days_map = {"3mo": 65, "6mo": 130, "1y": 252, "2y": 504}
    n_days = days_map.get(period, 252)
    seed = abs(hash(symbol)) % (2**31 - 1)
    rng = np.random.default_rng(seed)

    dates = pd.bdate_range(end=datetime.now().date(), periods=n_days)
    returns = rng.normal(loc=0.0005, scale=0.014, size=n_days)
    prices = base_price * np.exp(np.cumsum(returns))

    highs = prices * (1.0 + rng.uniform(0.002, 0.018, size=n_days))
    lows = prices * (1.0 - rng.uniform(0.002, 0.018, size=n_days))
    opens = np.roll(prices, 1)
    opens[0] = prices[0]
    volumes = rng.integers(300_000, 6_500_000, size=n_days)

    return pd.DataFrame(
        {"Open": opens, "High": highs, "Low": lows, "Close": prices, "Volume": volumes},
        index=dates,
    )


def fetch_historical_ohlcv(symbol: str, period: str = "1y") -> Tuple[pd.DataFrame, Dict[str, Any], bool]:
    """Fetch OHLCV history and ticker metadata via yfinance with TTL cache."""
    norm_symbol = normalize_indian_symbol(symbol)
    cache_key = f"hist:{norm_symbol}:{period}"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    meta = _DIRECTORY_BY_SYMBOL.get(
        norm_symbol,
        {
            "symbol": norm_symbol,
            "name": norm_symbol,
            "sector": "Indian Equities",
            "asset_type": "equity",
            "exchange": "BSE" if norm_symbol.endswith(".BO") else "NSE",
        },
    ).copy()

    try:
        ticker = yf.Ticker(norm_symbol)
        hist = ticker.history(period=period, interval="1d", auto_adjust=True)
        if hist is not None and not hist.empty and len(hist) >= 10:
            # Enrich lightweight metadata safely without blocking on slow endpoints
            try:
                fast_info = ticker.fast_info
                if fast_info:
                    meta["market_cap"] = getattr(fast_info, "market_cap", None)
                    meta["fifty_two_week_high"] = getattr(fast_info, "year_high", None)
                    meta["fifty_two_week_low"] = getattr(fast_info, "year_low", None)
                    meta["currency"] = getattr(fast_info, "currency", "INR") or "INR"
            except Exception:
                meta["currency"] = "INR"

            try:
                info = ticker.info or {}
                meta["name"] = info.get("longName") or info.get("shortName") or meta["name"]
                meta["sector"] = info.get("sector") or meta["sector"]
                meta["pe_ratio"] = info.get("trailingPE")
                if not meta.get("market_cap"):
                    meta["market_cap"] = info.get("marketCap")
            except Exception:
                pass

            result = (hist, meta, True)
            _cache.set(cache_key, result, ttl_seconds=600)
            return result
    except Exception as exc:
        logger.warning("yfinance history fetch failed for %s: %s", norm_symbol, exc)

    # Graceful offline fallback
    fallback_df = _synthetic_ohlcv(norm_symbol, period=period)
    meta.setdefault("currency", "INR")
    meta["fifty_two_week_high"] = round(float(fallback_df["High"].max()), 2)
    meta["fifty_two_week_low"] = round(float(fallback_df["Low"].min()), 2)
    result = (fallback_df, meta, False)
    _cache.set(cache_key, result, ttl_seconds=120)
    return result


def fetch_quick_quote(symbol: str) -> Tuple[Optional[float], Optional[float], bool]:
    """Return (latest_price, change_pct, is_live) for watchlist/index strips."""
    norm_symbol = normalize_indian_symbol(symbol)
    cache_key = f"quote:{norm_symbol}"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    try:
        hist = yf.Ticker(norm_symbol).history(period="5d", interval="1d", auto_adjust=True)
        if hist is not None and not hist.empty:
            closes = hist["Close"].dropna()
            if len(closes) >= 2:
                latest = float(closes.iloc[-1])
                prev = float(closes.iloc[-2])
                chg_pct = ((latest - prev) / prev) * 100.0 if prev else 0.0
                res = (round(latest, 2), round(chg_pct, 2), True)
                _cache.set(cache_key, res, ttl_seconds=300)
                return res
            if len(closes) == 1:
                res = (round(float(closes.iloc[-1]), 2), 0.0, True)
                _cache.set(cache_key, res, ttl_seconds=300)
                return res
    except Exception as exc:
        logger.debug("Quick quote failed for %s: %s", norm_symbol, exc)

    return (None, None, False)


def fetch_indian_indices() -> List[IndexQuote]:
    """Fetch major Indian market benchmarks (NIFTY 50, SENSEX, BANK NIFTY, INDIA VIX, Gold ETF)."""
    cache_key = "indian_indices"
    cached = _cache.get(cache_key)
    if cached is not None:
        return cached

    quotes: List[IndexQuote] = []
    for sym, label, fallback_val in INDIAN_BENCHMARKS:
        try:
            hist = yf.Ticker(sym).history(period="5d", interval="1d", auto_adjust=True)
            closes = hist["Close"].dropna() if hist is not None and not hist.empty else pd.Series(dtype=float)
            if len(closes) >= 2:
                latest = float(closes.iloc[-1])
                prev = float(closes.iloc[-2])
                diff = latest - prev
                pct = (diff / prev) * 100.0 if prev else 0.0
                quotes.append(
                    IndexQuote(
                        symbol=sym,
                        name=label,
                        price=round(latest, 2),
                        change=round(diff, 2),
                        change_pct=round(pct, 2),
                        currency="PTS" if sym.startswith("^") else "INR",
                        is_live=True,
                    )
                )
                continue
        except Exception as exc:
            logger.debug("Benchmark fetch failed for %s: %s", sym, exc)

        # Deterministic offline placeholder
        quotes.append(
            IndexQuote(
                symbol=sym,
                name=label,
                price=fallback_val,
                change=0.0,
                change_pct=0.0,
                currency="PTS" if sym.startswith("^") else "INR",
                is_live=False,
            )
        )

    _cache.set(cache_key, quotes, ttl_seconds=300)
    return quotes
