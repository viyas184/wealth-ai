"use client";

import React, { useEffect, useState } from "react";
import {
  ExternalLink,
  Newspaper,
  RefreshCw,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { api, type NewsFeedResponse } from "@/lib/api";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const SECTORS = [
  "All",
  "Macro & RBI",
  "Banking & BFSI",
  "IT & Tech",
  "Equities & Markets",
  "Mutual Funds & SIP",
  "Tax & Policy",
  "Commodities & Energy",
];

export default function NewsPage() {
  const [sector, setSector] = useState("All");
  const [feed, setFeed] = useState<NewsFeedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadFeed = async (sec: string, force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    try {
      const data = await api.getNewsFeed(sec, force);
      setFeed(data);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadFeed(sector, false);
  }, [sector]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <Badge tone="cyan" className="mb-2">
            <Newspaper className="h-3 w-3" /> Indian Financial Market Intelligence
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            India Market News &amp; Sentiment Pulse
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Aggregated Economic Times, LiveMint &amp; Moneycontrol feeds tagged with sentiment and retail investor impact.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {feed && (
            <Badge
              tone={
                feed.market_mood === "Constructive"
                  ? "emerald"
                  : feed.market_mood === "Cautious"
                  ? "rose"
                  : "amber"
              }
            >
              Market Mood: {feed.market_mood}
            </Badge>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => loadFeed(sector, true)}
            disabled={refreshing}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} /> Refresh Feed
          </Button>
        </div>
      </div>

      {/* Sector Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {SECTORS.map((s) => (
          <button
            key={s}
            onClick={() => setSector(s)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer",
              sector === s
                ? "border-emerald-500/50 bg-emerald-500 text-slate-950"
                : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
            )}
          >
            {s}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-xl bg-slate-800/40" />
          ))}
        </div>
      ) : !feed || feed.articles.length === 0 ? (
        <Card className="border-dashed border-slate-700">
          <CardContent className="p-8 text-center text-sm text-slate-400">
            No news items matched the &ldquo;{sector}&rdquo; filter. Try selecting &ldquo;All&rdquo;.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Sources: {feed.sources_used.join(" • ")}</span>
            <span className="inline-flex items-center gap-1 text-cyan-400">
              <Sparkles className="h-3 w-3" />
              {feed.ai_powered ? "Gemini Sentiment & Retail Impact" : "Heuristic Sentiment Tagging"}
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {feed.articles.map((art) => {
              const tone =
                art.sentiment === "Bullish"
                  ? "emerald"
                  : art.sentiment === "Bearish"
                  ? "rose"
                  : "default";
              return (
                <Card key={art.id} className="flex flex-col justify-between">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone="violet">{art.sector}</Badge>
                      <Badge tone={tone}>
                        {art.sentiment === "Bullish" && <TrendingUp className="h-3 w-3" />}
                        {art.sentiment === "Bearish" && <TrendingDown className="h-3 w-3" />}
                        {art.sentiment}
                      </Badge>
                    </div>
                    <CardTitle className="mt-2 text-base leading-snug text-white">
                      <a
                        href={art.url}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-emerald-300 transition"
                      >
                        {art.title}
                      </a>
                    </CardTitle>
                    <CardDescription>
                      {art.source} • {art.published_at}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="text-xs leading-relaxed text-slate-300">{art.summary}</p>
                    <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/15 p-3 text-xs text-emerald-200/90">
                      <span className="font-semibold text-emerald-400">
                        Retail Investor Impact:{" "}
                      </span>
                      {art.retail_impact}
                    </div>
                    <a
                      href={art.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-cyan-400 hover:underline"
                    >
                      Read Full Coverage <ExternalLink className="h-3 w-3" />
                    </a>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
