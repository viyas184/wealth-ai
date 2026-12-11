"""YouTube Finfluencer Transcript Extraction & Indian Reality Check Analyzer."""

from __future__ import annotations

import logging
import re
from typing import List, Optional, Tuple
from urllib.parse import parse_qs, urlparse

import httpx

from app.schemas import ClaimRealityCheck, FinfluencerGeminiSchema
from app.services.gemini_client import gemini_service

logger = logging.getLogger(__name__)

_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def extract_youtube_video_id(url_or_id: str) -> Optional[str]:
    """Extract 11-character YouTube video ID from standard, short, embed, or Shorts URLs."""
    raw = url_or_id.strip()
    if _VIDEO_ID_RE.match(raw):
        return raw

    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    if host in {"youtu.be", "www.youtu.be"}:
        candidate = parsed.path.lstrip("/").split("/")[0]
        return candidate if _VIDEO_ID_RE.match(candidate) else None

    if "youtube.com" in host:
        qs = parse_qs(parsed.query)
        if "v" in qs and _VIDEO_ID_RE.match(qs["v"][0]):
            return qs["v"][0]
        parts = [p for p in parsed.path.split("/") if p]
        for idx, segment in enumerate(parts):
            if segment in {"shorts", "embed", "live", "v"} and idx + 1 < len(parts):
                if _VIDEO_ID_RE.match(parts[idx + 1]):
                    return parts[idx + 1]

    return None


def fetch_youtube_oembed_metadata(youtube_url: str) -> Tuple[str, str]:
    """Fetch public video title and channel name via YouTube oEmbed without API key."""
    try:
        resp = httpx.get(
            "https://www.youtube.com/oembed",
            params={"url": youtube_url, "format": "json"},
            timeout=6.0,
        )
        if resp.status_code == 200:
            data = resp.json()
            return (
                data.get("title") or "YouTube Finance Video",
                data.get("author_name") or "YouTube Creator",
            )
    except Exception as exc:
        logger.debug("YouTube oEmbed lookup failed: %s", exc)
    return ("YouTube Finance Video", "YouTube Creator")


def fetch_youtube_transcript(video_id: str) -> Tuple[str, str]:
    """Fetch transcript text and detected language via youtube-transcript-api (v0.6 & v1.x compatible)."""
    from youtube_transcript_api import YouTubeTranscriptApi

    preferred_langs = ["en", "en-IN", "en-US", "en-GB", "hi"]

    # Compatibility with youtube-transcript-api >= 1.0 (instance methods) and 0.6.x (classmethods)
    try:
        if hasattr(YouTubeTranscriptApi, "fetch"):
            api = YouTubeTranscriptApi()
            fetched = api.fetch(video_id, languages=preferred_langs)
            text = " ".join(
                (snippet.text if hasattr(snippet, "text") else snippet.get("text", "")).strip()
                for snippet in fetched
            )
            lang = getattr(fetched, "language_code", "en") or "en"
            if text.strip():
                return text.strip(), lang
    except Exception:
        # Try listing available transcripts in v1.x
        try:
            if hasattr(YouTubeTranscriptApi, "list"):
                api = YouTubeTranscriptApi()
                tlist = api.list(video_id)
                first = next(iter(tlist))
                fetched = first.fetch()
                text = " ".join(
                    (s.text if hasattr(s, "text") else s.get("text", "")).strip() for s in fetched
                )
                return text.strip(), getattr(first, "language_code", "auto")
        except Exception:
            pass

    # Fallback for youtube-transcript-api 0.6.x static API
    if hasattr(YouTubeTranscriptApi, "get_transcript"):
        try:
            items = YouTubeTranscriptApi.get_transcript(video_id, languages=preferred_langs)
            text = " ".join(item.get("text", "").strip() for item in items)
            if text.strip():
                return text.strip(), "en"
        except Exception:
            if hasattr(YouTubeTranscriptApi, "list_transcripts"):
                tlist = YouTubeTranscriptApi.list_transcripts(video_id)
                first = next(iter(tlist))
                items = first.fetch()
                text = " ".join(item.get("text", "").strip() for item in items)
                return text.strip(), getattr(first, "language_code", "auto")

    raise ValueError(
        "Could not extract captions automatically for this YouTube video (captions may be disabled or private). "
        "Please paste the transcript in the 'Paste Transcript' tab to run the Reality Check."
    )


def _heuristic_finfluencer_audit(transcript: str, title: str) -> FinfluencerGeminiSchema:
    """Deterministic fallback auditor used when GEMINI_API_KEY is not configured."""
    lower = f"{title} {transcript}".lower()

    hype_patterns = [
        ("guaranteed", "Uses 'guaranteed return' language — violates SEBI investment communication norms."),
        ("100%", "Claims 100% certainty or accuracy, which does not exist in equity/F&O markets."),
        ("multibagger", "Promotes 'multibagger' framing that often triggers FOMO and survivorship bias."),
        ("crorepati", "Uses rapid 'crorepati' wealth hook — check inflation-adjusted realism and required capital."),
        ("secret", "Frames standard finance mechanics as a 'hidden secret' or loophole."),
        ("option buying", "Highlights F&O / option buying; SEBI studies show ~90%+ of retail F&O traders lose money."),
        ("intraday", "Focuses on intraday trading where brokerage, STT, and slippage heavily erode retail returns."),
        ("zero tax", "Claims 'zero tax' hacks — verify compliance with Indian Income Tax Act & GAAR rules."),
        ("course", "Contains potential course/workshop funneling or monetization cues."),
        ("telegram", "References Telegram/WhatsApp groups — major red flag for unregistered advisory/pump-and-dump."),
    ]

    red_flags: List[str] = []
    hype_hits = 0
    for kw, msg in hype_patterns:
        if kw in lower:
            red_flags.append(msg)
            hype_hits += 1

    has_disclaimer = any(w in lower for w in ["sebi", "disclaimer", "not financial advice", "educational purpose", "market risk"])
    if not has_disclaimer:
        red_flags.append("No explicit SEBI registration disclosure or risk disclaimer detected in the transcript.")

    hype_score = min(95, 22 + hype_hits * 15)
    credibility_score = max(18, min(88, 76 - hype_hits * 11 + (8 if has_disclaimer else -10)))

    if credibility_score >= 70 and hype_score <= 40:
        verdict = "Educational & Balanced"
    elif hype_score >= 65 or credibility_score < 45:
        verdict = "High Hype / Clickbait"
    else:
        verdict = "Verify Before Acting"

    claims: List[ClaimRealityCheck] = []
    if any(k in lower for k in ["sip", "mutual fund", "nifty", "index fund"]):
        claims.append(
            ClaimRealityCheck(
                claim="Long-term Mutual Fund / Index SIP compounding claim detected.",
                category="Mutual Fund / SIP",
                verdict="Partially True",
                reality_check="Broad Indian equity indices (NIFTY 50) have historically delivered ~11-13% CAGR over 10+ year rolling horizons, but returns are non-linear and never guaranteed.",
                indian_context="Factor in 6% Indian inflation, expense ratios (Direct vs Regular), and 12.5% LTCG tax above ₹1.25L/year.",
            )
        )
    if any(k in lower for k in ["option", "f&o", "futures", "intraday", "trading"]):
        claims.append(
            ClaimRealityCheck(
                claim="Active trading / F&O profit potential discussed.",
                category="F&O / Trading",
                verdict="Misleading",
                reality_check="Short-term F&O and intraday strategies suffer from high transaction costs, STT, theta decay, and institutional competition.",
                indian_context="SEBI's official retail F&O study found >90% of individual F&O traders incurred net losses after transaction costs.",
            )
        )
    if any(k in lower for k in ["tax", "80c", "regime", "deduction", "hra"]):
        claims.append(
            ClaimRealityCheck(
                claim="Indian Income Tax optimization / deduction claim detected.",
                category="Tax Hack",
                verdict="Partially True",
                reality_check="Deductions like 80C, 80D, and HRA only apply under the Old Tax Regime; many salaried Indians now pay less under the FY 2025-26 New Regime.",
                indian_context="Compare total tax under New Regime (₹12L Sec 87A rebate + ₹75k std deduction) vs Old Regime before locking money in 80C products.",
            )
        )
    if any(k in lower for k in ["ulip", "lic", "endowment", "money back", "insurance"]):
        claims.append(
            ClaimRealityCheck(
                claim="Insurance-linked investment / ULIP product mentioned.",
                category="Insurance / ULIP",
                verdict="Partially True",
                reality_check="Bundled endowment/ULIP policies typically carry high mortality/allocation charges and deliver ~5-7% XIRR compared to pure term + index fund.",
                indian_context="Indian personal finance thumb rule: keep pure term insurance (15x income) separate from wealth-building investments.",
            )
        )

    if not claims:
        claims.append(
            ClaimRealityCheck(
                claim="General financial commentary extracted from video transcript.",
                category="Personal Finance",
                verdict="Unverifiable",
                reality_check="Running in offline heuristic mode (add GEMINI_API_KEY in .env for deep claim-by-claim Gemini verification).",
                indian_context="Cross-check all stock/MF claims against NSE/BSE filings, AMFI factsheets, and SEBI registered advisories.",
            )
        )

    return FinfluencerGeminiSchema(
        credibility_score=credibility_score,
        hype_score=hype_score,
        verdict=verdict,
        sebi_compliance_note=(
            "Risk/educational disclaimer phrases were detected, though investors should still verify SEBI RIA/RA registration."
            if has_disclaimer
            else "Missing clear SEBI registration / market-risk disclaimer. Treat stock or return claims with caution."
        ),
        summary=(
            f"Heuristic audit of '{title}': Credibility {credibility_score}/100, Hype {hype_score}/100. "
            "Configure GEMINI_API_KEY in .env to enable deep Gemini Structured Output claim extraction and quantitative fact-checking."
        ),
        red_flags=red_flags[:6],
        claims=claims,
        takeaways=[
            "Verify whether the creator is a SEBI-registered Research Analyst (RA) or Investment Adviser (RIA) before acting on stock tips.",
            "Always stress-test return claims against Indian inflation (~6%) and LTCG/STCG taxation.",
            "Favor low-cost Direct-plan mutual funds / index ETFs over high-hype thematic or F&O strategies.",
        ],
    )


def analyze_finfluencer_transcript(
    transcript: str,
    title: str,
    channel_name: str,
) -> Tuple[FinfluencerGeminiSchema, bool]:
    """Run Gemini Structured Output audit on a transcript, with graceful heuristic fallback."""
    cleaned_transcript = re.sub(r"\s+", " ", transcript).strip()
    truncated = cleaned_transcript[:18000]

    system_instruction = (
        "You are a cynical, objective, quantitative Indian Financial Auditor and SEBI-aware Investor Protection Analyst. "
        "Audit YouTube 'finfluencer' transcripts for Indian retail investors. Expose clickbait, guaranteed-return promises, "
        "cherry-picked backtests, survivorship bias, F&O risk downplaying, mis-sold ULIPs/endowments, and half-baked Indian tax hacks. "
        "Reference real Indian financial rules (SEBI F&O retail loss stats, 12.5% LTCG / 20% STCG, FY 2025-26 New vs Old tax regime, "
        "Direct vs Regular MF plans, RBI/NSE/BSE facts). Return strictly valid JSON matching the schema."
    )

    prompt = (
        f"Video Title: {title}\n"
        f"Channel: {channel_name}\n\n"
        f"Transcript:\n{truncated}\n\n"
        "Extract 3 to 6 concrete financial claims made in this video and produce a thorough Reality Check audit."
    )

    ai_result = gemini_service.generate_structured(
        prompt=prompt,
        response_schema=FinfluencerGeminiSchema,
        system_instruction=system_instruction,
        temperature=0.2,
    )
    if ai_result is not None:
        return ai_result, True

    return _heuristic_finfluencer_audit(truncated, title), False
