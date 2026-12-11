"use client";

import React, { useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Flame,
  HelpCircle,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Youtube,
} from "lucide-react";
import { api, type ClaimRealityCheck, type FinfluencerAudit } from "@/lib/api";
import { formatShortDate } from "@/lib/formatters";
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
  Textarea,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const SAMPLE_TRANSCRIPTS = [
  {
    label: "Test: Hype F&O Video",
    title: "Secret 100% Guaranteed Option Buying Strategy to Become Crorepati!",
    channel: "Turbo Traders India",
    transcript:
      "Vanakkam Nanbaa ! Today I am sharing a secret intraday option buying strategy that gives guaranteed 100% return every month on Bank Nifty expiry. Forget boring mutual fund SIPs! Join my Telegram channel in the description and buy my weekend F&O mastery course before midnight to double your capital with zero risk.",
  },
  {
    label: "Test: Balanced Index SIP",
    title: "Nifty 50 Direct Index Fund SIP vs Active Funds — Honest Reality Check",
    channel: "Rational Rupee Education",
    transcript:
      "Disclaimer: I am not a SEBI registered investment adviser and this video is strictly for educational purposes. Mutual funds are subject to market risk. Over rolling 10-year horizons, low-cost Direct Nifty 50 index funds have beaten many regular active funds largely due to lower expense ratios. Remember to maintain a 6-month emergency fund and pure term insurance before starting equity SIPs, and factor in 12.5% LTCG tax above 1.25 lakh rupees.",
  },
];

function claimBadge(verdict: ClaimRealityCheck["verdict"]) {
  switch (verdict) {
    case "Verified":
      return { tone: "emerald" as const, icon: CheckCircle2 };
    case "Partially True":
      return { tone: "amber" as const, icon: AlertTriangle };
    case "Misleading":
      return { tone: "rose" as const, icon: AlertOctagon };
    default:
      return { tone: "default" as const, icon: HelpCircle };
  }
}

export default function FinfluencerLabPage() {
  const [mode, setMode] = useState<"url" | "transcript">("url");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [manualTitle, setManualTitle] = useState("");
  const [manualChannel, setManualChannel] = useState("");
  const [manualTranscript, setManualTranscript] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<FinfluencerAudit[]>([]);
  const [selected, setSelected] = useState<FinfluencerAudit | null>(null);

  const loadHistory = async () => {
    try {
      const list = await api.getAuditHistory();
      setHistory(list);
      if (!selected && list.length > 0) {
        setSelected(list[0]);
      }
    } catch {
      // handled in UI
    }
  };

  useEffect(() => {
    loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await api.analyzeYouTube(
        mode === "url"
          ? { youtube_url: youtubeUrl }
          : {
              manual_transcript: manualTranscript,
              title: manualTitle || undefined,
              channel_name: manualChannel || undefined,
              youtube_url: youtubeUrl || undefined,
            }
      );
      setSelected(result);
      setHistory((prev) => [result, ...prev.filter((i) => i.id !== result.id)]);
      if (mode === "url") setYoutubeUrl("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze video");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    await api.deleteAudit(id);
    const updated = history.filter((h) => h.id !== id);
    setHistory(updated);
    if (selected?.id === id) {
      setSelected(updated[0] || null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge tone="amber" className="mb-2">
          <ShieldAlert className="h-3 w-3" /> SEBI-Aware Finfluencer Reality Check Lab
        </Badge>
        <h1 className="text-2xl font-bold tracking-tight text-white">
          YouTube Finfluencer Analyzer
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Extract YouTube captions (English/Hindi), detect clickbait & guaranteed-return red flags, and audit every stock, F&amp;O, ULIP, or tax claim against Indian market reality.
        </p>
      </div>

      {/* Submission Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setMode("url")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer",
                  mode === "url"
                    ? "bg-emerald-500 text-slate-950"
                    : "border border-slate-700 bg-slate-900 text-slate-300"
                )}
              >
                <Youtube className="h-3.5 w-3.5" /> YouTube URL
              </button>
              <button
                type="button"
                onClick={() => setMode("transcript")}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer",
                  mode === "transcript"
                    ? "bg-emerald-500 text-slate-950"
                    : "border border-slate-700 bg-slate-900 text-slate-300"
                )}
              >
                <FileText className="h-3.5 w-3.5" /> Paste Transcript
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_TRANSCRIPTS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => {
                    setMode("transcript");
                    setManualTitle(s.title);
                    setManualChannel(s.channel);
                    setManualTranscript(s.transcript);
                  }}
                  className="rounded-md border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[11px] text-cyan-300 hover:border-cyan-500/40 cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAnalyze} className="space-y-3">
            {mode === "url" ? (
              <div className="flex flex-col gap-3 sm:flex-row">
                <Input
                  placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
                  value={youtubeUrl}
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  required
                  className="flex-1"
                />
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Auditing Transcript...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Run Reality Check
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    placeholder="Video Title (optional)"
                    value={manualTitle}
                    onChange={(e) => setManualTitle(e.target.value)}
                  />
                  <Input
                    placeholder="Creator / Channel Name (optional)"
                    value={manualChannel}
                    onChange={(e) => setManualChannel(e.target.value)}
                  />
                </div>
                <Textarea
                  rows={4}
                  placeholder="Paste the YouTube video transcript or claims here..."
                  value={manualTranscript}
                  onChange={(e) => setManualTranscript(e.target.value)}
                  required
                />
                <Button type="submit" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Running Audit...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Audit Transcript
                    </>
                  )}
                </Button>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Main Split: Active Reality Check Report + Saved History */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          {selected ? (
            <>
              {/* Scoreboard Card */}
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          tone={
                            selected.credibility_score >= 68
                              ? "emerald"
                              : selected.hype_score >= 65
                              ? "rose"
                              : "amber"
                          }
                        >
                          {selected.verdict}
                        </Badge>
                        <Badge tone={selected.ai_powered ? "cyan" : "default"}>
                          {selected.ai_powered ? "Gemini Structured Audit" : "Heuristic Audit"}
                        </Badge>
                      </div>
                      <CardTitle className="mt-2 text-lg text-white">{selected.title}</CardTitle>
                      <CardDescription>
                        {selected.channel_name} • Audited {formatShortDate(selected.created_at)}
                        {selected.youtube_url.startsWith("http") && (
                          <a
                            href={selected.youtube_url}
                            target="_blank"
                            rel="noreferrer"
                            className="ml-2 inline-flex items-center gap-1 text-cyan-400 hover:underline"
                          >
                            Watch <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-slate-300">
                          <ShieldCheck className="h-4 w-4 text-emerald-400" />
                          Credibility Score
                        </span>
                        <span className="tabular-nums text-base font-bold text-emerald-400">
                          {selected.credibility_score}/100
                        </span>
                      </div>
                      <ProgressBar
                        value={selected.credibility_score}
                        barClassName={
                          selected.credibility_score >= 65
                            ? "bg-emerald-400"
                            : selected.credibility_score >= 45
                            ? "bg-amber-400"
                            : "bg-rose-500"
                        }
                      />
                    </div>

                    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 font-medium text-slate-300">
                          <Flame className="h-4 w-4 text-rose-400" />
                          Hype / Clickbait Meter
                        </span>
                        <span className="tabular-nums text-base font-bold text-rose-400">
                          {selected.hype_score}/100
                        </span>
                      </div>
                      <ProgressBar
                        value={selected.hype_score}
                        barClassName={
                          selected.hype_score >= 65
                            ? "bg-rose-500"
                            : selected.hype_score >= 40
                            ? "bg-amber-400"
                            : "bg-cyan-400"
                        }
                      />
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-200">{selected.summary}</p>

                  <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/20 p-3 text-xs text-cyan-200">
                    <strong className="font-semibold text-cyan-300">SEBI Compliance Check: </strong>
                    {selected.sebi_compliance_note}
                  </div>

                  {selected.red_flags.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                        Detected Red Flags & Biases ({selected.red_flags.length})
                      </div>
                      <ul className="space-y-1.5">
                        {selected.red_flags.map((flag, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 rounded-lg border border-rose-500/20 bg-rose-950/15 px-3 py-2 text-xs text-rose-200"
                          >
                            <AlertOctagon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                            <span>{flag}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Claim-by-Claim Reality Check Cards */}
              <div className="space-y-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
                  Claim-by-Claim Reality Check Cards ({selected.claims.length})
                </h2>
                {selected.claims.map((claim, idx) => {
                  const meta = claimBadge(claim.verdict);
                  const Icon = meta.icon;
                  return (
                    <Card key={idx} className="border-slate-800/90">
                      <CardContent className="p-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge tone="violet">{claim.category}</Badge>
                          <Badge tone={meta.tone}>
                            <Icon className="h-3 w-3" /> {claim.verdict}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium text-white">&ldquo;{claim.claim}&rdquo;</p>
                        <div className="rounded-lg bg-slate-900/80 p-3 text-xs text-slate-300">
                          <span className="font-semibold text-slate-100">Reality Check: </span>
                          {claim.reality_check}
                        </div>
                        <div className="text-xs text-emerald-300/90">
                          <span className="font-semibold text-emerald-400">Indian Context: </span>
                          {claim.indian_context}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              {/* Takeaways */}
              {selected.takeaways.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Actionable Investor Takeaways</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2 text-xs text-slate-300">
                      {selected.takeaways.map((t, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>{t}</span>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              )}
            </>
          ) : (
            <Card className="border-dashed border-slate-700">
              <CardContent className="p-10 text-center">
                <ShieldAlert className="mx-auto h-10 w-10 text-amber-400/70" />
                <h3 className="mt-3 text-base font-semibold text-white">
                  Ready to Fact-Check Indian Finfluencers
                </h3>
                <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                  Paste any YouTube URL above or try one of the quick sample transcripts to generate a Credibility Score, Hype Meter, and SEBI-aware Reality Check Cards.
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* History Column */}
        <Card className="lg:col-span-4 h-fit">
          <CardHeader>
            <CardTitle>Audit History ({history.length})</CardTitle>
            <CardDescription>Saved locally in SQLite</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">Audited videos will appear here.</p>
            ) : (
              history.map((item) => (
                <div
                  key={item.id}
                  onClick={() => setSelected(item)}
                  className={cn(
                    "group flex items-start justify-between gap-2 rounded-lg border p-3 transition cursor-pointer",
                    selected?.id === item.id
                      ? "border-emerald-500/40 bg-emerald-950/20"
                      : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-slate-100">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{item.channel_name}</div>
                    <div className="mt-1.5 flex gap-1.5">
                      <Badge tone={item.credibility_score >= 65 ? "emerald" : "amber"}>
                        Cred {item.credibility_score}
                      </Badge>
                      <Badge tone={item.hype_score >= 60 ? "rose" : "default"}>
                        Hype {item.hype_score}
                      </Badge>
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(item.id);
                    }}
                    className="rounded p-1 text-slate-500 opacity-70 hover:bg-rose-500/15 hover:text-rose-400 hover:opacity-100 cursor-pointer"
                    title="Delete audit"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
