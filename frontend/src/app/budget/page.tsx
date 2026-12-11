"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  IndianRupee,
  PieChart as PieChartIcon,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  api,
  type BudgetCategory,
  type BudgetOverviewResponse,
  type BudgetProfile,
  type SipProjectionResponse,
  type TaxComparisonResponse,
} from "@/lib/api";
import { formatINR, formatINRCompact } from "@/lib/formatters";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  ProgressBar,
  Select,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

type TabId = "cashflow" | "profile" | "tax" | "sip";

const CATEGORY_COLORS: Record<string, string> = {
  needs: "#38bdf8",
  wants: "#a855f7",
  savings: "#10b981",
  emi: "#f43f5e",
  insurance: "#f59e0b",
};

const CATEGORY_LABELS: Record<BudgetCategory, string> = {
  needs: "Needs (Rent/Groceries/Bills)",
  wants: "Wants (Dining/Travel/Shopping)",
  savings: "Savings & SIP Investments",
  emi: "Loan EMIs / Debt",
  insurance: "Term & Health Insurance",
};

export default function BudgetPage() {
  const [tab, setTab] = useState<TabId>("cashflow");
  const [overview, setOverview] = useState<BudgetOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Add item form
  const [itemName, setItemName] = useState("");
  const [itemCategory, setItemCategory] = useState<BudgetCategory>("savings");
  const [itemAmount, setItemAmount] = useState("10000");
  const [itemNotes, setItemNotes] = useState("");

  // Editable profile draft
  const [profileDraft, setProfileDraft] = useState<Omit<BudgetProfile, "id" | "updated_at"> | null>(
    null
  );

  // Interactive Tax Comparator state
  const [taxResult, setTaxResult] = useState<TaxComparisonResponse | null>(null);

  // Interactive Step-Up SIP state
  const [sipParams, setSipParams] = useState({
    monthly_sip: 25000,
    annual_step_up_pct: 10,
    expected_return_pct: 12,
    inflation_pct: 6,
    years: 15,
    initial_lumpsum: 100000,
  });
  const [sipResult, setSipResult] = useState<SipProjectionResponse | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const data = await api.getBudgetOverview();
      setOverview(data);
      const { id: _id, updated_at: _u, ...rest } = data.profile;
      setProfileDraft(rest);
      setTaxResult(data.tax_comparison);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.projectSip(sipParams);
        if (active) setSipResult(res);
      } catch {
        // ignore transient errors while typing
      }
    })();
    return () => {
      active = false;
    };
  }, [sipParams]);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(itemAmount);
    if (!itemName.trim() || !amt || amt <= 0) return;
    setSaving(true);
    try {
      await api.createBudgetItem({
        name: itemName.trim(),
        category: itemCategory,
        monthly_amount: amt,
        notes: itemNotes.trim(),
      });
      setItemName("");
      setItemAmount("10000");
      setItemNotes("");
      await fetchOverview();
      showToast("Budget line item added.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (id: number) => {
    await api.deleteBudgetItem(id);
    await fetchOverview();
    showToast("Item removed.");
  };

  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!profileDraft) return;
    setSaving(true);
    try {
      await api.updateProfile(profileDraft);
      await fetchOverview();
      showToast("Indian financial profile & tax preferences saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleRunTaxCompare = async () => {
    if (!profileDraft) return;
    const res = await api.compareTax({
      annual_gross_income: profileDraft.annual_gross_income,
      deduction_80c: profileDraft.deduction_80c,
      deduction_80d_self: profileDraft.deduction_80d_self,
      deduction_80d_parents: profileDraft.deduction_80d_parents,
      parents_senior_citizen: profileDraft.parents_senior_citizen,
      deduction_80ccd_1b: profileDraft.deduction_80ccd_1b,
      hra_exemption: profileDraft.hra_exemption,
      home_loan_interest_24b: profileDraft.home_loan_interest_24b,
    });
    setTaxResult(res);
  };

  if (loading || !overview || !profileDraft) {
    return <div className="h-96 animate-pulse rounded-xl bg-slate-800/40" />;
  }

  const { allocation, items, thumb_rules } = overview;

  const pieData = [
    { name: "Needs", value: allocation.needs_total, color: CATEGORY_COLORS.needs },
    { name: "Wants", value: allocation.wants_total, color: CATEGORY_COLORS.wants },
    { name: "Savings/SIP", value: allocation.savings_total, color: CATEGORY_COLORS.savings },
    { name: "EMIs", value: allocation.emi_total, color: CATEGORY_COLORS.emi },
    { name: "Insurance", value: allocation.insurance_total, color: CATEGORY_COLORS.insurance },
  ].filter((d) => d.value > 0);

  const ruleComparisonData = [
    { bucket: "Essentials (50%)", Actual: allocation.needs_pct, Target: 50 },
    { bucket: "Wants (30%)", Actual: allocation.wants_pct, Target: 30 },
    { bucket: "Savings/SIP (20%+)", Actual: allocation.savings_pct, Target: 25 },
  ];

  const taxBarData = taxResult
    ? [
        {
          name: "New Regime (FY25-26)",
          Tax: Math.round(taxResult.new_regime.total_tax),
          Deductions: Math.round(taxResult.new_regime.total_deductions),
        },
        {
          name: "Old Regime",
          Tax: Math.round(taxResult.old_regime.total_tax),
          Deductions: Math.round(taxResult.old_regime.total_deductions),
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Indian Budget, Tax & Step-Up SIP Planner
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            50/30/20 cash-flow tracker, Indian insurance & emergency fund thumb rules, FY 2025-26 Tax Regime comparator, and inflation-adjusted SIP projector.
          </p>
        </div>
        {toast && <Badge tone="emerald">{toast}</Badge>}
      </div>

      {/* Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {[
          { id: "cashflow" as TabId, label: "50/30/20 Cash Flow", icon: PieChartIcon },
          { id: "profile" as TabId, label: "Safety Net & Thumb Rules", icon: ShieldCheck },
          { id: "tax" as TabId, label: "FY 2025-26 Tax Comparator", icon: Calculator },
          { id: "sip" as TabId, label: "Step-Up SIP & FIRE", icon: TrendingUp },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition cursor-pointer",
                active
                  ? "bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/20"
                  : "border border-slate-800 bg-slate-900/70 text-slate-300 hover:bg-slate-800"
              )}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: CASH FLOW ==================== */}
      {tab === "cashflow" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Monthly Take-Home</CardDescription>
                <div className="tabular-nums text-2xl font-bold text-white">
                  {formatINR(allocation.monthly_income)}
                </div>
              </CardHeader>
              <CardContent className="text-xs text-slate-400">
                Allocated: {formatINR(allocation.total_allocated)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Essentials (Needs + EMI + Ins)</CardDescription>
                <div className="tabular-nums text-2xl font-bold text-sky-400">
                  {allocation.needs_pct}%
                </div>
              </CardHeader>
              <CardContent className="text-xs text-slate-400">
                {formatINR(allocation.needs_total + allocation.emi_total + allocation.insurance_total)} / mo
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Savings & SIP Rate</CardDescription>
                <div className="tabular-nums text-2xl font-bold text-emerald-400">
                  {allocation.savings_pct}%
                </div>
              </CardHeader>
              <CardContent className="text-xs text-slate-400">
                SIPs: {formatINR(allocation.savings_total)} + Surplus: {formatINR(allocation.unallocated_surplus)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-1">
                <CardDescription>Wealth Health Score</CardDescription>
                <div className="tabular-nums text-2xl font-bold text-emerald-300">
                  {allocation.health_score}/100
                </div>
              </CardHeader>
              <CardContent>
                <ProgressBar value={allocation.health_score} />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle>Monthly Outflow Breakdown (INR)</CardTitle>
                <CardDescription>Proportion of allocated monthly budget</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={92}
                      paddingAngle={3}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) => formatINR(val)}
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: "8px",
                        color: "#f8fafc",
                      }}
                    />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Actual vs Indian 50/30/20 Benchmark</CardTitle>
                <CardDescription>Percentage of monthly net take-home salary</CardDescription>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ruleComparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="bucket" stroke="#94a3b8" fontSize={12} />
                    <YAxis stroke="#94a3b8" fontSize={12} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: "8px",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Actual" fill="#10b981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Target" fill="#334155" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {/* Add Expense & Itemized Table */}
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-4">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-4 w-4 text-emerald-400" />
                  Add Monthly Cash-Flow Item
                </CardTitle>
                <CardDescription>Track rent, SIPs, EMIs, groceries, or insurance</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddItem} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Item Name</label>
                    <Input
                      placeholder="e.g., Parag Parikh Flexi Cap SIP"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Bucket</label>
                    <Select
                      value={itemCategory}
                      onChange={(e) => setItemCategory(e.target.value as BudgetCategory)}
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Monthly Amount (₹)</label>
                    <Input
                      type="number"
                      min={1}
                      value={itemAmount}
                      onChange={(e) => setItemAmount(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Notes (optional)</label>
                    <Input
                      placeholder="e.g., Direct Plan Growth"
                      value={itemNotes}
                      onChange={(e) => setItemNotes(e.target.value)}
                    />
                  </div>
                  <Button type="submit" disabled={saving} className="w-full">
                    <Plus className="h-4 w-4" /> Add to Monthly Plan
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-8">
              <CardHeader>
                <CardTitle>Monthly Budget Ledger ({items.length} items)</CardTitle>
                <CardDescription>Stored locally in SQLite (swappable to Supabase PostgreSQL)</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="divide-y divide-slate-800/80">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: CATEGORY_COLORS[item.category] || "#94a3b8" }}
                          />
                          <span className="truncate font-medium text-slate-100">{item.name}</span>
                          <Badge tone="default" className="text-[10px] uppercase">
                            {item.category}
                          </Badge>
                        </div>
                        {item.notes && (
                          <p className="ml-4.5 text-xs text-slate-500">{item.notes}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="tabular-nums font-semibold text-white">
                          {formatINR(item.monthly_amount)}
                        </span>
                        <button
                          onClick={() => handleDeleteItem(item.id)}
                          className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 cursor-pointer"
                          title="Delete item"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: PROFILE & INDIAN THUMB RULES ==================== */}
      {tab === "profile" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Indian Financial Profile & Protection Covers</CardTitle>
              <CardDescription>
                Update your income, city tier, emergency fund, term & health cover to recalculate Reality Checks
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProfile} className="grid gap-3.5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-slate-400">Investor Name</label>
                  <Input
                    value={profileDraft.full_name}
                    onChange={(e) => setProfileDraft({ ...profileDraft, full_name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Monthly Take-Home (₹)</label>
                  <Input
                    type="number"
                    value={profileDraft.monthly_take_home}
                    onChange={(e) =>
                      setProfileDraft({ ...profileDraft, monthly_take_home: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Annual Gross CTC/Income (₹)</label>
                  <Input
                    type="number"
                    value={profileDraft.annual_gross_income}
                    onChange={(e) =>
                      setProfileDraft({ ...profileDraft, annual_gross_income: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Age</label>
                  <Input
                    type="number"
                    value={profileDraft.age}
                    onChange={(e) => setProfileDraft({ ...profileDraft, age: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Financial Dependents</label>
                  <Input
                    type="number"
                    min={0}
                    value={profileDraft.dependents}
                    onChange={(e) =>
                      setProfileDraft({ ...profileDraft, dependents: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">City Tier</label>
                  <Select
                    value={profileDraft.city_tier}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        city_tier: e.target.value as "metro" | "non_metro",
                      })
                    }
                  >
                    <option value="metro">Metro (Mumbai, Delhi, BLR, HYD, etc.)</option>
                    <option value="non_metro">Non-Metro / Tier-2 & 3</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Risk Appetite</label>
                  <Select
                    value={profileDraft.risk_profile}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        risk_profile: e.target.value as "conservative" | "moderate" | "aggressive",
                      })
                    }
                  >
                    <option value="conservative">Conservative</option>
                    <option value="moderate">Moderate (Balanced)</option>
                    <option value="aggressive">Aggressive (High Equity)</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Emergency Fund (₹)</label>
                  <Input
                    type="number"
                    value={profileDraft.emergency_fund_balance}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        emergency_fund_balance: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Pure Term Life Cover (₹)</label>
                  <Input
                    type="number"
                    value={profileDraft.term_insurance_cover}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        term_insurance_cover: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Personal Health Cover (₹)</label>
                  <Input
                    type="number"
                    value={profileDraft.health_insurance_cover}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        health_insurance_cover: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Parents Health Cover (₹)</label>
                  <Input
                    type="number"
                    value={profileDraft.parents_health_cover}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        parents_health_cover: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div className="sm:col-span-2 pt-2">
                  <Button type="submit" disabled={saving} className="w-full">
                    <Save className="h-4 w-4" /> Save Profile & Recalculate Rules
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle>Indian Thumb-Rule Reality Check Cards</CardTitle>
              <CardDescription>Benchmarked to Indian medical inflation, liquidity & insurance norms</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {thumb_rules.map((r) => {
                const tone =
                  r.status === "healthy" ? "emerald" : r.status === "warning" ? "amber" : "rose";
                return (
                  <div
                    key={r.id}
                    className="rounded-lg border border-slate-800 bg-slate-900/60 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-semibold text-white">
                        {r.status === "healthy" ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 text-amber-400" />
                        )}
                        {r.title}
                      </span>
                      <Badge tone={tone} className="uppercase">
                        {r.status}
                      </Badge>
                    </div>
                    <p className="mt-2 text-xs text-slate-300">{r.summary}</p>
                    <p className="mt-1.5 rounded bg-slate-950/60 px-2.5 py-1.5 text-[11px] text-emerald-300/90">
                      Action: {r.recommendation}
                    </p>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ==================== TAB 3: FY 2025-26 TAX COMPARATOR ==================== */}
      {tab === "tax" && taxResult && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Income & Old-Regime Deductions ({taxResult.financial_year})</CardTitle>
              <CardDescription>
                Adjust annual numbers and click Compare or Save to Profile
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-slate-400">Annual Gross Salary / Income (₹)</label>
                <Input
                  type="number"
                  value={profileDraft.annual_gross_income}
                  onChange={(e) =>
                    setProfileDraft({ ...profileDraft, annual_gross_income: Number(e.target.value) })
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Sec 80C (max ₹1.5L)</label>
                  <Input
                    type="number"
                    value={profileDraft.deduction_80c}
                    onChange={(e) =>
                      setProfileDraft({ ...profileDraft, deduction_80c: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">NPS 80CCD(1B) (max ₹50k)</label>
                  <Input
                    type="number"
                    value={profileDraft.deduction_80ccd_1b}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        deduction_80ccd_1b: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Sec 80D Self (max ₹25k)</label>
                  <Input
                    type="number"
                    value={profileDraft.deduction_80d_self}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        deduction_80d_self: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Sec 80D Parents</label>
                  <Input
                    type="number"
                    value={profileDraft.deduction_80d_parents}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        deduction_80d_parents: Number(e.target.value),
                      })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">HRA Exemption (₹/yr)</label>
                  <Input
                    type="number"
                    value={profileDraft.hra_exemption}
                    onChange={(e) =>
                      setProfileDraft({ ...profileDraft, hra_exemption: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Home Loan 24(b) (max ₹2L)</label>
                  <Input
                    type="number"
                    value={profileDraft.home_loan_interest_24b}
                    onChange={(e) =>
                      setProfileDraft({
                        ...profileDraft,
                        home_loan_interest_24b: Number(e.target.value),
                      })
                    }
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={profileDraft.parents_senior_citizen}
                  onChange={(e) =>
                    setProfileDraft({ ...profileDraft, parents_senior_citizen: e.target.checked })
                  }
                  className="rounded border-slate-700 bg-slate-900"
                />
                Parents are Senior Citizens (60+ yrs — unlocks ₹50,000 Sec 80D limit)
              </label>
              <div className="flex gap-2 pt-2">
                <Button onClick={handleRunTaxCompare} className="flex-1">
                  <Calculator className="h-4 w-4" /> Compare Regimes
                </Button>
                <Button variant="secondary" onClick={() => handleSaveProfile()} disabled={saving}>
                  <Save className="h-4 w-4" /> Save
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="space-y-4 lg:col-span-7">
            <Card className="border-emerald-500/35 bg-gradient-to-r from-emerald-950/35 to-[#0e1525]">
              <CardContent className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium uppercase tracking-wider text-emerald-400">
                      Recommended Regime
                    </div>
                    <div className="mt-0.5 text-2xl font-bold uppercase text-white">
                      {taxResult.recommended_regime} Tax Regime
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Annual Tax Saved</div>
                    <div className="tabular-nums text-2xl font-bold text-emerald-400">
                      {formatINR(taxResult.annual_tax_savings)}
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-xs text-slate-300">{taxResult.explanation}</p>
              </CardContent>
            </Card>

            <div className="grid gap-4 sm:grid-cols-2">
              {[taxResult.new_regime, taxResult.old_regime].map((reg) => {
                const isWinner = taxResult.recommended_regime === reg.regime;
                return (
                  <Card
                    key={reg.regime}
                    className={isWinner ? "border-emerald-500/40" : "border-slate-800"}
                  >
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <CardTitle className="uppercase">{reg.regime} Regime</CardTitle>
                        {isWinner && <Badge tone="emerald">Lower Tax</Badge>}
                      </div>
                      <div className="tabular-nums text-2xl font-bold text-white">
                        {formatINR(reg.total_tax)}
                        <span className="ml-1 text-xs font-normal text-slate-400">/ yr</span>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Total Deductions</span>
                        <span className="tabular-nums text-slate-200">
                          {formatINR(reg.total_deductions)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Taxable Income</span>
                        <span className="tabular-nums text-slate-200">
                          {formatINR(reg.taxable_income)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Sec 87A Rebate</span>
                        <span className="tabular-nums text-emerald-400">
                          -{formatINR(reg.rebate_87a)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">4% H&E Cess</span>
                        <span className="tabular-nums text-slate-200">
                          {formatINR(reg.cess_4pct)}
                        </span>
                      </div>
                      <div className="flex justify-between border-t border-slate-800 pt-1.5 font-semibold">
                        <span className="text-slate-300">Effective Tax Rate</span>
                        <span className="tabular-nums text-cyan-300">
                          {reg.effective_tax_rate}% ({formatINR(reg.monthly_tax_outgo)}/mo)
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Tax Liability vs Deductions (INR)</CardTitle>
              </CardHeader>
              <CardContent className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={taxBarData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickFormatter={(v) => formatINRCompact(v)}
                    />
                    <Tooltip
                      formatter={(val: number) => formatINR(val)}
                      contentStyle={{
                        backgroundColor: "#0f172a",
                        border: "1px solid #334155",
                        borderRadius: "8px",
                      }}
                    />
                    <Legend />
                    <Bar dataKey="Tax" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Deductions" fill="#06b6d4" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: STEP-UP SIP & FIRE ==================== */}
      {tab === "sip" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-emerald-400" />
                Step-Up SIP Parameters
              </CardTitle>
              <CardDescription>
                Models Indian inflation (~6%) & Equity LTCG (12.5% above ₹1.25L)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-400">Starting Monthly SIP</span>
                  <span className="tabular-nums font-semibold text-emerald-400">
                    {formatINR(sipParams.monthly_sip)}
                  </span>
                </div>
                <Input
                  type="number"
                  step={1000}
                  min={500}
                  value={sipParams.monthly_sip}
                  onChange={(e) =>
                    setSipParams({ ...sipParams, monthly_sip: Math.max(500, Number(e.target.value)) })
                  }
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="text-slate-400">Initial Lumpsum (₹)</span>
                  <span className="tabular-nums font-semibold text-slate-200">
                    {formatINRCompact(sipParams.initial_lumpsum)}
                  </span>
                </div>
                <Input
                  type="number"
                  step={25000}
                  min={0}
                  value={sipParams.initial_lumpsum}
                  onChange={(e) =>
                    setSipParams({ ...sipParams, initial_lumpsum: Math.max(0, Number(e.target.value)) })
                  }
                />
              </div>

              {[
                { key: "annual_step_up_pct", label: "Annual Step-Up (%)", min: 0, max: 25, step: 1, suffix: "%" },
                { key: "expected_return_pct", label: "Expected Equity CAGR (%)", min: 6, max: 20, step: 0.5, suffix: "%" },
                { key: "inflation_pct", label: "Indian Inflation (%)", min: 3, max: 10, step: 0.5, suffix: "%" },
                { key: "years", label: "Investment Horizon (Years)", min: 3, max: 35, step: 1, suffix: " yrs" },
              ].map((s) => (
                <div key={s.key}>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-slate-400">{s.label}</span>
                    <span className="tabular-nums font-semibold text-cyan-300">
                      {sipParams[s.key as keyof typeof sipParams]}
                      {s.suffix}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={sipParams[s.key as keyof typeof sipParams]}
                    onChange={(e) =>
                      setSipParams({ ...sipParams, [s.key]: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500"
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="space-y-4 lg:col-span-8">
            {sipResult && (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Card>
                    <CardHeader className="pb-1">
                      <CardDescription>Total Invested</CardDescription>
                      <div className="tabular-nums text-xl font-bold text-slate-100">
                        {formatINRCompact(sipResult.total_invested)}
                      </div>
                    </CardHeader>
                  </Card>
                  <Card className="border-emerald-500/30">
                    <CardHeader className="pb-1">
                      <CardDescription>Projected Corpus</CardDescription>
                      <div className="tabular-nums text-xl font-bold text-emerald-400">
                        {formatINRCompact(sipResult.final_nominal_corpus)}
                      </div>
                    </CardHeader>
                  </Card>
                  <Card>
                    <CardHeader className="pb-1">
                      <CardDescription>Today&apos;s Purchasing Power</CardDescription>
                      <div className="tabular-nums text-xl font-bold text-cyan-300">
                        {formatINRCompact(sipResult.final_real_corpus)}
                      </div>
                    </CardHeader>
                  </Card>
                  <Card>
                    <CardHeader className="pb-1">
                      <CardDescription>Est. Post-LTCG (12.5%)</CardDescription>
                      <div className="tabular-nums text-xl font-bold text-amber-300">
                        {formatINRCompact(sipResult.post_tax_corpus)}
                      </div>
                    </CardHeader>
                  </Card>
                </div>

                <Card>
                  <CardHeader>
                    <CardTitle>Wealth Compounding Curve (Nominal vs Inflation-Adjusted ₹)</CardTitle>
                    <CardDescription>
                      Est. Equity LTCG Tax on lump-sum exit: {formatINRCompact(sipResult.estimated_ltcg_tax)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={sipResult.yearly_breakdown}>
                        <defs>
                          <linearGradient id="nominalGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="realGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} tickFormatter={(y) => `Y${y}`} />
                        <YAxis
                          stroke="#94a3b8"
                          fontSize={11}
                          tickFormatter={(v) => formatINRCompact(v)}
                        />
                        <Tooltip
                          formatter={(val: number) => formatINRCompact(val)}
                          labelFormatter={(y) => `Year ${y}`}
                          contentStyle={{
                            backgroundColor: "#0f172a",
                            border: "1px solid #334155",
                            borderRadius: "8px",
                          }}
                        />
                        <Legend />
                        <Area
                          type="monotone"
                          dataKey="nominal_corpus"
                          name="Nominal Corpus"
                          stroke="#10b981"
                          strokeWidth={2}
                          fill="url(#nominalGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="real_corpus_today_inr"
                          name="Inflation-Adjusted (Today's ₹)"
                          stroke="#06b6d4"
                          strokeWidth={2}
                          fill="url(#realGrad)"
                        />
                        <Area
                          type="monotone"
                          dataKey="total_invested"
                          name="Total Principal Invested"
                          stroke="#94a3b8"
                          strokeDasharray="4 4"
                          fill="none"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
