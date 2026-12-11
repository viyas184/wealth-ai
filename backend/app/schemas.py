"""Pydantic v2 schemas for FastAPI endpoints and Gemini Structured Outputs."""

from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


# ==============================================================================
# Budget, Indian Thumb Rules, Tax Comparator & SIP Projection Schemas
# ==============================================================================


class BudgetProfileBase(BaseModel):
    full_name: str = Field(default="Indian Investor", min_length=1, max_length=120)
    monthly_take_home: float = Field(gt=0)
    annual_gross_income: float = Field(gt=0)
    age: int = Field(ge=18, le=90)
    dependents: int = Field(ge=0, le=12)
    city_tier: Literal["metro", "non_metro"] = "metro"
    risk_profile: Literal["conservative", "moderate", "aggressive"] = "moderate"
    preferred_tax_regime: Literal["new", "old"] = "new"

    emergency_fund_balance: float = Field(ge=0)
    term_insurance_cover: float = Field(ge=0)
    health_insurance_cover: float = Field(ge=0)
    parents_health_cover: float = Field(ge=0)

    deduction_80c: float = Field(ge=0, le=500000)
    deduction_80d_self: float = Field(ge=0, le=100000)
    deduction_80d_parents: float = Field(ge=0, le=100000)
    parents_senior_citizen: bool = False
    deduction_80ccd_1b: float = Field(ge=0, le=100000)
    hra_exemption: float = Field(ge=0)
    home_loan_interest_24b: float = Field(ge=0, le=500000)


class BudgetProfileOut(BudgetProfileBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    updated_at: datetime


class BudgetItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    category: Literal["needs", "wants", "savings", "emi", "insurance"]
    monthly_amount: float = Field(gt=0)
    notes: str = Field(default="", max_length=255)


class BudgetItemUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    category: Optional[Literal["needs", "wants", "savings", "emi", "insurance"]] = None
    monthly_amount: Optional[float] = Field(default=None, gt=0)
    notes: Optional[str] = Field(default=None, max_length=255)


class BudgetItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    category: str
    monthly_amount: float
    notes: str
    created_at: datetime


class ThumbRuleCheck(BaseModel):
    id: str
    title: str
    status: Literal["healthy", "warning", "critical"]
    current_value: float
    target_value: float
    unit: Literal["INR", "percent", "months"]
    summary: str
    recommendation: str


class BudgetAllocationSummary(BaseModel):
    monthly_income: float
    needs_total: float
    wants_total: float
    savings_total: float
    emi_total: float
    insurance_total: float
    total_allocated: float
    unallocated_surplus: float
    needs_pct: float
    wants_pct: float
    savings_pct: float
    emi_pct: float
    health_score: int
    health_grade: str


class TaxRegimeBreakdown(BaseModel):
    regime: Literal["new", "old"]
    gross_income: float
    standard_deduction: float
    total_deductions: float
    taxable_income: float
    base_tax: float
    rebate_87a: float
    cess_4pct: float
    total_tax: float
    effective_tax_rate: float
    monthly_tax_outgo: float


class TaxComparisonResponse(BaseModel):
    financial_year: str = "FY 2025-26 (AY 2026-27)"
    new_regime: TaxRegimeBreakdown
    old_regime: TaxRegimeBreakdown
    recommended_regime: Literal["new", "old"]
    annual_tax_savings: float
    explanation: str


class TaxCompareRequest(BaseModel):
    annual_gross_income: float = Field(gt=0)
    deduction_80c: float = Field(default=150000.0, ge=0)
    deduction_80d_self: float = Field(default=25000.0, ge=0)
    deduction_80d_parents: float = Field(default=25000.0, ge=0)
    parents_senior_citizen: bool = False
    deduction_80ccd_1b: float = Field(default=50000.0, ge=0)
    hra_exemption: float = Field(default=0.0, ge=0)
    home_loan_interest_24b: float = Field(default=0.0, ge=0)


class SipProjectionRequest(BaseModel):
    monthly_sip: float = Field(gt=0, default=25000.0)
    annual_step_up_pct: float = Field(ge=0, le=50, default=10.0)
    expected_return_pct: float = Field(gt=0, le=30, default=12.0)
    inflation_pct: float = Field(ge=0, le=15, default=6.0)
    years: int = Field(ge=1, le=45, default=15)
    initial_lumpsum: float = Field(ge=0, default=0.0)


class SipYearPoint(BaseModel):
    year: int
    monthly_sip_in_year: float
    total_invested: float
    nominal_corpus: float
    real_corpus_today_inr: float
    wealth_gained: float


class SipProjectionResponse(BaseModel):
    total_invested: float
    final_nominal_corpus: float
    final_real_corpus: float
    total_gains: float
    estimated_ltcg_tax: float
    post_tax_corpus: float
    yearly_breakdown: List[SipYearPoint]


class BudgetOverviewResponse(BaseModel):
    profile: BudgetProfileOut
    items: List[BudgetItemOut]
    allocation: BudgetAllocationSummary
    thumb_rules: List[ThumbRuleCheck]
    tax_comparison: TaxComparisonResponse


# ==============================================================================
# Finfluencer Reality Check Lab Schemas (also used for Gemini Structured Outputs)
# ==============================================================================


class ClaimRealityCheck(BaseModel):
    claim: str = Field(description="Concise statement of the financial claim made in the video.")
    category: Literal[
        "Stock Tip",
        "Mutual Fund / SIP",
        "F&O / Trading",
        "Tax Hack",
        "Insurance / ULIP",
        "Fixed Income / Macro",
        "Crypto / Alt",
        "Personal Finance",
    ]
    verdict: Literal["Verified", "Partially True", "Misleading", "Unverifiable"]
    reality_check: str = Field(description="Objective quantitative or regulatory reality check.")
    indian_context: str = Field(description="Relevant SEBI, RBI, NSE/BSE, or Indian Income Tax nuance.")


class FinfluencerGeminiSchema(BaseModel):
    """Strict Pydantic schema enforced via google-genai response_schema."""

    credibility_score: int = Field(ge=0, le=100, description="0-100 objectivity and accuracy score.")
    hype_score: int = Field(ge=0, le=100, description="0-100 clickbait, urgency, or sensationalism score.")
    verdict: Literal[
        "Educational & Balanced",
        "Verify Before Acting",
        "High Hype / Clickbait",
        "Misleading / Red Flags",
    ]
    sebi_compliance_note: str = Field(
        description="Assessment of SEBI registration disclosure, risk warnings, and guaranteed-return claims."
    )
    summary: str = Field(description="3-4 sentence executive reality-check summary for an Indian retail investor.")
    red_flags: List[str] = Field(default_factory=list, description="Specific cognitive biases or mis-selling red flags.")
    claims: List[ClaimRealityCheck] = Field(default_factory=list, description="Claim-by-claim reality checks.")
    takeaways: List[str] = Field(default_factory=list, description="Practical, balanced investor takeaways.")


class YouTubeAnalyzeRequest(BaseModel):
    youtube_url: Optional[str] = None
    manual_transcript: Optional[str] = None
    title: Optional[str] = None
    channel_name: Optional[str] = None


class FinfluencerAuditOut(BaseModel):
    id: int
    video_id: str
    youtube_url: str
    title: str
    channel_name: str
    transcript_excerpt: str
    language: str
    credibility_score: int
    hype_score: int
    verdict: str
    sebi_compliance_note: str
    summary: str
    red_flags: List[str]
    claims: List[ClaimRealityCheck]
    takeaways: List[str]
    ai_powered: bool
    created_at: datetime


# ==============================================================================
# NSE/BSE Market Intelligence & Quant Engine Schemas
# ==============================================================================


class IndexQuote(BaseModel):
    symbol: str
    name: str
    price: float
    change: float
    change_pct: float
    currency: str = "INR"
    is_live: bool = True


class TickerSearchResult(BaseModel):
    symbol: str
    name: str
    sector: str
    asset_type: str
    exchange: str


class OHLCVIndicatorPoint(BaseModel):
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: float
    sma_20: Optional[float] = None
    sma_50: Optional[float] = None
    sma_200: Optional[float] = None
    bb_upper: Optional[float] = None
    bb_lower: Optional[float] = None
    rsi_14: Optional[float] = None
    macd: Optional[float] = None
    macd_signal: Optional[float] = None
    macd_hist: Optional[float] = None


class ForecastPoint(BaseModel):
    date: str
    predicted: float
    lower_95: float
    upper_95: float


class QuantRiskMetrics(BaseModel):
    annualized_return_pct: float
    annualized_volatility_pct: float
    sharpe_ratio: float
    max_drawdown_pct: float
    beta_vs_nifty: Optional[float] = None
    rsi_14_latest: Optional[float] = None
    trend_signal: Literal["Bullish", "Neutral", "Bearish"]
    forecast_30d_return_pct: float
    forecast_model: str


class MarketAISynthesisSchema(BaseModel):
    headline_view: str
    technical_summary: str
    risk_watchouts: List[str]
    indian_investor_note: str


class StockAnalysisResponse(BaseModel):
    symbol: str
    name: str
    sector: str
    exchange: str
    currency: str
    latest_price: float
    change: float
    change_pct: float
    market_cap_inr: Optional[float] = None
    pe_ratio: Optional[float] = None
    fifty_two_week_high: Optional[float] = None
    fifty_two_week_low: Optional[float] = None
    period: str
    is_live_data: bool
    history: List[OHLCVIndicatorPoint]
    forecast: List[ForecastPoint]
    metrics: QuantRiskMetrics
    ai_synthesis: Optional[MarketAISynthesisSchema] = None
    ai_powered: bool = False


class WatchlistItemCreate(BaseModel):
    symbol: str = Field(min_length=1, max_length=32)
    name: Optional[str] = None
    asset_type: Literal["equity", "etf", "index"] = "equity"
    sector: str = "Diversified"
    avg_buy_price: Optional[float] = Field(default=None, gt=0)
    quantity: Optional[float] = Field(default=None, gt=0)
    notes: str = ""


class WatchlistItemOut(BaseModel):
    id: int
    symbol: str
    name: str
    asset_type: str
    sector: str
    avg_buy_price: Optional[float] = None
    quantity: Optional[float] = None
    notes: str
    current_price: Optional[float] = None
    change_pct: Optional[float] = None
    pnl_inr: Optional[float] = None
    pnl_pct: Optional[float] = None


# ==============================================================================
# Indian Market News & AI Sentiment Schemas
# ==============================================================================


class NewsTagItemSchema(BaseModel):
    index: int
    sentiment: Literal["Bullish", "Bearish", "Neutral"]
    sector: Literal["Macro & RBI", "Banking & BFSI", "IT & Tech", "Equities & Markets", "Mutual Funds & SIP", "Tax & Policy", "Commodities & Energy"]
    retail_impact: str = Field(description="One crisp sentence explaining impact for Indian retail investors.")


class NewsBatchTagSchema(BaseModel):
    items: List[NewsTagItemSchema]


class NewsArticleOut(BaseModel):
    id: str
    title: str
    source: str
    url: str
    published_at: str
    summary: str
    sentiment: Literal["Bullish", "Bearish", "Neutral"]
    sector: str
    retail_impact: str
    ai_powered: bool


class NewsFeedResponse(BaseModel):
    articles: List[NewsArticleOut]
    market_mood: Literal["Constructive", "Cautious", "Mixed"]
    ai_powered: bool
    sources_used: List[str]


# ==============================================================================
# AI Personal Wealth Advisor Schemas
# ==============================================================================


class AdvisorGeminiSchema(BaseModel):
    answer_markdown: str = Field(
        description="Structured, clear markdown response using Indian numbering (₹, Lakhs, Crores)."
    )
    action_items: List[str] = Field(
        default_factory=list,
        description="3-5 concrete, prioritized next steps for the user.",
    )
    session_title: str = Field(
        default="Wealth Consultation",
        description="Short 3-6 word title summarizing the user's question.",
    )


class AdvisorChatRequest(BaseModel):
    session_id: Optional[int] = None
    message: str = Field(min_length=1, max_length=4000)


class AdvisorMessageOut(BaseModel):
    id: int
    role: Literal["user", "assistant"]
    content: str
    action_items: List[str] = Field(default_factory=list)
    ai_powered: bool = True
    created_at: datetime


class AdvisorSessionOut(BaseModel):
    id: int
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class AdvisorSessionDetailOut(AdvisorSessionOut):
    messages: List[AdvisorMessageOut]


class AdvisorChatResponse(BaseModel):
    session: AdvisorSessionOut
    user_message: AdvisorMessageOut
    assistant_message: AdvisorMessageOut
    context_snapshot: Dict[str, object]
