"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  api,
  type StockAnalysisResponse,
  type TickerSearchResult,
  type WatchlistItem,
} from "@/lib/api";
import { formatINR, formatINRCompact, formatPercent } from "@/lib/formatters";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const QUICK_TICKERS = [
  "RELIANCE.NS",
  "TCS.NS",
  "HDFCBANK.NS",
  "INFY.NS",
  "ICICIBANK.NS",
  "NIFTYBEES.NS",
  "GOLDBEES.NS",
  "^NSEI",
];

type Period = "3mo" | "6mo" | "1y" | "2y";

function MarketLabContent() {
  const searchParams = useSearchParams();
  const initialSymbol = searchParams.get("symbol") || "RELIANCE.NS";

  const [symbol, setSymbol] = useState(initialSymbol);
  const [period, setPeriod] = useState<Period>("1y");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<TickerSearchResult[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  const [analysis, setAnalysis] = useState<StockAnalysisResponse | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Chart overlay toggles
  const [showSMA, setShowSMA] = useState(true);
  const [showBB, setShowBB] = useState(false);
  const [showForecast, setShowForecast] = useState(true);

  // Add to watchlist form
  const [buyPrice, setBuyPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [addingWatch, setAddingWatch] = useState(false);

  const loadAnalysis = useCallback(async (sym: string, per: Period) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getStockAnalysis(sym, per);
      setAnalysis(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load market analysis");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWatchlist = useCallback(async () => {
    try {
      const w = await api.getWatchlist(true);
      setWatchlist(w);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadAnalysis(symbol, period);
  }, [symbol, period, loadAnalysis]);

  useEffect(() => {
    loadWatchlist();
  }, [loadWatchlist]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.searchTickers(searchQuery);
        setSearchResults(res);
      } catch {
        setSearchResults([]);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const combinedPriceData = useMemo(() => {
    if (!analysis) return [];
    // Show recent ~140 trading days + 30-day statistical forecast for clean readability
    const recentHistory = analysis.history.slice(-140).map((pt) => ({
      date: pt.date,
      close: pt.close,
      sma_20: pt.sma_20,
      sma_50: pt.sma_50,
      bb_upper: pt.bb_upper,
      bb_lower: pt.bb_lower,
      predicted: null as number | null,
      upper_95: null as number | null,
      lower_95: null as number | null,
    }));

    if (!showForecast || analysis.forecast.length === 0) return recentHistory;

    // Anchor forecast smoothly to last historical close
    const lastHist = recentHistory[recentHistory.length - 1];
    if (lastHist) {
      lastHist.predicted = lastHist.close;
      lastHist.upper_95 = lastHist.close;
      lastHist.lower_95 = lastHist.close;
    }

    const forecastRows = analysis.forecast.map((f) => ({
      date: f.date,
      close: null as number | null,
      sma_20: null as number | null,
      sma_50: null as number | null,
      bb_upper: null as number | null,
      bb_lower: null as number | null,
      predicted: f.predicted,
      upper_95: f.upper_95,
      lower_95: f.lower_95,
    }));

    return [...recentHistory, ...forecastRows];
  }, [analysis, showForecast]);

  const recentIndicators = useMemo(() => {
    if (!analysis) return [];
    return analysis.history.slice(-110);
  }, [analysis]);

  const handleAddWatchlist = async () => {
    if (!analysis) return;
    setAddingWatch(true);
    try {
      await api.addWatchlistItem({
        symbol: analysis.symbol,
        name: analysis.name,
        sector: analysis.sector,
        avg_buy_price: buyPrice ? Number(buyPrice) : undefined,
        quantity: quantity ? Number(quantity) : undefined,
      });
      setBuyPrice("");
      setQuantity("");
      await loadWatchlist();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add to watchlist");
    } finally {
      setAddingWatch(false);
    }
  };

  const handleDeleteWatchlist = async (id: number) => {
    await api.deleteWatchlistItem(id);
    await loadWatchlist();
  };

  const isInWatchlist = analysis
    ? watchlist.some((w) => w.symbol.toUpperCase() === analysis.symbol.toUpperCase())
    : false;

  return (
    <div className="space-y-6">
      {/* Header & Ticker Search */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Badge tone="cyan" className="mb-2">
            <Activity className="h-3 w-3" /> NSE / BSE Quantitative Engine
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Market Trends & Statistical Forecast Lab
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Live `.NS`/`.BO` price series, SMA/Bollinger/RSI/MACD indicators, Sharpe &amp; Beta vs NIFTY 50, and 30-day Holt-Winters + Ridge forecasting.
          </p>
        </div>

        <div className="relative w-full max-w-md">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                placeholder="Search NSE/BSE stock or ETF (e.g. TATAMOTORS, NIFTYBEES)..."
                value={searchQuery}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowDropdown(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchQuery.trim()) {
                    setSymbol(searchQuery.trim().toUpperCase());
                    setShowDropdown(false);
                  }
                }}
                className="pl-9"
              />
            </div>
            <Button
              variant="secondary"
              onClick={() => {
                if (searchQuery.trim()) {
                  setSymbol(searchQuery.trim().toUpperCase());
                  setShowDropdown(false);
                }
              }}
            >
              Analyze
            </Button>
          </div>

          {showDropdown && searchResults.length > 0 && (
            <div className="absolute z-40 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-700 bg-[#0d1424] shadow-xl">
              {searchResults.map((r) => (
                <button
                  key={r.symbol}
                  type="button"
                  onMouseDown={() => {
                    setSymbol(r.symbol);
                    setSearchQuery("");
                    setShowDropdown(false);
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-800/80 cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-white">{r.symbol}</div>
                    <div className="text-slate-400">{r.name}</div>
                  </div>
                  <Badge tone="default">{r.exchange}</Badge>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick Ticker Chips + Timeframe */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_TICKERS.map((t) => (
            <button
              key={t}
              onClick={() => setSymbol(t)}
              className={cn(
                "rounded-md border px-2.5 py-1 text-xs font-medium transition cursor-pointer",
                symbol.toUpperCase() === t
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white"
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1">
          {(["3mo", "6mo", "1y", "2y"] as Period[]).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium uppercase cursor-pointer",
                period === p ? "bg-cyan-500 text-slate-950" : "text-slate-400 hover:text-white"
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {loading || !analysis ? (
        <div className="flex h-96 items-center justify-center rounded-xl border border-slate-800 bg-[#0e1525]">
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
            Fetching NSE/BSE history &amp; computing Holt-Winters + Ridge forecast...
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left 8 Cols: Main Charts & Indicators */}
          <div className="space-y-5 lg:col-span-8">
            {/* Quote Banner */}
            <Card>
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xl font-bold text-white">{analysis.symbol}</span>
                      <Badge tone="cyan">{analysis.exchange}</Badge>
                      <Badge tone="default">{analysis.sector}</Badge>
                      {!analysis.is_live_data && (
                        <Badge tone="amber">Simulated Offline Data</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{analysis.name}</p>
                  </div>

                  <div className="text-right">
                    <div className="tabular-nums text-2xl font-bold text-white">
                      {analysis.currency === "INR" ? formatINR(analysis.latest_price, true) : analysis.latest_price.toFixed(2)}
                    </div>
                    <div
                      className={cn(
                        "inline-flex items-center gap-1 tabular-nums text-xs font-semibold",
                        analysis.change >= 0 ? "text-emerald-400" : "text-rose-400"
                      )}
                    >
                      {analysis.change >= 0 ? (
                        <TrendingUp className="h-3.5 w-3.5" />
                      ) : (
                        <TrendingDown className="h-3.5 w-3.5" />
                      )}
                      {analysis.change >= 0 ? "+" : ""}
                      {analysis.change.toFixed(2)} ({formatPercent(analysis.change_pct, true)})
                    </div>
                  </div>
                </div>

                {/* Overlay Toggles + Fundamentals Strip */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-3 text-xs">
                  <div className="flex flex-wrap gap-4 text-slate-400">
                    {analysis.market_cap_inr && (
                      <span>
                        Mkt Cap:{" "}
                        <strong className="tabular-nums text-slate-200">
                          {formatINRCompact(analysis.market_cap_inr)}
                        </strong>
                      </span>
                    )}
                    {analysis.pe_ratio && (
                      <span>
                        P/E:{" "}
                        <strong className="tabular-nums text-slate-200">
                          {analysis.pe_ratio.toFixed(1)}x
                        </strong>
                      </span>
                    )}
                    {analysis.fifty_two_week_low && analysis.fifty_two_week_high && (
                      <span>
                        52W Range:{" "}
                        <strong className="tabular-nums text-slate-200">
                          ₹{analysis.fifty_two_week_low} – ₹{analysis.fifty_two_week_high}
                        </strong>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setShowSMA((v) => !v)}
                      className={cn(
                        "rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer",
                        showSMA ? "bg-amber-500/20 text-amber-300" : "bg-slate-800 text-slate-500"
                      )}
                    >
                      SMA 20/50
                    </button>
                    <button
                      onClick={() => setShowBB((v) => !v)}
                      className={cn(
                        "rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer",
                        showBB ? "bg-violet-500/20 text-violet-300" : "bg-slate-800 text-slate-500"
                      )}
                    >
                      Bollinger (20,2σ)
                    </button>
                    <button
                      onClick={() => setShowForecast((v) => !v)}
                      className={cn(
                        "rounded px-2 py-0.5 text-[11px] font-medium cursor-pointer",
                        showForecast
                          ? "bg-cyan-500/20 text-cyan-300"
                          : "bg-slate-800 text-slate-500"
                      )}
                    >
                      30d Forecast Cone
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Primary Price + Technicals + Forecast Chart */}
            <Card>
              <CardHeader className="pb-1">
                <CardTitle>
                  Price Action &amp; 30-Session Statistical Forecast ({analysis.metrics.forecast_model})
                </CardTitle>
                <CardDescription>
                  Dashed cyan line shows statistical projection with 95% confidence upper/lower bounds
                </CardDescription>
              </CardHeader>
              <CardContent className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={combinedPriceData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="date"
                      stroke="#94a3b8"
                      fontSize={11}
                      minTickGap={28}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      domain={["auto", "auto"]}
                      tickFormatter={(v) => `₹${Math.round(v)}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    <Legend />
                    {showForecast && (
                      <>
                        <Area
                          type="monotone"
                          dataKey="upper_95"
                          name="95% Upper Bound"
                          stroke="none"
                          fill="#06b6d4"
                          fillOpacity={0.12}
                        />
                        <Area
                          type="monotone"
                          dataKey="lower_95"
                          name="95% Lower Bound"
                          stroke="none"
                          fill="#070b14"
                          fillOpacity={0.6}
                        />
                      </>
                    )}
                    {showBB && (
                      <>
                        <Line
                          type="monotone"
                          dataKey="bb_upper"
                          name="BB Upper"
                          stroke="#8b5cf6"
                          strokeDasharray="2 2"
                          dot={false}
                          strokeWidth={1}
                        />
                        <Line
                          type="monotone"
                          dataKey="bb_lower"
                          name="BB Lower"
                          stroke="#8b5cf6"
                          strokeDasharray="2 2"
                          dot={false}
                          strokeWidth={1}
                        />
                      </>
                    )}
                    <Line
                      type="monotone"
                      dataKey="close"
                      name="Close (₹)"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={false}
                    />
                    {showSMA && (
                      <>
                        <Line
                          type="monotone"
                          dataKey="sma_20"
                          name="SMA 20"
                          stroke="#f59e0b"
                          strokeWidth={1.3}
                          dot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="sma_50"
                          name="SMA 50"
                          stroke="#38bdf8"
                          strokeWidth={1.3}
                          dot={false}
                        />
                      </>
                    )}
                    {showForecast && (
                      <Line
                        type="monotone"
                        dataKey="predicted"
                        name="30d Forecast"
                        stroke="#22d3ee"
                        strokeWidth={2}
                        strokeDasharray="5 4"
                        dot={false}
                      />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* RSI + MACD Sub-Panels */}
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader className="pb-1">
                  <CardTitle>RSI (14) Momentum</CardTitle>
                  <CardDescription>Overbought &gt;70 • Oversold &lt;30</CardDescription>
                </CardHeader>
                <CardContent className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={recentIndicators}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="date" hide />
                      <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={10} />
                      <ReferenceLine y={70} stroke="#f43f5e" strokeDasharray="3 3" />
                      <ReferenceLine y={30} stroke="#10b981" strokeDasharray="3 3" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          border: "1px solid #334155",
                          borderRadius: "8px",
                          fontSize: "11px",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="rsi_14"
                        name="RSI(14)"
                        stroke="#c084fc"
                        strokeWidth={1.8}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-1">
                  <CardTitle>MACD (12, 26, 9)</CardTitle>
                  <CardDescription>Trend momentum &amp; signal crossover</CardDescription>
                </CardHeader>
                <CardContent className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={recentIndicators}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis dataKey="date" hide />
                      <YAxis stroke="#94a3b8" fontSize={10} />
                      <ReferenceLine y={0} stroke="#475569" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0f172a",
                          border: "1px solid #334155",
                          borderRadius: "8px",
                          fontSize: "11px",
                        }}
                      />
                      <Bar dataKey="macd_hist" name="Histogram" fill="#334155" />
                      <Line
                        type="monotone"
                        dataKey="macd"
                        name="MACD"
                        stroke="#38bdf8"
                        strokeWidth={1.5}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="macd_signal"
                        name="Signal"
                        stroke="#f59e0b"
                        strokeWidth={1.5}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </div>

          {/* Right 4 Cols: Quant Risk Metrics, AI Brief & Watchlist */}
          <div className="space-y-5 lg:col-span-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Quant Risk &amp; Signal Card</CardTitle>
                  <Badge
                    tone={
                      analysis.metrics.trend_signal === "Bullish"
                        ? "emerald"
                        : analysis.metrics.trend_signal === "Bearish"
                        ? "rose"
                        : "amber"
                    }
                  >
                    {analysis.metrics.trend_signal}
                  </Badge>
                </div>
                <CardDescription>Sharpe benchmarked to 7.0% India 10Y G-Sec</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-slate-900/70 p-3">
                  <div className="text-slate-400">30d Forecast Drift</div>
                  <div
                    className={cn(
                      "mt-1 tabular-nums text-base font-bold",
                      analysis.metrics.forecast_30d_return_pct >= 0
                        ? "text-emerald-400"
                        : "text-rose-400"
                    )}
                  >
                    {formatPercent(analysis.metrics.forecast_30d_return_pct, true)}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/70 p-3">
                  <div className="text-slate-400">Sharpe Ratio</div>
                  <div className="mt-1 tabular-nums text-base font-bold text-cyan-300">
                    {analysis.metrics.sharpe_ratio.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/70 p-3">
                  <div className="text-slate-400">Ann. Volatility</div>
                  <div className="mt-1 tabular-nums text-base font-bold text-amber-300">
                    {analysis.metrics.annualized_volatility_pct.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/70 p-3">
                  <div className="text-slate-400">Max Drawdown</div>
                  <div className="mt-1 tabular-nums text-base font-bold text-rose-400">
                    {analysis.metrics.max_drawdown_pct.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/70 p-3">
                  <div className="text-slate-400">Beta vs NIFTY 50</div>
                  <div className="mt-1 tabular-nums text-base font-bold text-slate-100">
                    {analysis.metrics.beta_vs_nifty !== null
                      ? analysis.metrics.beta_vs_nifty.toFixed(2)
                      : "1.00"}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-900/70 p-3">
                  <div className="text-slate-400">Latest RSI (14)</div>
                  <div className="mt-1 tabular-nums text-base font-bold text-violet-300">
                    {analysis.metrics.rsi_14_latest !== null
                      ? analysis.metrics.rsi_14_latest.toFixed(1)
                      : "—"}
                  </div>
                </div>
              </CardContent>
            </Card>

            {analysis.ai_synthesis && (
              <Card className="border-cyan-500/25">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4 text-cyan-400" />
                      Quant Strategist Brief
                    </CardTitle>
                    <Badge tone={analysis.ai_powered ? "cyan" : "default"}>
                      {analysis.ai_powered ? "Gemini" : "Quant Rule"}
                    </Badge>
                  </div>
                  <CardDescription className="text-slate-200 font-medium">
                    {analysis.ai_synthesis.headline_view}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs text-slate-300">
                  <p>{analysis.ai_synthesis.technical_summary}</p>
                  <ul className="space-y-1 text-amber-200/90">
                    {analysis.ai_synthesis.risk_watchouts.map((w, i) => (
                      <li key={i}>• {w}</li>
                    ))}
                  </ul>
                  <div className="rounded-lg bg-slate-900/80 p-2.5 text-[11px] text-emerald-300/90">
                    {analysis.ai_synthesis.indian_investor_note}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Watchlist Manager */}
            <Card>
              <CardHeader>
                <CardTitle>NSE/BSE Watchlist &amp; Holdings</CardTitle>
                <CardDescription>Click any symbol to run full quant analysis</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {!isInWatchlist && (
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 space-y-2">
                    <div className="text-xs font-medium text-slate-200">
                      Track {analysis.symbol} in Watchlist
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="number"
                        placeholder="Avg Buy ₹ (opt)"
                        value={buyPrice}
                        onChange={(e) => setBuyPrice(e.target.value)}
                        className="h-8 text-xs"
                      />
                      <Input
                        type="number"
                        placeholder="Qty (opt)"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <Button
                      size="sm"
                      onClick={handleAddWatchlist}
                      disabled={addingWatch}
                      className="w-full"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add {analysis.symbol}
                    </Button>
                  </div>
                )}

                <div className="space-y-2">
                  {watchlist.map((item) => {
                    const pnlPos = (item.pnl_pct ?? 0) >= 0;
                    return (
                      <div
                        key={item.id}
                        onClick={() => setSymbol(item.symbol)}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition cursor-pointer",
                          analysis.symbol === item.symbol
                            ? "border-cyan-500/40 bg-cyan-950/20"
                            : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                        )}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100">{item.symbol}</div>
                          <div className="truncate text-[11px] text-slate-400">{item.name}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-right tabular-nums">
                            <div className="font-semibold text-white">
                              {item.current_price ? formatINR(item.current_price, true) : "—"}
                            </div>
                            {item.pnl_pct !== null && (
                              <div
                                className={cn(
                                  "text-[10px] font-medium",
                                  pnlPos ? "text-emerald-400" : "text-rose-400"
                                )}
                              >
                                P&amp;L {formatPercent(item.pnl_pct, true)}
                              </div>
                            )}
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteWatchlist(item.id);
                            }}
                            className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

export default function MarketPage() {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-slate-800/40" />}
    >
      <MarketLabContent />
    </Suspense>
  );
}
