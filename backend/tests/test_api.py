"""Backend unit & FastAPI integration tests for Wealth AI (India)."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base, get_db, init_db
from app.main import app
from app.schemas import SipProjectionRequest, TaxCompareRequest
from app.services.quant_engine import (
    calculate_sip_projection,
    compare_indian_tax_regimes,
    compute_technical_indicators_and_forecast,
)
from app.services.transcript_analyzer import extract_youtube_video_id


@pytest.fixture()
def client(tmp_path):
    db_file = tmp_path / "test_wealth.db"
    test_engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    init_db(db_engine=test_engine, seed=True)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


def test_indian_tax_regime_rebate_and_comparison():
    # ₹12.5L gross -> ₹11.75L taxable under FY 2025-26 New Regime -> ₹0 tax due to ₹12L Sec 87A rebate
    res = compare_indian_tax_regimes(
        TaxCompareRequest(
            annual_gross_income=1250000,
            deduction_80c=150000,
            deduction_80d_self=25000,
            deduction_80d_parents=0,
            deduction_80ccd_1b=0,
            hra_exemption=0,
            home_loan_interest_24b=0,
        )
    )
    assert res.new_regime.taxable_income == 1175000.0
    assert res.new_regime.total_tax == 0.0
    assert res.recommended_regime == "new"
    assert res.old_regime.total_tax > 0.0

    # High deductions should make Old Regime competitive or cheaper
    res_high_ded = compare_indian_tax_regimes(
        TaxCompareRequest(
            annual_gross_income=2400000,
            deduction_80c=150000,
            deduction_80d_self=25000,
            deduction_80d_parents=50000,
            parents_senior_citizen=True,
            deduction_80ccd_1b=50000,
            hra_exemption=450000,
            home_loan_interest_24b=200000,
        )
    )
    assert res_high_ded.old_regime.total_deductions == 975000.0
    assert res_high_ded.recommended_regime == "old"
    assert res_high_ded.annual_tax_savings > 0


def test_step_up_sip_projection():
    res = calculate_sip_projection(
        SipProjectionRequest(
            monthly_sip=20000,
            annual_step_up_pct=10,
            expected_return_pct=12,
            inflation_pct=6,
            years=10,
            initial_lumpsum=100000,
        )
    )
    assert len(res.yearly_breakdown) == 10
    assert res.final_nominal_corpus > res.total_invested
    assert res.final_real_corpus < res.final_nominal_corpus
    assert res.estimated_ltcg_tax > 0
    assert res.post_tax_corpus == pytest.approx(res.final_nominal_corpus - res.estimated_ltcg_tax, rel=1e-3)


def test_quant_indicators_and_forecast():
    dates = pd.bdate_range(end="2026-12-01", periods=150)
    rng = np.random.default_rng(42)
    closes = 1000.0 * np.exp(np.cumsum(rng.normal(0.0008, 0.012, size=150)))
    df = pd.DataFrame(
        {
            "Open": closes * 0.995,
            "High": closes * 1.01,
            "Low": closes * 0.99,
            "Close": closes,
            "Volume": rng.integers(500_000, 2_000_000, size=150),
        },
        index=dates,
    )
    history, forecast, metrics = compute_technical_indicators_and_forecast(df, forecast_days=30)
    assert len(history) == 150
    assert len(forecast) == 30
    assert history[-1].sma_20 is not None
    assert history[-1].rsi_14 is not None
    assert 0 <= history[-1].rsi_14 <= 100
    assert metrics.trend_signal in {"Bullish", "Neutral", "Bearish"}
    assert forecast[-1].upper_95 > forecast[-1].predicted > forecast[-1].lower_95


def test_youtube_id_extraction():
    assert extract_youtube_video_id("https://www.youtube.com/watch?v=dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_video_id("https://youtu.be/dQw4w9WgXcQ?t=12") == "dQw4w9WgXcQ"
    assert extract_youtube_video_id("https://www.youtube.com/shorts/dQw4w9WgXcQ") == "dQw4w9WgXcQ"
    assert extract_youtube_video_id("not-a-valid-url") is None


def test_health_and_budget_crud(client: TestClient):
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    ov = client.get("/api/v1/budget/overview")
    assert ov.status_code == 200
    body = ov.json()
    assert body["allocation"]["health_score"] >= 0
    assert len(body["thumb_rules"]) == 5

    # Add & delete budget item
    created = client.post(
        "/api/v1/budget/items",
        json={"name": "ELSS Tax Saver SIP", "category": "savings", "monthly_amount": 12500, "notes": "80C"},
    )
    assert created.status_code == 201
    item_id = created.json()["id"]

    deleted = client.delete(f"/api/v1/budget/items/{item_id}")
    assert deleted.status_code == 204


def test_finfluencer_manual_transcript_audit_and_history(client: TestClient):
    sample = (
        "Today I will reveal a secret guaranteed 100% return option buying strategy that makes you crorepati "
        "in 6 months! Join my telegram channel and buy my intraday trading course right now."
    )
    res = client.post(
        "/api/v1/youtube/analyze",
        json={
            "manual_transcript": sample,
            "title": "Guaranteed Crorepati Option Buying Secret",
            "channel_name": "Hype Trader India",
        },
    )
    assert res.status_code == 201
    audit = res.json()
    assert audit["hype_score"] >= 50
    assert len(audit["red_flags"]) >= 1
    assert len(audit["claims"]) >= 1

    hist = client.get("/api/v1/youtube/history")
    assert hist.status_code == 200
    assert any(a["id"] == audit["id"] for a in hist.json())


def test_watchlist_and_advisor_endpoints(client: TestClient):
    add = client.post(
        "/api/v1/market/watchlist",
        json={"symbol": "INFY", "asset_type": "equity", "avg_buy_price": 1500, "quantity": 10},
    )
    assert add.status_code == 201
    assert add.json()["symbol"] == "INFY.NS"

    chat = client.post(
        "/api/v1/advisor/chat",
        json={"message": "Audit my Indian tax regime and insurance gaps."},
    )
    assert chat.status_code == 200
    data = chat.json()
    assert data["session"]["id"] > 0
    assert len(data["assistant_message"]["action_items"]) >= 1
