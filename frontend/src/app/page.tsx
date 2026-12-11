"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  IndianRupee,
  PieChart,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  api,
  type BudgetOverviewResponse,
  type FinfluencerAudit,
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
  ProgressBar,
} from "@/components/ui/primitives";

export default function OverviewPage() {
  const [budget, setBudget] = useState<BudgetOverviewResponse | null>(null);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [audits, setAudits] = useState<FinfluencerAudit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const [b, w, a] = await Promise.all([
          api.getBudgetOverview(),
          api.getWatchlist(true),
          api.getAuditHistory(),
        ]);
        if (!active) return;
        setBudget(b);
        setWatchlist(w);
        setAudits(a.slice(0, 4));
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not connect to FastAPI backend");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-10 w-72 rounded-lg bg-slate-800/70" />
        <div className="grid gap-4 md:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-xl bg-slate-800/50" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-72 rounded-xl bg-slate-800/50" />
          <div className="h-72 rounded-xl bg-slate-800/50" />
        </div>
      </div>
    );
  }

  if (error || !budget) {
    return (
      <Card className="border-rose-500/40 bg-rose-950/20">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-rose-300">
            <AlertTriangle className="h-5 w-5" />
            Backend API Unreachable
          </CardTitle>
          <CardDescription className="text-rose-200/80">
            {error || "Unable to load financial dashboard data."} Make sure the FastAPI server is running on{" "}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 text-rose-200">
              http://localhost:8000
            </code>
            .
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { allocation, profile, thumb_rules, tax_comparison } = budget;

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="emerald" className="mb-2">
            <Sparkles className="h-3 w-3" /> Indian Personal Wealth Command Center
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Vanakkam, {profile.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Real-time snapshot of your INR cash flows, Indian insurance/tax rules, NSE/BSE holdings, and finfluencer reality checks.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/finfluencer">
            <Button variant="secondary" size="sm">
              <ShieldAlert className="h-4 w-4 text-amber-400" /> Audit a Finfluencer
            </Button>
          </Link>
          <Link href="/advisor">
            <Button size="sm">
              <Bot className="h-4 w-4" /> Ask AI Wealth Advisor
            </Button>
          </Link>
        </div>
      </div>

      {/* Top KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-emerald-500/25 bg-gradient-to-br from-emerald-950/30 to-[#0e1525]">
          <CardHeader className="pb-2">
            <CardDescription>Wealth Health Score</CardDescription>
            <div className="flex items-baseline justify-between">
              <span className="tabular-nums text-3xl font-bold text-emerald-400">
                {allocation.health_score}
                <span className="text-base font-normal text-slate-400">/100</span>
              </span>
              <Badge tone="emerald">{allocation.health_grade.split(" ")[0]}</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <ProgressBar value={allocation.health_score} barClassName="bg-emerald-400" />
            <p className="mt-2 text-[11px] text-slate-400">{allocation.health_grade}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Monthly Take-Home & Savings Rate</CardDescription>
            <div className="tabular-nums text-2xl font-bold text-white">
              {formatINR(allocation.monthly_income)}
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Monthly SIP / Savings</span>
              <span className="tabular-nums font-semibold text-emerald-400">
                {formatINR(allocation.savings_total)} ({allocation.savings_pct}%)
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-xs">
              <span className="text-slate-400">Unallocated Surplus</span>
              <span className="tabular-nums text-cyan-300">
                {formatINR(allocation.unallocated_surplus)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Optimal FY 2025-26 Tax Regime</CardDescription>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold uppercase text-cyan-300">
                {tax_comparison.recommended_regime} Regime
              </span>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-300">
              Saves{" "}
              <span className="tabular-nums font-semibold text-emerald-400">
                {formatINR(tax_comparison.annual_tax_savings)}/yr
              </span>{" "}
              on {formatINRCompact(profile.annual_gross_income)} gross income.
            </p>
            <Link
              href="/budget"
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-cyan-400 hover:underline"
            >
              Open Tax Comparator <ArrowRight className="h-3 w-3" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Safety Net Readiness</CardDescription>
            <div className="tabular-nums text-2xl font-bold text-white">
              {formatINRCompact(profile.emergency_fund_balance)}
            </div>
          </CardHeader>
          <CardContent className="space-y-1 text-xs">
            <div className="flex justify-between">
              <span className="text-slate-400">Term Cover</span>
              <span className="tabular-nums font-medium text-slate-200">
                {formatINRCompact(profile.term_insurance_cover)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Health Cover</span>
              <span className="tabular-nums font-medium text-slate-200">
                {formatINRCompact(profile.health_insurance_cover)}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Middle Section: Indian Thumb Rules + NSE/BSE Watchlist */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Indian Personal Finance Thumb Rules
              </CardTitle>
              <CardDescription>
                Live check against emergency fund, 15x term cover, metro health cover, savings & EMI limits
              </CardDescription>
            </div>
            <Link href="/budget">
              <Button variant="ghost" size="sm">
                Tune Plan <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {thumb_rules.map((rule) => {
              const tone =
                rule.status === "healthy"
                  ? "emerald"
                  : rule.status === "warning"
                  ? "amber"
                  : "rose";
              return (
                <div
                  key={rule.id}
                  className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                      {rule.status === "healthy" ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 text-amber-400" />
                      )}
                      {rule.title}
                    </div>
                    <Badge tone={tone} className="uppercase">
                      {rule.status}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-300">{rule.summary}</p>
                  <p className="mt-1 text-[11px] text-slate-400">{rule.recommendation}</p>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-cyan-400" />
                NSE/BSE Watchlist Pulse
              </CardTitle>
              <CardDescription>Tracked Indian equities & ETFs</CardDescription>
            </div>
            <Link href="/market">
              <Button variant="ghost" size="sm">
                Quant Lab <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {watchlist.map((item) => {
              const up = (item.change_pct ?? 0) >= 0;
              return (
                <Link
                  key={item.id}
                  href={`/market?symbol=${encodeURIComponent(item.symbol)}`}
                  className="flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/50 px-3.5 py-2.5 transition hover:border-cyan-500/40 hover:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-100">{item.symbol}</span>
                      <Badge tone="default" className="text-[10px]">
                        {item.asset_type.toUpperCase()}
                      </Badge>
                    </div>
                    <div className="truncate text-xs text-slate-400">{item.name}</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular-nums text-sm font-semibold text-white">
                      {item.current_price ? formatINR(item.current_price, true) : "—"}
                    </div>
                    {item.change_pct !== null && (
                      <div
                        className={`inline-flex items-center gap-0.5 tabular-nums text-xs font-medium ${
                          up ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {up ? (
                          <TrendingUp className="h-3 w-3" />
                        ) : (
                          <TrendingDown className="h-3 w-3" />
                        )}
                        {formatPercent(item.change_pct, true)}
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Finfluencer Reality Checks + Quick Modules */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-400" />
                Recent Finfluencer Reality Checks
              </CardTitle>
              <CardDescription>Audited YouTube finance claims & hype scores</CardDescription>
            </div>
            <Link href="/finfluencer">
              <Button variant="ghost" size="sm">
                Open Lab <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {audits.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-700 p-6 text-center">
                <p className="text-sm text-slate-300">No YouTube videos audited yet.</p>
                <p className="mt-1 text-xs text-slate-500">
                  Paste any Indian finance YouTube URL or transcript in the Finfluencer Lab to score hype vs credibility.
                </p>
                <Link href="/finfluencer" className="mt-3 inline-block">
                  <Button size="sm" variant="secondary">
                    Run Your First Reality Check
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {audits.map((a) => (
                  <Link
                    key={a.id}
                    href="/finfluencer"
                    className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-900/50 p-3 hover:border-amber-500/30"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-100">{a.title}</div>
                      <div className="text-xs text-slate-400">
                        {a.channel_name} • {a.verdict}
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Badge tone={a.credibility_score >= 65 ? "emerald" : "amber"}>
                        Cred {a.credibility_score}
                      </Badge>
                      <Badge tone={a.hype_score >= 60 ? "rose" : "default"}>
                        Hype {a.hype_score}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <IndianRupee className="h-4 w-4 text-emerald-400" />
              Quick Launch Tools
            </CardTitle>
            <CardDescription>Jump directly into specialized Indian finance workspaces</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2.5">
            <Link
              href="/budget"
              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 p-3 transition hover:border-emerald-500/40"
            >
              <div className="flex items-center gap-3">
                <PieChart className="h-4 w-4 text-emerald-400" />
                <div>
                  <div className="text-sm font-medium text-white">Step-Up SIP & FIRE Projector</div>
                  <div className="text-xs text-slate-400">Inflation-adjusted ₹ corpus + LTCG 12.5%</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500" />
            </Link>
            <Link
              href="/market"
              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 p-3 transition hover:border-cyan-500/40"
            >
              <div className="flex items-center gap-3">
                <Activity className="h-4 w-4 text-cyan-400" />
                <div>
                  <div className="text-sm font-medium text-white">30-Day NSE Statistical Forecast</div>
                  <div className="text-xs text-slate-400">Holt-Winters + Ridge, RSI, MACD & Beta</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500" />
            </Link>
            <Link
              href="/advisor"
              className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 p-3 transition hover:border-violet-500/40"
            >
              <div className="flex items-center gap-3">
                <Bot className="h-4 w-4 text-violet-400" />
                <div>
                  <div className="text-sm font-medium text-white">Context-Aware AI Wealth Coach</div>
                  <div className="text-xs text-slate-400">Pre-loaded with your budget, tax & watchlist</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-500" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
