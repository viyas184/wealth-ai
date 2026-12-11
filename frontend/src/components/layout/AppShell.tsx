"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  IndianRupee,
  LayoutDashboard,
  Menu,
  Newspaper,
  PieChart,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { api, type HealthResponse, type IndexQuote } from "@/lib/api";
import { formatIndianNumber, formatPercent } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Wealth Overview", icon: LayoutDashboard, badge: null },
  { href: "/budget", label: "Budget, Tax & SIP", icon: PieChart, badge: "INR" },
  { href: "/finfluencer", label: "Finfluencer Lab", icon: ShieldAlert, badge: "Audit" },
  { href: "/market", label: "NSE/BSE Quant Lab", icon: Activity, badge: "Quant" },
  { href: "/news", label: "India Market News", icon: Newspaper, badge: null },
  { href: "/advisor", label: "AI Wealth Advisor", icon: Bot, badge: "AI" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [indices, setIndices] = useState<IndexQuote[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loadingIndices, setLoadingIndices] = useState(true);

  const loadHeaderData = async () => {
    setLoadingIndices(true);
    try {
      const [h, idx] = await Promise.all([api.health(), api.getIndices()]);
      setHealth(h);
      setIndices(idx);
    } catch {
      setHealth(null);
    } finally {
      setLoadingIndices(false);
    }
  };

  useEffect(() => {
    loadHeaderData();
  }, []);

  return (
    <div className="flex min-h-screen bg-[#070b14] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#0a101f] lg:flex">
        <div className="flex items-center gap-3 border-b border-slate-800/80 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
            <IndianRupee className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">Wealth AI</div>
            <div className="text-[11px] text-emerald-400">India Quant & Personal Finance</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  active
                    ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                    : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-100"
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                      active
                        ? "bg-emerald-500/20 text-emerald-200"
                        : "bg-slate-800 text-slate-400"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* System Status Footer */}
        <div className="border-t border-slate-800/80 p-4">
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-300">Backend API</span>
              <span className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    health ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-rose-500"
                  )}
                />
                <span className={health ? "text-emerald-300" : "text-rose-400"}>
                  {health ? "Online" : "Offline"}
                </span>
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-cyan-400" />
                Gemini AI
              </span>
              <span className={health?.gemini_configured ? "text-cyan-300" : "text-amber-300"}>
                {health?.gemini_configured ? health.gemini_model : "Heuristic Mode"}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
              <span>Storage</span>
              <span className="uppercase">{health?.database_backend || "SQLite"}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 flex w-64 flex-col border-r border-slate-800 bg-[#0a101f] p-4">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-white">
                <IndianRupee className="h-5 w-5 text-emerald-400" />
                Wealth AI India
              </div>
              <button
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium",
                      active
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Live Indian Market Ticker Strip */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-800/80 bg-[#090e1a]/95 px-4 py-2.5 backdrop-blur-md">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-slate-800 p-1.5 text-slate-300 hover:bg-slate-800 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex flex-1 items-center gap-3 overflow-x-auto py-0.5">
            {indices.length > 0 ? (
              indices.map((q) => {
                const isUp = q.change_pct >= 0;
                return (
                  <div
                    key={q.symbol}
                    className="flex shrink-0 items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-900/70 px-3 py-1.5 text-xs"
                  >
                    <span className="font-semibold text-slate-300">{q.name}</span>
                    <span className="tabular-nums font-medium text-white">
                      {q.currency === "INR" ? "₹" : ""}
                      {formatIndianNumber(q.price)}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-0.5 tabular-nums font-semibold",
                        isUp ? "text-emerald-400" : "text-rose-400"
                      )}
                    >
                      {isUp ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {formatPercent(q.change_pct, true)}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="text-xs text-slate-500">
                {loadingIndices ? "Loading NSE/BSE benchmarks..." : "Start FastAPI backend on port 8000 for live Indian indices"}
              </div>
            )}
          </div>

          <button
            onClick={loadHeaderData}
            className="shrink-0 rounded-lg border border-slate-800 bg-slate-900/70 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-slate-100"
            title="Refresh Indian benchmarks"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loadingIndices && "animate-spin")} />
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
