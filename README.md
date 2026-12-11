# Wealth AI (India) — Personal Wealth, NSE/BSE Quant & Finfluencer Reality Check

<p align="center">
  <strong>A Local-First, Quantitative Personal Wealth & Investor Protection Platform Engineered Exclusively for the Indian Financial Ecosystem (INR ₹)</strong>
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16%2B_App_Router-000000?style=flat-square&logo=next.js" />
  <img alt="FastAPI" src="https://img.shields.io/badge/FastAPI-Python_3.11%2B-009688?style=flat-square&logo=fastapi&logoColor=white" />
  <img alt="Gemini SDK" src="https://img.shields.io/badge/Google_Gemini-google--genai_Structured_Outputs-4285F4?style=flat-square&logo=google" />
  <img alt="SQLite & Supabase" src="https://img.shields.io/badge/Storage-SQLite_Local--First_%E2%86%92_Supabase_Postgres-3ECF8E?style=flat-square&logo=sqlite" />
  <img alt="Indian Market" src="https://img.shields.io/badge/Market-NSE%2FBSE_%E2%80%A2_INR_%E2%82%B9_%E2%80%A2_SEBI--Aware-FF9933?style=flat-square" />
</p>

---

## Why Wealth AI Exists (And What Makes It Different)

Most personal finance tools in the market fall into one of three broken buckets:
1. **US-centric apps** (Mint, Monarch, Copilot) that use USD, 401(k)/Roth IRA rules, and Wall Street tickers—useless for Indian investors dealing with **Lakhs/Crores, Section 80C/80D/87A, Direct vs Regular Mutual Funds, LTCG 12.5%, and NSE/BSE `.NS`/`.BO` stocks**.
2. **Commission-driven Indian brokerage/distribution apps** that nudge retail users toward high-churn F&O trading, Regular-plan mutual funds, or bundled ULIP/endowment policies.
3. **Unverified YouTube "Finfluencers"** selling hype, cherry-picked backtests, and "guaranteed crorepati" strategies without SEBI risk disclosures.

**Wealth AI (India)** bridges all three gaps in one **privacy-first, zero-commission, quantitative cockpit** that runs locally on your own machine (with 1-line cloud portability to Supabase PostgreSQL).

---

## Uniqueness Matrix: Wealth AI vs. Market Alternatives

| Capability | Typical Indian Finance / Broker Apps | Generic US Wealth Apps | ChatGPT / Standalone AI Chat | **Wealth AI (India)** |
| --- | :---: | :---: | :---: | :---: |
| **Zero-Commission & Privacy-First (Local SQLite)** | No (cloud + sales funnels) | No (SaaS subscription + bank scraping) | No (ephemeral chat) | **Yes — 100% local DB, Supabase-ready** |
| **Built for India (INR ₹ Lakhs/Crores, NSE/BSE `.NS`/`.BO`)** | Partial | No (USD / NYSE only) | Manual prompting | **Native everywhere** |
| **SEBI-Aware YouTube Finfluencer Reality Check Lab** | No | No | Manual copy-paste | **Automated caption extraction + Credibility vs. Hype audit + Claim-by-Claim Reality Check cards** |
| **FY 2025–26 New vs. Old Indian Tax Regime Engine** | Static blog calculators | No | Often outdated slabs | **Live side-by-side engine (₹75k std ded, ₹12L Sec 87A + marginal relief, 80C/80D/NPS/HRA/24b)** |
| **Indian Safety-Net Thumb Rules Audit** | Rare / upsells ULIPs | US rules | Generic | **Automated audit: 6m Emergency Fund, 15x Pure Term, Metro/Non-Metro Health Cover, SIP & EMI ceilings** |
| **Statistical Price Forecasting + Quant Risk Engine** | Basic charts only | No | Hallucinates prices | **Real `yfinance` + `pandas` + `statsmodels` (Holt Damped Trend) + `scikit-learn` (Ridge) + 95% CI cone, Sharpe vs 7% India G-Sec, Beta vs NIFTY 50** |
| **Context-Injected AI Personal Wealth Coach** | Generic FAQ bot | Limited | No live portfolio memory | **Automatically reads your live SQLite budget, tax gaps, insurance cover & NSE watchlist** |
| **Graceful Offline / Zero-Key Quant Mode** | Requires login | Requires subscription | Requires API | **All quant, tax, SIP, chart, watchlist & RSS features work out-of-the-box even before adding an API key** |

---

## System Architecture

```mermaid
flowchart LR
    UI["Next.js 16+ App Router\nTypeScript • Tailwind v4 • Recharts"]
    API["FastAPI Backend\nPython 3.11+ • Pydantic v2 • Uvicorn"]
    DB[("SQLite via SQLAlchemy 2.0\n1-Line Swap to Supabase PostgreSQL")]
    AI["Google Gemini (google-genai)\nStrict Pydantic Structured Outputs"]
    QUANT["Quantitative Engine\npandas • numpy • statsmodels • scikit-learn"]
    DATA["Live Indian Market & Media\nyfinance (.NS/.BO) • youtube-transcript-api • ET/LiveMint/Moneycontrol RSS"]

    UI <-->|Typed REST JSON /api/v1| API
    API <--> DB
    API --> AI
    API --> QUANT
    API --> DATA
```

---

## Core Modules

### 1. Executive Wealth Command Center (`/`)
- Live top **Indian Benchmark Ticker Strip**: `NIFTY 50`, `SENSEX`, `BANK NIFTY`, `INDIA VIX`, and `GOLDBEES.NS`.
- Composite **0–100 Wealth Health Score**, monthly surplus/savings rate, optimal FY 2025–26 tax regime savings, live Indian safety-net status tiles, NSE/BSE watchlist pulse, and recent Finfluencer audits.

### 2. Indian Budget, FY 2025–26 Tax & Step-Up SIP Planner (`/budget`)
- **50/30/20 Cash-Flow Ledger:** Full CRUD tracking across Needs, Wants, Savings/SIP, EMIs, and Insurance with interactive Recharts Donut & Benchmark Bar visualizations.
- **Indian Thumb-Rule Reality Check Cards:** Automatically benchmarks your profile against 6-month liquid emergency buffers, 15× annual income pure term life cover, Metro vs. Non-Metro personal health cover (independent of corporate Mediclaim), ≥25% SIP discipline, and ≤30% EMI caps.
- **FY 2025–26 (AY 2026–27) Tax Comparator:** Side-by-side calculation of **New Regime** (₹75,000 standard deduction, ₹12L Section 87A rebate + marginal relief) vs. **Old Regime** (₹50,000 standard deduction, 80C, 80D Self/Parents including Senior Citizen ₹50k limit, NPS 80CCD(1B), HRA, Sec 24(b), plus 4% H&E Cess).
- **Step-Up SIP & FIRE Projector:** Interactive compounding curve showing Nominal Corpus, **Inflation-Adjusted Purchasing Power (Today's ₹)**, and **Post-LTCG Corpus** (accounting for India's 12.5% Equity LTCG tax above ₹1.25L exemption).

### 3. SEBI-Aware Finfluencer Reality Check Lab (`/finfluencer`)
- Paste any **YouTube URL** (standard, `youtu.be`, or Shorts) to auto-extract English/Hindi captions via `youtube-transcript-api`, or paste any transcript directly.
- Uses **Gemini Structured Outputs** (`response_schema=FinfluencerGeminiSchema`) to generate:
  - **Credibility Score (0–100)** vs. **Hype / Clickbait Meter (0–100)**
  - **SEBI Compliance Check** (detects missing RA/RIA disclosures & guaranteed-return violations)
  - **Bias & Red-Flag Detector** (F&O risk omission, survivorship bias, course/Telegram funneling, ULIP mis-selling)
  - **Claim-by-Claim Reality Check Cards** (`Verified` / `Partially True` / `Misleading` / `Unverifiable`) with quantitative Indian context
- Persists every audit locally in SQLite for future comparison.

### 4. NSE/BSE Market Trends & Quant Lab (`/market`)
- Search NSE (`.NS`), BSE (`.BO`), Index ETFs (`NIFTYBEES.NS`, `JUNIORBEES.NS`, `GOLDBEES.NS`), and benchmarks (`^NSEI`, `^BSESN`).
- **Interactive Multi-Layer Chart:** Historical Close, toggleable `SMA 20/50`, `Bollinger Bands (20, 2σ)`, and a **30-Trading-Day Statistical Forecast** (Holt-Winters Damped Trend + scikit-learn Ridge Ensemble) with 95% confidence bounds.
- **Technical Sub-Panels & Risk Analytics:** `RSI (14)`, `MACD (12, 26, 9)`, Annualized Volatility, **Sharpe Ratio (benchmarked against India 10Y G-Sec ~7.0%)**, Max Drawdown, **Beta vs. NIFTY 50**, and AI Quant Strategist Brief.
- **Persistent NSE/BSE Watchlist & Holdings P&L Tracker** with live quotes.

### 5. Indian Market News & Sentiment Pulse (`/news`)
- Live aggregation from **Economic Times Markets/Wealth**, **LiveMint Markets**, and **Moneycontrol** RSS feeds (plus optional `NEWS_API_KEY`).
- Sector-filterable (`Macro & RBI`, `Banking & BFSI`, `IT & Tech`, `Mutual Funds & SIP`, `Tax & Policy`, `Commodities & Energy`) with `Bullish` / `Bearish` / `Neutral` tagging and 1-line **"Retail Investor Impact"** summaries.

### 6. Context-Aware AI Personal Wealth Advisor (`/advisor`)
- Multi-session persistent chat that **automatically injects your live SQLite financial profile** (income, health score, optimal tax regime, safety-net alerts, NSE watchlist, and recent finfluencer audits) into every consultation.
- Outputs structured INR guidance with prioritized **Recommended Next Steps** and explicit educational non-SEBI-RIA disclaimers.

---

## Project Structure

```text
wealth-ai/
├── frontend/                     # Next.js 16+ App Router (TypeScript + Tailwind v4 + Recharts)
│   ├── src/app/                  # Pages: /, /budget, /finfluencer, /market, /news, /advisor
│   ├── src/components/           # AppShell, live Indian ticker strip, reusable UI primitives
│   └── src/lib/                  # Typed REST client (api.ts) & INR Lakhs/Crores formatters
├── backend/                      # Python 3.11+ FastAPI service
│   ├── app/
│   │   ├── main.py               # FastAPI app, CORS, SQLite lifespan init & seed
│   │   ├── config.py             # Pydantic BaseSettings (.env loader)
│   │   ├── database.py           # SQLAlchemy 2.0 ORM models (SQLite / PostgreSQL ready)
│   │   ├── schemas.py            # Pydantic v2 API & Gemini Structured Output schemas
│   │   ├── routers/              # budget.py, youtube.py, market.py, news.py, advisor.py
│   │   └── services/             # quant_engine.py, gemini_client.py, market_fetcher.py,
│   │                             # transcript_analyzer.py, news_fetcher.py
│   ├── tests/test_api.py         # Pytest unit & FastAPI integration suite
│   └── requirements.txt
├── start-dev.ps1                 # Windows one-command launcher for backend + frontend
├── .env.example                  # Template for GEMINI_API_KEY, GEMINI_MODEL, DATABASE_URL
├── .gitignore
└── README.md
```

---

## Quick Start (Local Development)

### 1. Clone & Configure Environment
```bash
git clone https://github.com/viyas184/wealth-ai.git
cd wealth-ai
cp .env.example .env
```
Add your `GEMINI_API_KEY` from [Google AI Studio](https://aistudio.google.com/apikey) inside `.env`.
> **Zero-Key Friendly:** Even without `GEMINI_API_KEY`, all quantitative engines (Budget, Tax Comparator, SIP Projector, NSE/BSE Charts & Statistical Forecasts, Watchlist, Live RSS News) run immediately with deterministic fallback logic for AI cards.

### 2. Backend Setup (FastAPI on Port 8000)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
- Interactive Swagger API Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/api/health`

### 3. Frontend Setup (Next.js on Port 3000)
Open a second terminal:
```powershell
cd frontend
npm install
npm run dev
```
*(Or on Windows, run `.\start-dev.ps1` from the repo root after installing dependencies once to launch both terminals simultaneously!)*

Open **`http://localhost:3000`**.

---

## Testing & Verification

```powershell
# Backend unit & FastAPI integration tests
cd backend
.\.venv\Scripts\pytest.exe -v

# Frontend TypeScript & production build verification
cd frontend
npm run typecheck
npm run build
```

---

## Cloud Deployment (Supabase PostgreSQL + Vercel + Render/Cloud Run)
1. Add `psycopg2-binary` to `backend/requirements.txt`.
2. Set `DATABASE_URL` to your Supabase connection string:
   ```env
   DATABASE_URL=postgresql+psycopg2://postgres:<PASSWORD>@db.<PROJECT_REF>.supabase.co:5432/postgres
   ```
3. Deploy `backend/` to Render, Railway, or Google Cloud Run, and `frontend/` to Vercel with `NEXT_PUBLIC_API_URL` pointing to your deployed backend URL.

---

## Roadmap & Active Development Log

This repository is actively maintained and updated continuously alongside new feature releases:

- [x] **v1.0.0 — Core Indian Wealth Platform**
  - Executive Dashboard, 50/30/20 Budget Ledger, Indian Safety-Net Thumb Rules
  - FY 2025–26 New vs. Old Tax Regime Engine & Step-Up SIP/LTCG Projector
  - SEBI-Aware YouTube Finfluencer Reality Check Lab (`youtube-transcript-api` + Gemini Structured Outputs)
  - NSE/BSE Quant Lab (`yfinance`, SMA/BB/RSI/MACD, Sharpe/Beta vs NIFTY 50, Holt-Winters + Ridge 30d forecast)
  - Live Indian Market News RSS + Sentiment & Context-Aware AI Personal Wealth Advisor
- [ ] **Upcoming Updates**
  - AMFI Mutual Fund NAV & Direct vs. Regular Expense Ratio XIRR Comparator
  - Broker CSV / CAS (Consolidated Account Statement) Portfolio Import & Overlap Analyzer
  - Goal-Based Bucketing (Retirement / FIRE, Home Down Payment, Child Education) with Monte Carlo Stress Testing
  - Multi-user Auth & One-Click Supabase Sync

---

> **Disclaimer:** Wealth AI (India) is built for personal financial education, quantitative exploration, and investor awareness. It is **not** a SEBI-registered Investment Adviser (RIA) or Research Analyst (RA). Please consult a fee-only SEBI-registered RIA before making major investment decisions.
