"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import {
  api,
  type AdvisorMessage,
  type AdvisorSession,
} from "@/lib/api";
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

const STARTER_PROMPTS = [
  "Audit my Indian tax regime, emergency fund & insurance gaps.",
  "How should I split my monthly SIP across Nifty 50, Flexi-Cap, Debt & Gold ETF?",
  "Review my NSE watchlist concentration and risk exposure.",
  "Create a 10-year Step-Up SIP roadmap to reach ₹2 Crore inflation-adjusted.",
];

export default function AdvisorPage() {
  const [sessions, setSessions] = useState<AdvisorSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AdvisorMessage[]>([]);
  const [contextSnapshot, setContextSnapshot] = useState<Record<string, unknown> | null>(null);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadSessions = async () => {
    try {
      const list = await api.listAdvisorSessions();
      setSessions(list);
      if (list.length > 0 && activeSessionId === null) {
        selectSession(list[0].id);
      }
    } catch {
      // handled on send
    }
  };

  const selectSession = async (id: number) => {
    setActiveSessionId(id);
    try {
      const detail = await api.getAdvisorSession(id);
      setMessages(detail.messages);
    } catch {
      setMessages([]);
    }
  };

  useEffect(() => {
    loadSessions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setSending(true);
    if (!customText) setInput("");

    // Optimistic user bubble
    const tempUser: AdvisorMessage = {
      id: Date.now(),
      role: "user",
      content: text,
      action_items: [],
      ai_powered: false,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUser]);

    try {
      const res = await api.sendAdvisorMessage({
        session_id: activeSessionId ?? undefined,
        message: text,
      });
      setActiveSessionId(res.session.id);
      setContextSnapshot(res.context_snapshot);
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempUser.id),
        res.user_message,
        res.assistant_message,
      ]);
      setSessions((prev) => [
        res.session,
        ...prev.filter((s) => s.id !== res.session.id),
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempUser.id));
      setError(err instanceof Error ? err.message : "Failed to reach Wealth Advisor");
    } finally {
      setSending(false);
    }
  };

  const handleNewSession = () => {
    setActiveSessionId(null);
    setMessages([]);
    setError(null);
  };

  const handleDeleteSession = async (id: number) => {
    await api.deleteAdvisorSession(id);
    const remaining = sessions.filter((s) => s.id !== id);
    setSessions(remaining);
    if (activeSessionId === id) {
      if (remaining[0]) selectSession(remaining[0].id);
      else handleNewSession();
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge tone="violet" className="mb-2">
            <Sparkles className="h-3 w-3" /> Context-Aware Indian Wealth Coach
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            AI Personal Wealth Advisor
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Automatically reads your saved INR budget, FY 2025-26 tax profile, insurance gaps, and NSE/BSE watchlist.
          </p>
        </div>

        <Button variant="secondary" size="sm" onClick={handleNewSession}>
          <MessageSquarePlus className="h-4 w-4" /> New Consultation
        </Button>
      </div>

      {/* Live Context Pill Strip */}
      {contextSnapshot && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-950/15 px-3.5 py-2 text-xs text-emerald-200">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <span className="font-medium text-emerald-300">Live Profile Synced:</span>
          <Badge tone="emerald">Health {String(contextSnapshot.health_score)}/100</Badge>
          <Badge tone="cyan">
            Savings {String(contextSnapshot.savings_rate_pct)}%
          </Badge>
          <Badge tone="violet">
            Tax: {String(contextSnapshot.optimal_tax_regime).toUpperCase()} Regime
          </Badge>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Sessions Sidebar */}
        <Card className="lg:col-span-3 h-fit">
          <CardHeader className="pb-2">
            <CardTitle>Consultations ({sessions.length})</CardTitle>
            <CardDescription>Persisted locally in SQLite</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500">No conversations yet.</p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => selectSession(s.id)}
                  className={cn(
                    "group flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer transition",
                    activeSessionId === s.id
                      ? "border-violet-500/40 bg-violet-950/25 text-white"
                      : "border-slate-800 bg-slate-900/50 text-slate-400 hover:text-slate-100"
                  )}
                >
                  <span className="truncate font-medium">{s.title}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSession(s.id);
                    }}
                    className="rounded p-0.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                    title="Delete session"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Main Chat Panel */}
        <Card className="flex h-[640px] flex-col lg:col-span-9">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30">
                  <Bot className="h-6 w-6" />
                </div>
                <h2 className="mt-3 text-base font-semibold text-white">
                  Ask anything about your Indian finances
                </h2>
                <p className="mt-1 max-w-md text-xs text-slate-400">
                  Every prompt is automatically grounded in your saved INR budget, safety-net thumb rules, tax regime, and NSE watchlist.
                </p>
                <div className="mt-5 grid w-full max-w-2xl gap-2 sm:grid-cols-2">
                  {STARTER_PROMPTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => handleSend(p)}
                      className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-left text-xs text-slate-300 transition hover:border-violet-500/40 hover:bg-slate-900 cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    "flex gap-3",
                    m.role === "user" ? "justify-end" : "justify-start"
                  )}
                >
                  {m.role === "assistant" && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/20 text-violet-300">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={cn(
                      "max-w-[85%] rounded-xl px-4 py-3 text-sm",
                      m.role === "user"
                        ? "bg-emerald-500 text-slate-950 font-medium"
                        : "border border-slate-800 bg-slate-900/80 text-slate-200"
                    )}
                  >
                    <div className="whitespace-pre-wrap leading-relaxed">{m.content}</div>

                    {m.role === "assistant" && m.action_items.length > 0 && (
                      <div className="mt-3 rounded-lg border border-emerald-500/20 bg-emerald-950/20 p-3">
                        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                          Recommended Next Steps
                        </div>
                        <ul className="space-y-1.5 text-xs text-emerald-100">
                          {m.action_items.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {m.role === "user" && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                Analyzing your INR profile &amp; drafting personalized guidance...
              </div>
            )}
            <div ref={endRef} />
          </div>

          {error && (
            <div className="mx-5 mb-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2 border-t border-slate-800 p-4"
          >
            <Input
              placeholder="Ask about your SIP allocation, FY 2025-26 tax savings, term cover, or NSE stocks..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              className="flex-1"
            />
            <Button type="submit" disabled={sending || !input.trim()}>
              <Send className="h-4 w-4" /> Send
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
