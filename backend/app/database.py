"""SQLAlchemy 2.0 database setup and ORM models (SQLite local-first, PostgreSQL-ready)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Generator

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
)
from sqlalchemy.orm import DeclarativeBase, Session, relationship, sessionmaker

from app.config import get_settings


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


class BudgetProfile(Base):
    """User's core Indian personal finance profile (INR)."""

    __tablename__ = "budget_profiles"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), default="Indian Investor", nullable=False)
    monthly_take_home = Column(Float, default=125000.0, nullable=False)
    annual_gross_income = Column(Float, default=1800000.0, nullable=False)
    age = Column(Integer, default=29, nullable=False)
    dependents = Column(Integer, default=2, nullable=False)
    city_tier = Column(String(20), default="metro", nullable=False)  # metro | non_metro
    risk_profile = Column(String(20), default="moderate", nullable=False)  # conservative | moderate | aggressive
    preferred_tax_regime = Column(String(10), default="new", nullable=False)  # new | old

    # Indian Financial Safety Nets (INR)
    emergency_fund_balance = Column(Float, default=320000.0, nullable=False)
    term_insurance_cover = Column(Float, default=15000000.0, nullable=False)  # ₹1.5 Cr
    health_insurance_cover = Column(Float, default=1000000.0, nullable=False)  # ₹10 L
    parents_health_cover = Column(Float, default=500000.0, nullable=False)  # ₹5 L

    # Tax Deduction Inputs (Annual INR — used for Old vs New Regime comparison)
    deduction_80c = Column(Float, default=150000.0, nullable=False)
    deduction_80d_self = Column(Float, default=25000.0, nullable=False)
    deduction_80d_parents = Column(Float, default=25000.0, nullable=False)
    parents_senior_citizen = Column(Boolean, default=False, nullable=False)
    deduction_80ccd_1b = Column(Float, default=50000.0, nullable=False)  # NPS
    hra_exemption = Column(Float, default=180000.0, nullable=False)
    home_loan_interest_24b = Column(Float, default=0.0, nullable=False)

    updated_at = Column(DateTime(timezone=True), default=_utc_now, onupdate=_utc_now, nullable=False)


class BudgetItem(Base):
    """Monthly cash-flow line item categorized for 50/30/20 Indian budgeting."""

    __tablename__ = "budget_items"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    category = Column(String(30), nullable=False)  # needs | wants | savings | emi | insurance
    monthly_amount = Column(Float, nullable=False)
    notes = Column(String(255), default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)


class FinfluencerAudit(Base):
    """Persisted audit of a YouTube finance video / finfluencer transcript."""

    __tablename__ = "finfluencer_audits"

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(String(32), index=True, nullable=False)
    youtube_url = Column(String(500), nullable=False)
    title = Column(String(300), nullable=False)
    channel_name = Column(String(150), default="Unknown Channel", nullable=False)
    transcript_excerpt = Column(Text, default="", nullable=False)
    language = Column(String(20), default="en", nullable=False)

    credibility_score = Column(Integer, nullable=False)
    hype_score = Column(Integer, nullable=False)
    verdict = Column(String(80), nullable=False)
    sebi_compliance_note = Column(Text, default="", nullable=False)
    summary = Column(Text, default="", nullable=False)

    # JSON-serialized structured lists for SQLite & PostgreSQL compatibility
    red_flags_json = Column(Text, default="[]", nullable=False)
    claims_json = Column(Text, default="[]", nullable=False)
    takeaways_json = Column(Text, default="[]", nullable=False)
    ai_powered = Column(Boolean, default=True, nullable=False)

    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)


class WatchlistItem(Base):
    """User's NSE/BSE equity, ETF, or mutual fund proxy watchlist."""

    __tablename__ = "watchlist_items"

    id = Column(Integer, primary_key=True, index=True)
    symbol = Column(String(32), unique=True, index=True, nullable=False)  # e.g. RELIANCE.NS
    name = Column(String(160), nullable=False)
    asset_type = Column(String(30), default="equity", nullable=False)  # equity | etf | index
    sector = Column(String(80), default="Diversified", nullable=False)
    avg_buy_price = Column(Float, nullable=True)
    quantity = Column(Float, nullable=True)
    notes = Column(String(255), default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)


class AdvisorSession(Base):
    """Persisted conversation session with the Indian Personal Wealth Advisor."""

    __tablename__ = "advisor_sessions"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), default="New Wealth Consultation", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utc_now, onupdate=_utc_now, nullable=False)

    messages = relationship(
        "AdvisorMessage",
        back_populates="session",
        cascade="all, delete-orphan",
        order_by="AdvisorMessage.id",
    )


class AdvisorMessage(Base):
    """Individual user or assistant turn within an AdvisorSession."""

    __tablename__ = "advisor_messages"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("advisor_sessions.id", ondelete="CASCADE"), nullable=False, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    action_items_json = Column(Text, default="[]", nullable=False)
    ai_powered = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utc_now, nullable=False)

    session = relationship("AdvisorSession", back_populates="messages")


def _build_engine(database_url: str):
    connect_args = {"check_same_thread": False} if database_url.startswith("sqlite") else {}
    return create_engine(database_url, connect_args=connect_args, pool_pre_ping=True)


settings = get_settings()
engine = _build_engine(settings.database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db(db_engine=None, seed: bool = True) -> None:
    """Create tables and populate starter Indian wealth data if empty."""
    target_engine = db_engine or engine
    Base.metadata.create_all(bind=target_engine)

    if not seed:
        return

    local_session = sessionmaker(autocommit=False, autoflush=False, bind=target_engine)
    with local_session() as db:
        if db.query(BudgetProfile).count() == 0:
            db.add(BudgetProfile())

        if db.query(BudgetItem).count() == 0:
            starter_items = [
                BudgetItem(name="House Rent & Maintenance", category="needs", monthly_amount=28000, notes="2BHK Metro"),
                BudgetItem(name="Groceries, Milk & Utilities", category="needs", monthly_amount=16000, notes="Household essentials"),
                BudgetItem(name="Parents Support & Transport", category="needs", monthly_amount=10000, notes="Monthly family transfer"),
                BudgetItem(name="Term & Health Insurance Premium", category="insurance", monthly_amount=4500, notes="Annualized monthly"),
                BudgetItem(name="Dining, OTT & Weekend Outings", category="wants", monthly_amount=15000, notes="Lifestyle"),
                BudgetItem(name="Travel & Shopping Sinking Fund", category="wants", monthly_amount=9000, notes="Discretionary"),
                BudgetItem(name="Nifty 50 Index Fund SIP", category="savings", monthly_amount=20000, notes="Core large-cap equity"),
                BudgetItem(name="Flexi-Cap & Mid-Cap Mutual Fund SIP", category="savings", monthly_amount=12500, notes="Long-term wealth"),
                BudgetItem(name="PPF / NPS Tier-1 Contribution", category="savings", monthly_amount=6000, notes="Debt & retirement"),
            ]
            db.add_all(starter_items)

        if db.query(WatchlistItem).count() == 0:
            starter_watchlist = [
                WatchlistItem(symbol="RELIANCE.NS", name="Reliance Industries Ltd", asset_type="equity", sector="Energy & Conglomerate", avg_buy_price=1285.0, quantity=20),
                WatchlistItem(symbol="TCS.NS", name="Tata Consultancy Services", asset_type="equity", sector="IT Services", avg_buy_price=3820.0, quantity=8),
                WatchlistItem(symbol="HDFCBANK.NS", name="HDFC Bank Ltd", asset_type="equity", sector="Banking & Finance", avg_buy_price=1610.0, quantity=25),
                WatchlistItem(symbol="NIFTYBEES.NS", name="Nippon India ETF Nifty 50 BeES", asset_type="etf", sector="Index ETF", avg_buy_price=245.0, quantity=120),
                WatchlistItem(symbol="GOLDBEES.NS", name="Nippon India ETF Gold BeES", asset_type="etf", sector="Commodities", avg_buy_price=62.0, quantity=250),
            ]
            db.add_all(starter_watchlist)

        db.commit()
