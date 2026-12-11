"""Context-aware AI Indian Personal Wealth Advisor endpoints."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import (
    AdvisorMessage,
    AdvisorSession,
    BudgetItem,
    BudgetProfile,
    FinfluencerAudit,
    WatchlistItem,
    get_db,
)
from app.schemas import (
    AdvisorChatRequest,
    AdvisorChatResponse,
    AdvisorGeminiSchema,
    AdvisorMessageOut,
    AdvisorSessionDetailOut,
    AdvisorSessionOut,
    TaxCompareRequest,
)
from app.services.gemini_client import gemini_service
from app.services.quant_engine import (
    compare_indian_tax_regimes,
    compute_budget_allocation,
    evaluate_indian_thumb_rules,
)

router = APIRouter(prefix="/advisor", tags=["AI Wealth Advisor"])


def _build_user_context(db: Session) -> Dict[str, object]:
    profile = db.query(BudgetProfile).first()
    if profile is None:
        profile = BudgetProfile()
        db.add(profile)
        db.commit()
        db.refresh(profile)

    items = db.query(BudgetItem).all()
    allocation = compute_budget_allocation(profile, items)
    thumb_rules = evaluate_indian_thumb_rules(profile, allocation)
    tax = compare_indian_tax_regimes(
        TaxCompareRequest(
            annual_gross_income=profile.annual_gross_income,
            deduction_80c=profile.deduction_80c,
            deduction_80d_self=profile.deduction_80d_self,
            deduction_80d_parents=profile.deduction_80d_parents,
            parents_senior_citizen=profile.parents_senior_citizen,
            deduction_80ccd_1b=profile.deduction_80ccd_1b,
            hra_exemption=profile.hra_exemption,
            home_loan_interest_24b=profile.home_loan_interest_24b,
        )
    )
    watchlist = [w.symbol for w in db.query(WatchlistItem).limit(12).all()]
    recent_audits = [
        {"title": a.title, "verdict": a.verdict, "credibility": a.credibility_score}
        for a in db.query(FinfluencerAudit).order_by(FinfluencerAudit.created_at.desc()).limit(3).all()
    ]

    return {
        "full_name": profile.full_name,
        "age": profile.age,
        "city_tier": profile.city_tier,
        "dependents": profile.dependents,
        "risk_profile": profile.risk_profile,
        "monthly_take_home_inr": profile.monthly_take_home,
        "annual_gross_inr": profile.annual_gross_income,
        "health_score": allocation.health_score,
        "savings_rate_pct": allocation.savings_pct,
        "needs_pct": allocation.needs_pct,
        "wants_pct": allocation.wants_pct,
        "emi_pct": allocation.emi_pct,
        "monthly_surplus_inr": allocation.unallocated_surplus,
        "emergency_fund_inr": profile.emergency_fund_balance,
        "term_cover_inr": profile.term_insurance_cover,
        "health_cover_inr": profile.health_insurance_cover,
        "optimal_tax_regime": tax.recommended_regime,
        "annual_tax_savings_inr": tax.annual_tax_savings,
        "thumb_rule_alerts": [
            f"{r.title}: {r.status.upper()} ({r.summary})"
            for r in thumb_rules
            if r.status != "healthy"
        ],
        "watchlist_symbols": watchlist,
        "recent_finfluencer_audits": recent_audits,
    }


def _heuristic_advisor_reply(question: str, ctx: Dict[str, object]) -> AdvisorGeminiSchema:
    q = question.lower()
    alerts = ctx.get("thumb_rule_alerts") or []
    watchlist = ctx.get("watchlist_symbols") or []

    lines = [
        f"### Personal Wealth Snapshot ({ctx['full_name']})",
        f"- **Wealth Health Score:** `{ctx['health_score']}/100` | **Savings Rate:** `{ctx['savings_rate_pct']}%` of ₹{ctx['monthly_take_home_inr']:,.0f}/month",
        f"- **Optimal FY 2025-26 Tax Regime:** `{str(ctx['optimal_tax_regime']).upper()} Regime` (saves **₹{ctx['annual_tax_savings_inr']:,.0f}/yr**)",
        f"- **Tracked NSE/BSE Watchlist:** {', '.join(watchlist) if watchlist else 'None yet'}",
        "",
    ]

    if "tax" in q:
        lines.append(
            f"Based on your annual gross income of **₹{ctx['annual_gross_inr']:,.0f}**, the **{str(ctx['optimal_tax_regime']).upper()} Tax Regime** "
            f"currently minimizes your tax outgo by **₹{ctx['annual_tax_savings_inr']:,.0f}/year**. Before making any 80C/ELSS lock-in contributions, "
            "verify your breakeven in the Budget & Tax tab."
        )
    elif "sip" in q or "invest" in q or "portfolio" in q or "mutual" in q:
        lines.append(
            f"With a **{ctx['risk_profile']}** risk profile and **{ctx['savings_rate_pct']}%** savings rate, consider a core-satellite Indian portfolio: "
            "60–70% in low-cost **Nifty 50 / Nifty LargeMidcap 250 Index or Flexi-Cap Direct Funds**, 15–20% in **EPF/PPF/Short-Duration Debt**, "
            "and 5–10% in **Gold ETF (e.g., GOLDBEES.NS)** as a rupee/inflation hedge."
        )
    elif "insurance" in q or "emergency" in q or "gap" in q:
        lines.append(
            f"Your current safety net includes **₹{ctx['emergency_fund_inr']:,.0f}** emergency fund, "
            f"**₹{ctx['term_cover_inr']:,.0f}** term cover, and **₹{ctx['health_cover_inr']:,.0f}** personal health cover."
        )
    else:
        lines.append(
            "Here is a prioritized review based on your saved Indian financial profile. "
            "*(Tip: Add `GEMINI_API_KEY` in `.env` for deep conversational Gemini reasoning tailored to any nuanced scenario.)*"
        )

    if alerts:
        lines.append("\n### Priority Gaps Detected")
        for a in alerts:
            lines.append(f"- {a}")

    lines.append(
        "\n> *Educational guidance only — not SEBI-registered Investment Advice (RIA). Verify asset suitability with a SEBI RIA before executing large financial decisions.*"
    )

    action_items = [
        f"Review your {str(ctx['optimal_tax_regime']).upper()} Tax Regime selection in Payroll/ITR planning (potential savings ₹{ctx['annual_tax_savings_inr']:,.0f}/yr).",
        "Keep 6 months of essential expenses in a Liquid Mutual Fund or Sweep-in FD before increasing small-cap/mid-cap exposure.",
        "Automate a 10% annual Step-Up SIP on Direct Mutual Funds right after salary credit.",
    ]
    if alerts:
        action_items.insert(0, f"Address flagged safety-net item: {alerts[0]}")

    short_title = (question.strip()[:48] + "...") if len(question.strip()) > 48 else question.strip()
    return AdvisorGeminiSchema(
        answer_markdown="\n".join(lines),
        action_items=action_items[:4],
        session_title=short_title or "Wealth Consultation",
    )


def _msg_to_out(msg: AdvisorMessage) -> AdvisorMessageOut:
    return AdvisorMessageOut(
        id=msg.id,
        role=msg.role,  # type: ignore[arg-type]
        content=msg.content,
        action_items=json.loads(msg.action_items_json or "[]"),
        ai_powered=msg.ai_powered,
        created_at=msg.created_at,
    )


@router.get("/sessions", response_model=List[AdvisorSessionOut])
def list_sessions(db: Session = Depends(get_db)):
    sessions = db.query(AdvisorSession).order_by(AdvisorSession.updated_at.desc()).limit(25).all()
    return [
        AdvisorSessionOut(
            id=s.id,
            title=s.title,
            created_at=s.created_at,
            updated_at=s.updated_at,
            message_count=len(s.messages),
        )
        for s in sessions
    ]


@router.get("/sessions/{session_id}", response_model=AdvisorSessionDetailOut)
def get_session(session_id: int, db: Session = Depends(get_db)):
    session = db.query(AdvisorSession).filter(AdvisorSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Advisor session not found")
    return AdvisorSessionDetailOut(
        id=session.id,
        title=session.title,
        created_at=session.created_at,
        updated_at=session.updated_at,
        message_count=len(session.messages),
        messages=[_msg_to_out(m) for m in session.messages],
    )


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_session(session_id: int, db: Session = Depends(get_db)):
    session = db.query(AdvisorSession).filter(AdvisorSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Advisor session not found")
    db.delete(session)
    db.commit()
    return None


@router.post("/chat", response_model=AdvisorChatResponse)
def chat_with_advisor(payload: AdvisorChatRequest, db: Session = Depends(get_db)):
    if payload.session_id is not None:
        session = db.query(AdvisorSession).filter(AdvisorSession.id == payload.session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Advisor session not found")
    else:
        session = AdvisorSession(title=payload.message[:55])
        db.add(session)
        db.commit()
        db.refresh(session)

    # Save user turn
    user_msg = AdvisorMessage(
        session_id=session.id,
        role="user",
        content=payload.message.strip(),
        action_items_json="[]",
        ai_powered=False,
    )
    db.add(user_msg)
    db.commit()
    db.refresh(user_msg)

    ctx = _build_user_context(db)
    history_snippet = "\n".join(
        f"{m.role.upper()}: {m.content[:500]}"
        for m in session.messages[-8:]
    )

    system_instruction = (
        "You are Wealth AI India, a quantitative, fee-only-style Personal Finance Coach specializing in the Indian "
        "financial ecosystem (INR ₹, Lakhs/Crores, FY 2025-26 New vs Old tax regime, Direct Mutual Funds, Index ETFs, "
        "PPF/EPF/NPS, pure Term Insurance, personal Health Insurance + Super Top-Up, LTCG 12.5% / STCG 20%, and SEBI risk norms). "
        "Use the user's real live profile context below to give specific, concrete, quantitative INR guidance. "
        "Always include a brief educational non-SEBI-RIA disclaimer at the end."
    )

    prompt = (
        f"USER FINANCIAL CONTEXT (JSON):\n{json.dumps(ctx, indent=2)}\n\n"
        f"RECENT CONVERSATION:\n{history_snippet}\n\n"
        f"USER QUESTION:\n{payload.message.strip()}\n\n"
        "Respond with clear markdown using Indian ₹ formatting and 3-5 concrete action items."
    )

    ai_reply = gemini_service.generate_structured(
        prompt=prompt,
        response_schema=AdvisorGeminiSchema,
        system_instruction=system_instruction,
        temperature=0.3,
    )
    ai_powered = ai_reply is not None
    if ai_reply is None:
        ai_reply = _heuristic_advisor_reply(payload.message, ctx)

    if len(session.messages) <= 1 and ai_reply.session_title:
        session.title = ai_reply.session_title[:180]
    session.updated_at = datetime.now(timezone.utc)

    assistant_msg = AdvisorMessage(
        session_id=session.id,
        role="assistant",
        content=ai_reply.answer_markdown,
        action_items_json=json.dumps(ai_reply.action_items),
        ai_powered=ai_powered,
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)
    db.refresh(session)

    return AdvisorChatResponse(
        session=AdvisorSessionOut(
            id=session.id,
            title=session.title,
            created_at=session.created_at,
            updated_at=session.updated_at,
            message_count=len(session.messages),
        ),
        user_message=_msg_to_out(user_msg),
        assistant_message=_msg_to_out(assistant_msg),
        context_snapshot=ctx,
    )
