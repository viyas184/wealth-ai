/**
 * Strongly-typed REST API client for the Wealth AI (India) FastAPI backend.
 */

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://localhost:8000";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        message = typeof errBody.detail === "string" ? errBody.detail : JSON.stringify(errBody.detail);
      }
    } catch {
      // ignore non-JSON error bodies
    }
    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

// ==============================================================================
// Shared API Types
// ==============================================================================

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  gemini_configured: boolean;
  gemini_model: string;
  database_backend: string;
}

export interface BudgetProfile {
  id: number;
  full_name: string;
  monthly_take_home: number;
  annual_gross_income: number;
  age: number;
  dependents: number;
  city_tier: "metro" | "non_metro";
  risk_profile: "conservative" | "moderate" | "aggressive";
  preferred_tax_regime: "new" | "old";
  emergency_fund_balance: number;
  term_insurance_cover: number;
  health_insurance_cover: number;
  parents_health_cover: number;
  deduction_80c: number;
  deduction_80d_self: number;
  deduction_80d_parents: number;
  parents_senior_citizen: boolean;
  deduction_80ccd_1b: number;
  hra_exemption: number;
  home_loan_interest_24b: number;
  updated_at: string;
}

export type BudgetCategory = "needs" | "wants" | "savings" | "emi" | "insurance";

export interface BudgetItem {
  id: number;
  name: string;
  category: BudgetCategory;
  monthly_amount: number;
  notes: string;
  created_at: string;
}

export interface ThumbRuleCheck {
  id: string;
  title: string;
  status: "healthy" | "warning" | "critical";
  current_value: number;
  target_value: number;
  unit: "INR" | "percent" | "months";
  summary: string;
  recommendation: string;
}

export interface BudgetAllocationSummary {
  monthly_income: number;
  needs_total: number;
  wants_total: number;
  savings_total: number;
  emi_total: number;
  insurance_total: number;
  total_allocated: number;
  unallocated_surplus: number;
  needs_pct: number;
  wants_pct: number;
  savings_pct: number;
  emi_pct: number;
  health_score: number;
  health_grade: string;
}

export interface TaxRegimeBreakdown {
  regime: "new" | "old";
  gross_income: number;
  standard_deduction: number;
  total_deductions: number;
  taxable_income: number;
  base_tax: number;
  rebate_87a: number;
  cess_4pct: number;
  total_tax: number;
  effective_tax_rate: number;
  monthly_tax_outgo: number;
}

export interface TaxComparisonResponse {
  financial_year: string;
  new_regime: TaxRegimeBreakdown;
  old_regime: TaxRegimeBreakdown;
  recommended_regime: "new" | "old";
  annual_tax_savings: number;
  explanation: string;
}

export interface BudgetOverviewResponse {
  profile: BudgetProfile;
  items: BudgetItem[];
  allocation: BudgetAllocationSummary;
  thumb_rules: ThumbRuleCheck[];
  tax_comparison: TaxComparisonResponse;
}

export interface SipProjectionRequest {
  monthly_sip: number;
  annual_step_up_pct: number;
  expected_return_pct: number;
  inflation_pct: number;
  years: number;
  initial_lumpsum: number;
}

export interface SipYearPoint {
  year: number;
  monthly_sip_in_year: number;
  total_invested: number;
  nominal_corpus: number;
  real_corpus_today_inr: number;
  wealth_gained: number;
}

export interface SipProjectionResponse {
  total_invested: number;
  final_nominal_corpus: number;
  final_real_corpus: number;
  total_gains: number;
  estimated_ltcg_tax: number;
  post_tax_corpus: number;
  yearly_breakdown: SipYearPoint[];
}

export interface ClaimRealityCheck {
  claim: string;
  category: string;
  verdict: "Verified" | "Partially True" | "Misleading" | "Unverifiable";
  reality_check: string;
  indian_context: string;
}

export interface FinfluencerAudit {
  id: number;
  video_id: string;
  youtube_url: string;
  title: string;
  channel_name: string;
  transcript_excerpt: string;
  language: string;
  credibility_score: number;
  hype_score: number;
  verdict: string;
  sebi_compliance_note: string;
  summary: string;
  red_flags: string[];
  claims: ClaimRealityCheck[];
  takeaways: string[];
  ai_powered: boolean;
  created_at: string;
}

export interface IndexQuote {
  symbol: string;
  name: string;
  price: number;
  change: number;
  change_pct: number;
  currency: string;
  is_live: boolean;
}

export interface TickerSearchResult {
  symbol: string;
  name: string;
  sector: string;
  asset_type: string;
  exchange: string;
}

export interface OHLCVIndicatorPoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  sma_20: number | null;
  sma_50: number | null;
  sma_200: number | null;
  bb_upper: number | null;
  bb_lower: number | null;
  rsi_14: number | null;
  macd: number | null;
  macd_signal: number | null;
  macd_hist: number | null;
}

export interface ForecastPoint {
  date: string;
  predicted: number;
  lower_95: number;
  upper_95: number;
}

export interface QuantRiskMetrics {
  annualized_return_pct: number;
  annualized_volatility_pct: number;
  sharpe_ratio: number;
  max_drawdown_pct: number;
  beta_vs_nifty: number | null;
  rsi_14_latest: number | null;
  trend_signal: "Bullish" | "Neutral" | "Bearish";
  forecast_30d_return_pct: number;
  forecast_model: string;
}

export interface MarketAISynthesis {
  headline_view: string;
  technical_summary: string;
  risk_watchouts: string[];
  indian_investor_note: string;
}

export interface StockAnalysisResponse {
  symbol: string;
  name: string;
  sector: string;
  exchange: string;
  currency: string;
  latest_price: number;
  change: number;
  change_pct: number;
  market_cap_inr: number | null;
  pe_ratio: number | null;
  fifty_two_week_high: number | null;
  fifty_two_week_low: number | null;
  period: string;
  is_live_data: boolean;
  history: OHLCVIndicatorPoint[];
  forecast: ForecastPoint[];
  metrics: QuantRiskMetrics;
  ai_synthesis: MarketAISynthesis | null;
  ai_powered: boolean;
}

export interface WatchlistItem {
  id: number;
  symbol: string;
  name: string;
  asset_type: string;
  sector: string;
  avg_buy_price: number | null;
  quantity: number | null;
  notes: string;
  current_price: number | null;
  change_pct: number | null;
  pnl_inr: number | null;
  pnl_pct: number | null;
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  url: string;
  published_at: string;
  summary: string;
  sentiment: "Bullish" | "Bearish" | "Neutral";
  sector: string;
  retail_impact: string;
  ai_powered: boolean;
}

export interface NewsFeedResponse {
  articles: NewsArticle[];
  market_mood: "Constructive" | "Cautious" | "Mixed";
  ai_powered: boolean;
  sources_used: string[];
}

export interface AdvisorMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  action_items: string[];
  ai_powered: boolean;
  created_at: string;
}

export interface AdvisorSession {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface AdvisorSessionDetail extends AdvisorSession {
  messages: AdvisorMessage[];
}

export interface AdvisorChatResponse {
  session: AdvisorSession;
  user_message: AdvisorMessage;
  assistant_message: AdvisorMessage;
  context_snapshot: Record<string, unknown>;
}

// ==============================================================================
// Endpoint Functions
// ==============================================================================

export const api = {
  health: () => apiFetch<HealthResponse>("/api/health"),

  // Budget & Tax
  getBudgetOverview: () => apiFetch<BudgetOverviewResponse>("/api/v1/budget/overview"),
  updateProfile: (payload: Omit<BudgetProfile, "id" | "updated_at">) =>
    apiFetch<BudgetProfile>("/api/v1/budget/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  createBudgetItem: (payload: {
    name: string;
    category: BudgetCategory;
    monthly_amount: number;
    notes?: string;
  }) =>
    apiFetch<BudgetItem>("/api/v1/budget/items", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteBudgetItem: (id: number) =>
    apiFetch<void>(`/api/v1/budget/items/${id}`, { method: "DELETE" }),
  compareTax: (payload: {
    annual_gross_income: number;
    deduction_80c: number;
    deduction_80d_self: number;
    deduction_80d_parents: number;
    parents_senior_citizen: boolean;
    deduction_80ccd_1b: number;
    hra_exemption: number;
    home_loan_interest_24b: number;
  }) =>
    apiFetch<TaxComparisonResponse>("/api/v1/budget/tax-compare", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  projectSip: (payload: SipProjectionRequest) =>
    apiFetch<SipProjectionResponse>("/api/v1/budget/sip-projection", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Finfluencer Lab
  analyzeYouTube: (payload: {
    youtube_url?: string;
    manual_transcript?: string;
    title?: string;
    channel_name?: string;
  }) =>
    apiFetch<FinfluencerAudit>("/api/v1/youtube/analyze", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getAuditHistory: () => apiFetch<FinfluencerAudit[]>("/api/v1/youtube/history"),
  deleteAudit: (id: number) =>
    apiFetch<void>(`/api/v1/youtube/${id}`, { method: "DELETE" }),

  // Market & Quant Lab
  getIndices: () => apiFetch<IndexQuote[]>("/api/v1/market/indices"),
  searchTickers: (q: string) =>
    apiFetch<TickerSearchResult[]>(`/api/v1/market/search?q=${encodeURIComponent(q)}`),
  getStockAnalysis: (symbol: string, period: "3mo" | "6mo" | "1y" | "2y" = "1y") =>
    apiFetch<StockAnalysisResponse>(
      `/api/v1/market/analysis/${encodeURIComponent(symbol)}?period=${period}`
    ),
  getWatchlist: (withQuotes = true) =>
    apiFetch<WatchlistItem[]>(`/api/v1/market/watchlist?with_quotes=${withQuotes}`),
  addWatchlistItem: (payload: {
    symbol: string;
    name?: string;
    asset_type?: "equity" | "etf" | "index";
    sector?: string;
    avg_buy_price?: number;
    quantity?: number;
  }) =>
    apiFetch<WatchlistItem>("/api/v1/market/watchlist", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteWatchlistItem: (id: number) =>
    apiFetch<void>(`/api/v1/market/watchlist/${id}`, { method: "DELETE" }),

  // News
  getNewsFeed: (sector?: string, refresh = false) => {
    const params = new URLSearchParams();
    if (sector && sector !== "All") params.set("sector", sector);
    if (refresh) params.set("refresh", "true");
    const qs = params.toString();
    return apiFetch<NewsFeedResponse>(`/api/v1/news/feed${qs ? `?${qs}` : ""}`);
  },

  // Advisor
  listAdvisorSessions: () => apiFetch<AdvisorSession[]>("/api/v1/advisor/sessions"),
  getAdvisorSession: (id: number) =>
    apiFetch<AdvisorSessionDetail>(`/api/v1/advisor/sessions/${id}`),
  deleteAdvisorSession: (id: number) =>
    apiFetch<void>(`/api/v1/advisor/sessions/${id}`, { method: "DELETE" }),
  sendAdvisorMessage: (payload: { session_id?: number; message: string }) =>
    apiFetch<AdvisorChatResponse>("/api/v1/advisor/chat", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
