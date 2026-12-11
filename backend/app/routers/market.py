"""NSE/BSE Market Data, Quantitative Technicals/Forecasting & Watchlist endpoints."""

from __future__ import annotations

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import WatchlistItem, get_db
from app.schemas import (
    IndexQuote,
    MarketAISynthesisSchema,
    StockAnalysisResponse,
    TickerSearchResult,
    WatchlistItemCreate,
    WatchlistItemOut,
)
from app.services.gemini_client import gemini_service
from app.services.market_fetcher import (
    fetch_historical_ohlcv,
    fetch_indian_indices,
    fetch_quick_quote,
    normalize_indian_symbol,
    search_indian_tickers,
)
from app.services.quant_engine import compute_technical_indicators_and_forecast

router = APIRouter(prefix="/market", tags=["Market & Quant Lab"])


@router.get("/indices", response_model=List[IndexQuote])
def get_indian_indices():
    return fetch_indian_indices()


@router.get("/search", response_model=List[TickerSearchResult])
def search_tickers(q: str = Query(default="", max_length=60), limit: int = Query(default=12, ge=1, le=30)):
    return search_indian_tickers(q, limit=limit)


@router.get("/analysis/{symbol}", response_model=StockAnalysisResponse)
def get_stock_quant_analysis(
    symbol: str,
    period: str = Query(default="1y", pattern="^(3mo|6mo|1y|2y)$"),
    include_ai: bool = Query(default=True),
):
    norm_symbol = normalize_indian_symbol(symbol)
    hist_df, meta, is_live = fetch_historical_ohlcv(norm_symbol, period=period)

    # Fetch NIFTY 50 benchmark for Beta computation unless symbol is NIFTY itself
    bench_close = None
    if norm_symbol != "^NSEI":
        try:
            bench_df, _, _ = fetch_historical_ohlcv("^NSEI", period=period)
            if bench_df is not None and not bench_df.empty:
                bench_close = bench_df["Close"]
        except Exception:
            bench_close = None

    history_points, forecast_points, metrics = compute_technical_indicators_and_forecast(
        df=hist_df,
        benchmark_close=bench_close,
        forecast_days=30,
    )

    latest_price = history_points[-1].close
    prev_price = history_points[-2].close if len(history_points) >= 2 else latest_price
    change = round(latest_price - prev_price, 2)
    change_pct = round((change / prev_price) * 100.0, 2) if prev_price else 0.0

    ai_synthesis = None
    ai_powered = False
    if include_ai and gemini_service.is_configured:
        prompt = (
            f"Provide a crisp quantitative & technical brief for Indian market ticker {norm_symbol} ({meta.get('name')}, "
            f"Sector: {meta.get('sector')}).\n"
            f"Latest Price: ₹{latest_price} ({change_pct:+.2f}% today)\n"
            f"Trend Signal: {metrics.trend_signal} | RSI(14): {metrics.rsi_14_latest}\n"
            f"Annualized Return: {metrics.annualized_return_pct}% | Volatility: {metrics.annualized_volatility_pct}%\n"
            f"Sharpe Ratio (vs 7% India G-Sec): {metrics.sharpe_ratio} | Max Drawdown: {metrics.max_drawdown_pct}%\n"
            f"Beta vs NIFTY 50: {metrics.beta_vs_nifty} | 30-day Statistical Forecast Delta: {metrics.forecast_30d_return_pct:+.2f}%\n"
            "Keep the analysis educational, highlight risk management, and include an Indian investor context note (no buy/sell guarantee)."
        )
        ai_synthesis = gemini_service.generate_structured(
            prompt=prompt,
            response_schema=MarketAISynthesisSchema,
            system_instruction="You are a quantitative NSE/BSE market strategist giving educational risk-aware technical synthesis.",
            temperature=0.2,
        )
        ai_powered = ai_synthesis is not None

    if ai_synthesis is None:
        rsi_txt = f"{metrics.rsi_14_latest:.1f}" if metrics.rsi_14_latest is not None else "N/A"
        ai_synthesis = MarketAISynthesisSchema(
            headline_view=f"{metrics.trend_signal} technical posture with {metrics.forecast_30d_return_pct:+.1f}% 30-day statistical drift",
            technical_summary=(
                f"{meta.get('name', norm_symbol)} shows {metrics.annualized_volatility_pct:.1f}% annualized volatility, "
                f"Sharpe ratio of {metrics.sharpe_ratio:.2f} (vs 7% India G-Sec), and RSI(14) at {rsi_txt}. "
                f"The {metrics.forecast_model} projects a {metrics.forecast_30d_return_pct:+.2f}% drift over 30 trading sessions."
            ),
            risk_watchouts=[
                f"Historical max drawdown observed over this window: {metrics.max_drawdown_pct:.1f}%.",
                "Statistical price projections reflect past trend/volatility regimes and cannot anticipate earnings shocks or RBI/FII macro events.",
            ],
            indian_investor_note=(
                "Consider staggered accumulation (SIP/tranches) and factor in 20% STCG (<1 yr) vs 12.5% LTCG (>1 yr, ₹1.25L exemption) before rebalancing."
            ),
        )

    return StockAnalysisResponse(
        symbol=norm_symbol,
        name=str(meta.get("name", norm_symbol)),
        sector=str(meta.get("sector", "Indian Equities")),
        exchange=str(meta.get("exchange", "BSE" if norm_symbol.endswith(".BO") else "NSE")),
        currency=str(meta.get("currency", "INR")),
        latest_price=latest_price,
        change=change,
        change_pct=change_pct,
        market_cap_inr=meta.get("market_cap"),
        pe_ratio=round(float(meta["pe_ratio"]), 2) if meta.get("pe_ratio") else None,
        fifty_two_week_high=round(float(meta["fifty_two_week_high"]), 2) if meta.get("fifty_two_week_high") else None,
        fifty_two_week_low=round(float(meta["fifty_two_week_low"]), 2) if meta.get("fifty_two_week_low") else None,
        period=period,
        is_live_data=is_live,
        history=history_points,
        forecast=forecast_points,
        metrics=metrics,
        ai_synthesis=ai_synthesis,
        ai_powered=ai_powered,
    )


@router.get("/watchlist", response_model=List[WatchlistItemOut])
def list_watchlist(with_quotes: bool = Query(default=True), db: Session = Depends(get_db)):
    rows = db.query(WatchlistItem).order_by(WatchlistItem.id.asc()).all()
    results: List[WatchlistItemOut] = []
    for row in rows:
        cur_price, chg_pct = (None, None)
        if with_quotes:
            cur_price, chg_pct, _ = fetch_quick_quote(row.symbol)

        pnl_inr = None
        pnl_pct = None
        if cur_price is not None and row.avg_buy_price and row.avg_buy_price > 0:
            pnl_pct = round(((cur_price - row.avg_buy_price) / row.avg_buy_price) * 100.0, 2)
            if row.quantity:
                pnl_inr = round((cur_price - row.avg_buy_price) * row.quantity, 2)

        results.append(
            WatchlistItemOut(
                id=row.id,
                symbol=row.symbol,
                name=row.name,
                asset_type=row.asset_type,
                sector=row.sector,
                avg_buy_price=row.avg_buy_price,
                quantity=row.quantity,
                notes=row.notes,
                current_price=cur_price,
                change_pct=chg_pct,
                pnl_inr=pnl_inr,
                pnl_pct=pnl_pct,
            )
        )
    return results


@router.post("/watchlist", response_model=WatchlistItemOut, status_code=status.HTTP_201_CREATED)
def add_watchlist_item(payload: WatchlistItemCreate, db: Session = Depends(get_db)):
    norm_symbol = normalize_indian_symbol(payload.symbol)
    existing = db.query(WatchlistItem).filter(WatchlistItem.symbol == norm_symbol).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"{norm_symbol} is already in your watchlist.")

    matches = search_indian_tickers(norm_symbol, limit=1)
    default_name = matches[0].name if matches else norm_symbol
    default_sector = matches[0].sector if matches else payload.sector

    item = WatchlistItem(
        symbol=norm_symbol,
        name=(payload.name or default_name).strip(),
        asset_type=payload.asset_type,
        sector=payload.sector if payload.sector != "Diversified" else default_sector,
        avg_buy_price=payload.avg_buy_price,
        quantity=payload.quantity,
        notes=payload.notes,
    )
    db.add(item)
    db.commit()
    db.refresh(item)

    cur_price, chg_pct, _ = fetch_quick_quote(item.symbol)
    pnl_inr = None
    pnl_pct = None
    if cur_price is not None and item.avg_buy_price and item.avg_buy_price > 0:
        pnl_pct = round(((cur_price - item.avg_buy_price) / item.avg_buy_price) * 100.0, 2)
        if item.quantity:
            pnl_inr = round((cur_price - item.avg_buy_price) * item.quantity, 2)

    return WatchlistItemOut(
        id=item.id,
        symbol=item.symbol,
        name=item.name,
        asset_type=item.asset_type,
        sector=item.sector,
        avg_buy_price=item.avg_buy_price,
        quantity=item.quantity,
        notes=item.notes,
        current_price=cur_price,
        change_pct=chg_pct,
        pnl_inr=pnl_inr,
        pnl_pct=pnl_pct,
    )


@router.delete("/watchlist/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_watchlist_item(item_id: int, db: Session = Depends(get_db)):
    row = db.query(WatchlistItem).filter(WatchlistItem.id == item_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Watchlist item not found")
    db.delete(row)
    db.commit()
    return None
