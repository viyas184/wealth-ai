"""Quantitative Finance & Indian Personal Finance Rule Engine.

Covers:
- Indian 50/30/20 budgeting, emergency fund, term & health insurance thumb rules
- FY 2025-26 (AY 2026-27) Indian New vs Old Tax Regime comparator
- Step-Up SIP & inflation-adjusted corpus projector with Indian LTCG awareness
- NSE/BSE technical indicators (SMA, EMA, RSI, MACD, Bollinger Bands)
- Risk analytics (Volatility, Sharpe Ratio vs 7% India G-Sec, Max Drawdown, Beta vs NIFTY 50)
- 30-trading-day statistical trend forecast (Holt-Winters Exponential Smoothing + Ridge blend)
"""

from __future__ import annotations

import math
from datetime import timedelta
from typing import List, Optional, Tuple

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge
from statsmodels.tsa.holtwinters import Holt

from app.database import BudgetItem, BudgetProfile
from app.schemas import (
    BudgetAllocationSummary,
    ForecastPoint,
    OHLCVIndicatorPoint,
    QuantRiskMetrics,
    SipProjectionRequest,
    SipProjectionResponse,
    SipYearPoint,
    TaxCompareRequest,
    TaxComparisonResponse,
    TaxRegimeBreakdown,
    ThumbRuleCheck,
)

INDIA_RISK_FREE_RATE = 0.07  # ~7.0% India 10Y G-Sec yield benchmark


# ==============================================================================
# 1. Indian Budget Health & Personal Finance Thumb Rules
# ==============================================================================


def compute_budget_allocation(
    profile: BudgetProfile,
    items: List[BudgetItem],
) -> BudgetAllocationSummary:
    income = max(float(profile.monthly_take_home), 1.0)

    needs_total = sum(i.monthly_amount for i in items if i.category == "needs")
    wants_total = sum(i.monthly_amount for i in items if i.category == "wants")
    savings_total = sum(i.monthly_amount for i in items if i.category == "savings")
    emi_total = sum(i.monthly_amount for i in items if i.category == "emi")
    insurance_total = sum(i.monthly_amount for i in items if i.category == "insurance")

    total_allocated = needs_total + wants_total + savings_total + emi_total + insurance_total
    unallocated_surplus = income - total_allocated

    essential_outflow = needs_total + emi_total + insurance_total
    needs_pct = round((essential_outflow / income) * 100.0, 1)
    wants_pct = round((wants_total / income) * 100.0, 1)
    savings_pct = round(((savings_total + max(unallocated_surplus, 0.0)) / income) * 100.0, 1)
    emi_pct = round((emi_total / income) * 100.0, 1)

    # Composite 0-100 Wealth Health Score
    score = 0.0
    # 1) Savings rate (up to 30 pts — 30%+ savings gets full credit)
    score += min(30.0, (savings_pct / 30.0) * 30.0)
    # 2) Needs discipline (up to 20 pts — <=50% essential gets full credit)
    score += 20.0 if needs_pct <= 50.0 else max(0.0, 20.0 - (needs_pct - 50.0) * 0.8)
    # 3) EMI burden (up to 15 pts — <=20% gets full credit, >40% gets 0)
    score += 15.0 if emi_pct <= 20.0 else max(0.0, 15.0 - (emi_pct - 20.0) * 0.75)
    # 4) Emergency fund coverage (up to 15 pts — >=6 months essential)
    monthly_essential = max(essential_outflow, income * 0.45)
    ef_months = profile.emergency_fund_balance / monthly_essential
    score += min(15.0, (ef_months / 6.0) * 15.0)
    # 5) Term insurance coverage (up to 10 pts)
    target_term = profile.annual_gross_income * 15.0 if profile.dependents > 0 else 0.0
    if target_term == 0:
        score += 10.0
    else:
        score += min(10.0, (profile.term_insurance_cover / target_term) * 10.0)
    # 6) Health insurance coverage (up to 10 pts)
    target_health = 1000000.0 if profile.city_tier == "metro" else 500000.0
    score += min(10.0, (profile.health_insurance_cover / target_health) * 10.0)

    health_score = int(round(max(0.0, min(100.0, score))))
    if health_score >= 85:
        grade = "A+ (Wealth Builder)"
    elif health_score >= 72:
        grade = "A (Strong Foundation)"
    elif health_score >= 58:
        grade = "B (Needs Tuning)"
    else:
        grade = "C (Action Needed)"

    return BudgetAllocationSummary(
        monthly_income=round(income, 2),
        needs_total=round(needs_total, 2),
        wants_total=round(wants_total, 2),
        savings_total=round(savings_total, 2),
        emi_total=round(emi_total, 2),
        insurance_total=round(insurance_total, 2),
        total_allocated=round(total_allocated, 2),
        unallocated_surplus=round(unallocated_surplus, 2),
        needs_pct=needs_pct,
        wants_pct=wants_pct,
        savings_pct=savings_pct,
        emi_pct=emi_pct,
        health_score=health_score,
        health_grade=grade,
    )


def evaluate_indian_thumb_rules(
    profile: BudgetProfile,
    allocation: BudgetAllocationSummary,
) -> List[ThumbRuleCheck]:
    """Evaluate Indian personal finance safety-net and allocation thumb rules."""
    checks: List[ThumbRuleCheck] = []

    monthly_essential = max(
        allocation.needs_total + allocation.emi_total + allocation.insurance_total,
        allocation.monthly_income * 0.45,
    )
    ef_months = round(profile.emergency_fund_balance / monthly_essential, 1)
    ef_target_months = 6.0
    ef_status = "healthy" if ef_months >= 6.0 else ("warning" if ef_months >= 3.0 else "critical")
    ef_gap = max(0.0, ef_target_months * monthly_essential - profile.emergency_fund_balance)
    checks.append(
        ThumbRuleCheck(
            id="emergency_fund",
            title="Emergency Fund (6 Months Essentials)",
            status=ef_status,
            current_value=ef_months,
            target_value=ef_target_months,
            unit="months",
            summary=f"Covers {ef_months:.1f} months of essential outflows (Target: 6–12 months in Sweep FD / Liquid Mutual Fund).",
            recommendation=(
                "Solid liquidity buffer! Park excess beyond 6 months in Arbitrage or Short-Duration Debt funds."
                if ef_status == "healthy"
                else f"Build an additional ₹{ef_gap:,.0f} in a Liquid Fund / High-Yield Sweep FD before taking aggressive equity bets."
            ),
        )
    )

    # Term Life Insurance (15x annual income when dependents > 0)
    target_term = profile.annual_gross_income * 15.0 if profile.dependents > 0 else 0.0
    if profile.dependents > 0:
        term_ratio = profile.term_insurance_cover / max(target_term, 1.0)
        term_status = "healthy" if term_ratio >= 0.95 else ("warning" if term_ratio >= 0.5 else "critical")
        term_gap = max(0.0, target_term - profile.term_insurance_cover)
        term_summary = (
            f"₹{profile.term_insurance_cover / 1e7:.2f} Cr cover vs ₹{target_term / 1e7:.2f} Cr recommended (15x annual income for {profile.dependents} dependent(s))."
        )
        term_rec = (
            "Pure term cover meets Indian thumb-rule protection standards. Avoid mixing insurance with ULIP/Endowment plans."
            if term_status == "healthy"
            else f"Consider bridging the ₹{term_gap / 1e5:.1f} L protection gap with a pure level-term plan (no return-of-premium riders)."
        )
    else:
        term_status = "healthy"
        term_summary = "No financial dependents listed — pure term life insurance is optional right now."
        term_rec = "Re-evaluate for a 15x–20x pure term cover once you have dependents or major co-signed liabilities."

    checks.append(
        ThumbRuleCheck(
            id="term_insurance",
            title="Pure Term Life Cover (15x Annual Income)",
            status=term_status,
            current_value=profile.term_insurance_cover,
            target_value=target_term,
            unit="INR",
            summary=term_summary,
            recommendation=term_rec,
        )
    )

    # Personal Health Insurance (outside employer corporate cover)
    target_health = 1000000.0 if profile.city_tier == "metro" else 500000.0
    health_status = (
        "healthy"
        if profile.health_insurance_cover >= target_health
        else ("warning" if profile.health_insurance_cover >= target_health * 0.5 else "critical")
    )
    city_label = "Metro (Tier-1)" if profile.city_tier == "metro" else "Non-Metro"
    checks.append(
        ThumbRuleCheck(
            id="health_insurance",
            title=f"Personal Health Cover ({city_label})",
            status=health_status,
            current_value=profile.health_insurance_cover,
            target_value=target_health,
            unit="INR",
            summary=f"₹{profile.health_insurance_cover / 1e5:.1f} L personal cover vs ₹{target_health / 1e5:.0f} L baseline (never rely solely on corporate Mediclaim).",
            recommendation=(
                "Adequate base cover. Consider a low-cost ₹25L–₹50L Super Top-Up to hedge medical inflation (~12–14% in India)."
                if health_status == "healthy"
                else f"Upgrade personal base cover + Super Top-Up to at least ₹{target_health / 1e5:.0f} L with zero room-rent capping."
            ),
        )
    )

    # Savings / SIP Rate (Target >= 25-30% for Indian wealth creation)
    sav_status = (
        "healthy"
        if allocation.savings_pct >= 25.0
        else ("warning" if allocation.savings_pct >= 15.0 else "critical")
    )
    checks.append(
        ThumbRuleCheck(
            id="savings_rate",
            title="Monthly Investment & Savings Rate",
            status=sav_status,
            current_value=allocation.savings_pct,
            target_value=30.0,
            unit="percent",
            summary=f"Saving/investing {allocation.savings_pct:.1f}% of monthly take-home (Indian wealth benchmark: 25%–30%+).",
            recommendation=(
                "Strong SIP discipline! Automate a 10% annual Step-Up SIP aligned with salary appraisals."
                if sav_status == "healthy"
                else "Trim discretionary Wants below 25% and automate SIPs on salary credit day (Pay Yourself First)."
            ),
        )
    )

    # EMI Burden (Target <= 30%)
    emi_status = (
        "healthy"
        if allocation.emi_pct <= 25.0
        else ("warning" if allocation.emi_pct <= 35.0 else "critical")
    )
    checks.append(
        ThumbRuleCheck(
            id="emi_ratio",
            title="Debt / EMI-to-Income Ratio",
            status=emi_status,
            current_value=allocation.emi_pct,
            target_value=30.0,
            unit="percent",
            summary=f"EMIs consume {allocation.emi_pct:.1f}% of net monthly income (Safe ceiling: ≤30%).",
            recommendation=(
                "Debt load is well within prudent limits."
                if emi_status == "healthy"
                else "Prioritize prepaying high-interest personal loans / credit cards (>12% APR) using the avalanche method."
            ),
        )
    )

    return checks


# ==============================================================================
# 2. Indian Income Tax Comparator (FY 2025-26 / AY 2026-27)
# ==============================================================================


def _calc_slab_tax(taxable_income: float, slabs: List[Tuple[float, float]]) -> float:
    """Compute progressive income tax across ordered (upper_bound, rate) slabs."""
    tax = 0.0
    prev_limit = 0.0
    for upper, rate in slabs:
        if taxable_income <= prev_limit:
            break
        band = min(taxable_income, upper) - prev_limit
        tax += band * rate
        prev_limit = upper
    return max(0.0, tax)


def compare_indian_tax_regimes(req: TaxCompareRequest) -> TaxComparisonResponse:
    """Compare India FY 2025-26 (Union Budget 2025) New vs Old Income Tax Regimes."""
    gross = float(req.annual_gross_income)

    # --- NEW REGIME (FY 2025-26 / AY 2026-27) ---
    # Standard deduction: ₹75,000 for salaried individuals
    # Slabs: 0-4L: 0%, 4-8L: 5%, 8-12L: 10%, 12-16L: 15%, 16-20L: 20%, 20-24L: 25%, >24L: 30%
    # Sec 87A Rebate: Full rebate up to ₹12,00,000 taxable income (with marginal relief just above ₹12L)
    new_std_ded = min(75000.0, gross)
    new_taxable = max(0.0, gross - new_std_ded)
    new_slabs = [
        (400000.0, 0.00),
        (800000.0, 0.05),
        (1200000.0, 0.10),
        (1600000.0, 0.15),
        (2000000.0, 0.20),
        (2400000.0, 0.25),
        (float("inf"), 0.30),
    ]
    new_base_tax = _calc_slab_tax(new_taxable, new_slabs)
    if new_taxable <= 1200000.0:
        new_rebate = new_base_tax
    else:
        # Marginal relief if tax exceeds income above ₹12,00,000
        excess_income = new_taxable - 1200000.0
        new_rebate = max(0.0, new_base_tax - excess_income) if new_base_tax > excess_income else 0.0

    new_tax_after_rebate = max(0.0, new_base_tax - new_rebate)
    new_cess = new_tax_after_rebate * 0.04
    new_total = new_tax_after_rebate + new_cess

    new_breakdown = TaxRegimeBreakdown(
        regime="new",
        gross_income=round(gross, 2),
        standard_deduction=round(new_std_ded, 2),
        total_deductions=round(new_std_ded, 2),
        taxable_income=round(new_taxable, 2),
        base_tax=round(new_base_tax, 2),
        rebate_87a=round(new_rebate, 2),
        cess_4pct=round(new_cess, 2),
        total_tax=round(new_total, 2),
        effective_tax_rate=round((new_total / max(gross, 1.0)) * 100.0, 2),
        monthly_tax_outgo=round(new_total / 12.0, 2),
    )

    # --- OLD REGIME ---
    # Standard deduction: ₹50,000; 80C max ₹1.5L; 80D self max ₹25k;
    # 80D parents max ₹50k (senior) / ₹25k (non-senior); 80CCD(1B) max ₹50k; Sec 24(b) max ₹2L
    old_std_ded = min(50000.0, gross)
    capped_80c = min(req.deduction_80c, 150000.0)
    capped_80d_self = min(req.deduction_80d_self, 25000.0)
    capped_80d_parents = min(req.deduction_80d_parents, 50000.0 if req.parents_senior_citizen else 25000.0)
    capped_nps = min(req.deduction_80ccd_1b, 50000.0)
    capped_24b = min(req.home_loan_interest_24b, 200000.0)
    hra = max(0.0, req.hra_exemption)

    old_total_ded = old_std_ded + capped_80c + capped_80d_self + capped_80d_parents + capped_nps + hra + capped_24b
    old_taxable = max(0.0, gross - old_total_ded)

    old_slabs = [
        (250000.0, 0.00),
        (500000.0, 0.05),
        (1000000.0, 0.20),
        (float("inf"), 0.30),
    ]
    old_base_tax = _calc_slab_tax(old_taxable, old_slabs)
    old_rebate = min(old_base_tax, 12500.0) if old_taxable <= 500000.0 else 0.0
    old_tax_after_rebate = max(0.0, old_base_tax - old_rebate)
    old_cess = old_tax_after_rebate * 0.04
    old_total = old_tax_after_rebate + old_cess

    old_breakdown = TaxRegimeBreakdown(
        regime="old",
        gross_income=round(gross, 2),
        standard_deduction=round(old_std_ded, 2),
        total_deductions=round(old_total_ded, 2),
        taxable_income=round(old_taxable, 2),
        base_tax=round(old_base_tax, 2),
        rebate_87a=round(old_rebate, 2),
        cess_4pct=round(old_cess, 2),
        total_tax=round(old_total, 2),
        effective_tax_rate=round((old_total / max(gross, 1.0)) * 100.0, 2),
        monthly_tax_outgo=round(old_total / 12.0, 2),
    )

    if new_total <= old_total:
        recommended = "new"
        savings = round(old_total - new_total, 2)
        explanation = (
            f"The FY 2025-26 New Tax Regime saves ₹{savings:,.0f}/year with zero lock-in requirements "
            f"(₹75,000 standard deduction + wider slabs + ₹12L Sec 87A rebate)."
        )
    else:
        recommended = "old"
        savings = round(new_total - old_total, 2)
        explanation = (
            f"The Old Tax Regime saves ₹{savings:,.0f}/year because your combined deductions "
            f"(₹{old_total_ded:,.0f} across 80C, 80D, NPS, HRA & Home Loan) cross the breakeven threshold."
        )

    return TaxComparisonResponse(
        new_regime=new_breakdown,
        old_regime=old_breakdown,
        recommended_regime=recommended,
        annual_tax_savings=savings,
        explanation=explanation,
    )


# ==============================================================================
# 3. Step-Up SIP & Inflation-Adjusted Wealth Projector
# ==============================================================================


def calculate_sip_projection(req: SipProjectionRequest) -> SipProjectionResponse:
    """Compute monthly-compounded Step-Up SIP growth with real INR & Indian LTCG estimate."""
    monthly_rate = (req.expected_return_pct / 100.0) / 12.0
    inflation_rate = req.inflation_pct / 100.0
    step_up_rate = req.annual_step_up_pct / 100.0

    corpus = float(req.initial_lumpsum)
    invested = float(req.initial_lumpsum)
    current_sip = float(req.monthly_sip)
    yearly_points: List[SipYearPoint] = []

    for yr in range(1, req.years + 1):
        for _ in range(12):
            corpus = (corpus + current_sip) * (1.0 + monthly_rate)
            invested += current_sip

        real_corpus = corpus / ((1.0 + inflation_rate) ** yr)
        yearly_points.append(
            SipYearPoint(
                year=yr,
                monthly_sip_in_year=round(current_sip, 2),
                total_invested=round(invested, 2),
                nominal_corpus=round(corpus, 2),
                real_corpus_today_inr=round(real_corpus, 2),
                wealth_gained=round(corpus - invested, 2),
            )
        )
        current_sip *= 1.0 + step_up_rate

    total_gains = max(0.0, corpus - invested)
    # Indian Equity LTCG rule (post-Budget 2024): 12.5% on gains exceeding ₹1,25,000/yr exemption
    taxable_gains = max(0.0, total_gains - 125000.0)
    estimated_ltcg_tax = taxable_gains * 0.125
    post_tax_corpus = corpus - estimated_ltcg_tax

    return SipProjectionResponse(
        total_invested=round(invested, 2),
        final_nominal_corpus=round(corpus, 2),
        final_real_corpus=round(yearly_points[-1].real_corpus_today_inr, 2),
        total_gains=round(total_gains, 2),
        estimated_ltcg_tax=round(estimated_ltcg_tax, 2),
        post_tax_corpus=round(post_tax_corpus, 2),
        yearly_breakdown=yearly_points,
    )


# ==============================================================================
# 4. Quantitative Market Technical Indicators & Statistical Forecasting
# ==============================================================================


def _safe_float(val) -> Optional[float]:
    if val is None or (isinstance(val, float) and (math.isnan(val) or math.isinf(val))):
        return None
    try:
        f = float(val)
        return None if (math.isnan(f) or math.isinf(f)) else round(f, 2)
    except (TypeError, ValueError):
        return None


def compute_technical_indicators_and_forecast(
    df: pd.DataFrame,
    benchmark_close: Optional[pd.Series] = None,
    forecast_days: int = 30,
) -> Tuple[List[OHLCVIndicatorPoint], List[ForecastPoint], QuantRiskMetrics]:
    """Compute technical indicators, risk ratios, and 30-day statistical trend forecast."""
    data = df.copy()
    data = data.dropna(subset=["Close"]).sort_index()
    close = data["Close"].astype(float)

    # Moving averages & Bollinger Bands
    data["SMA_20"] = close.rolling(window=20, min_periods=5).mean()
    data["SMA_50"] = close.rolling(window=50, min_periods=15).mean()
    data["SMA_200"] = close.rolling(window=200, min_periods=60).mean()
    rolling_std = close.rolling(window=20, min_periods=5).std()
    data["BB_Upper"] = data["SMA_20"] + 2.0 * rolling_std
    data["BB_Lower"] = data["SMA_20"] - 2.0 * rolling_std

    # RSI (14)
    delta = close.diff()
    gain = delta.clip(lower=0.0).ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    loss = (-delta.clip(upper=0.0)).ewm(alpha=1 / 14, min_periods=14, adjust=False).mean()
    rs = gain / loss.replace(0.0, np.nan)
    data["RSI_14"] = 100.0 - (100.0 / (1.0 + rs))
    data["RSI_14"] = data["RSI_14"].fillna(50.0)

    # MACD (12, 26, 9)
    ema_12 = close.ewm(span=12, adjust=False).mean()
    ema_26 = close.ewm(span=26, adjust=False).mean()
    data["MACD"] = ema_12 - ema_26
    data["MACD_Signal"] = data["MACD"].ewm(span=9, adjust=False).mean()
    data["MACD_Hist"] = data["MACD"] - data["MACD_Signal"]

    # Build OHLCV indicator series
    history_points: List[OHLCVIndicatorPoint] = []
    for idx, row in data.iterrows():
        date_str = idx.strftime("%Y-%m-%d") if hasattr(idx, "strftime") else str(idx)[:10]
        history_points.append(
            OHLCVIndicatorPoint(
                date=date_str,
                open=round(float(row.get("Open", row["Close"])), 2),
                high=round(float(row.get("High", row["Close"])), 2),
                low=round(float(row.get("Low", row["Close"])), 2),
                close=round(float(row["Close"]), 2),
                volume=round(float(row.get("Volume", 0.0) or 0.0), 0),
                sma_20=_safe_float(row.get("SMA_20")),
                sma_50=_safe_float(row.get("SMA_50")),
                sma_200=_safe_float(row.get("SMA_200")),
                bb_upper=_safe_float(row.get("BB_Upper")),
                bb_lower=_safe_float(row.get("BB_Lower")),
                rsi_14=_safe_float(row.get("RSI_14")),
                macd=_safe_float(row.get("MACD")),
                macd_signal=_safe_float(row.get("MACD_Signal")),
                macd_hist=_safe_float(row.get("MACD_Hist")),
            )
        )

    # Risk Metrics
    daily_returns = close.pct_change().dropna()
    trading_days = 252
    if len(daily_returns) >= 5:
        ann_return = float((1.0 + daily_returns.mean()) ** trading_days - 1.0)
        ann_vol = float(daily_returns.std() * np.sqrt(trading_days))
        sharpe = (ann_return - INDIA_RISK_FREE_RATE) / ann_vol if ann_vol > 1e-6 else 0.0
        cum_max = close.cummax()
        drawdown = (close - cum_max) / cum_max
        max_dd = float(drawdown.min())
    else:
        ann_return, ann_vol, sharpe, max_dd = 0.0, 0.0, 0.0, 0.0

    # Beta vs NIFTY 50
    beta_val: Optional[float] = None
    if benchmark_close is not None and len(benchmark_close) >= 20 and len(daily_returns) >= 20:
        bench_ret = benchmark_close.pct_change().dropna()
        aligned = pd.concat([daily_returns.rename("asset"), bench_ret.rename("bench")], axis=1).dropna()
        if len(aligned) >= 15 and aligned["bench"].var() > 1e-10:
            cov = aligned["asset"].cov(aligned["bench"])
            beta_val = round(float(cov / aligned["bench"].var()), 2)

    # Statistical Forecast (Holt-Winters Damped Trend + scikit-learn Ridge Blend)
    values = close.values.astype(float)
    n = len(values)
    last_date = pd.to_datetime(data.index[-1])
    last_price = float(values[-1])

    # Fit damped Holt exponential smoothing on recent window (up to 180 trading days)
    window_vals = values[-min(n, 180) :]
    holt_preds = np.full(forecast_days, last_price, dtype=float)
    model_used = "Holt Damped Trend + Ridge Ensemble"
    try:
        if len(window_vals) >= 20:
            holt_fit = Holt(window_vals, damped_trend=True, initialization_method="estimated").fit(
                optimized=True
            )
            holt_preds = np.asarray(holt_fit.forecast(forecast_days), dtype=float)
    except Exception:
        model_used = "Ridge Regularized Trend"

    # Fit scikit-learn Ridge trend on recent 60 trading days
    ridge_window = values[-min(n, 60) :]
    x_train = np.arange(len(ridge_window)).reshape(-1, 1)
    ridge = Ridge(alpha=10.0)
    ridge.fit(x_train, ridge_window)
    x_future = np.arange(len(ridge_window), len(ridge_window) + forecast_days).reshape(-1, 1)
    ridge_preds = ridge.predict(x_future)

    # Blend 65% Holt damped + 35% Ridge, anchored smoothly to last_price
    blended = 0.65 * holt_preds + 0.35 * ridge_preds
    offset = blended[0] - last_price
    blended = blended - offset * 0.7

    daily_sigma = float(daily_returns.std()) if len(daily_returns) >= 10 else 0.015
    daily_sigma = max(0.005, min(daily_sigma, 0.06))

    forecast_points: List[ForecastPoint] = []
    cur_date = last_date
    step = 0
    while step < forecast_days:
        cur_date = cur_date + timedelta(days=1)
        if cur_date.weekday() >= 5:  # skip Sat/Sun for NSE/BSE trading days
            continue
        pred_price = max(1.0, float(blended[step]))
        band = pred_price * 1.96 * daily_sigma * math.sqrt(step + 1)
        forecast_points.append(
            ForecastPoint(
                date=cur_date.strftime("%Y-%m-%d"),
                predicted=round(pred_price, 2),
                lower_95=round(max(1.0, pred_price - band), 2),
                upper_95=round(pred_price + band, 2),
            )
        )
        step += 1

    end_forecast = forecast_points[-1].predicted if forecast_points else last_price
    forecast_30d_return = ((end_forecast - last_price) / max(last_price, 1e-6)) * 100.0

    latest_rsi = _safe_float(data["RSI_14"].iloc[-1])
    latest_sma20 = _safe_float(data["SMA_20"].iloc[-1])
    latest_sma50 = _safe_float(data["SMA_50"].iloc[-1])

    bullish_votes = 0
    if latest_sma20 and last_price > latest_sma20:
        bullish_votes += 1
    if latest_sma50 and last_price > latest_sma50:
        bullish_votes += 1
    if forecast_30d_return > 1.0:
        bullish_votes += 1
    if latest_rsi and 45 <= latest_rsi <= 70:
        bullish_votes += 1

    if bullish_votes >= 3:
        trend_signal = "Bullish"
    elif bullish_votes <= 1:
        trend_signal = "Bearish"
    else:
        trend_signal = "Neutral"

    metrics = QuantRiskMetrics(
        annualized_return_pct=round(ann_return * 100.0, 2),
        annualized_volatility_pct=round(ann_vol * 100.0, 2),
        sharpe_ratio=round(sharpe, 2),
        max_drawdown_pct=round(max_dd * 100.0, 2),
        beta_vs_nifty=beta_val,
        rsi_14_latest=latest_rsi,
        trend_signal=trend_signal,
        forecast_30d_return_pct=round(forecast_30d_return, 2),
        forecast_model=model_used,
    )

    return history_points, forecast_points, metrics
