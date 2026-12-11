"""Budget, Indian Thumb-Rules, FY 2025-26 Tax Comparator, and Step-Up SIP endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import BudgetItem, BudgetProfile, get_db
from app.schemas import (
    BudgetItemCreate,
    BudgetItemOut,
    BudgetItemUpdate,
    BudgetOverviewResponse,
    BudgetProfileBase,
    BudgetProfileOut,
    SipProjectionRequest,
    SipProjectionResponse,
    TaxCompareRequest,
    TaxComparisonResponse,
)
from app.services.quant_engine import (
    calculate_sip_projection,
    compare_indian_tax_regimes,
    compute_budget_allocation,
    evaluate_indian_thumb_rules,
)

router = APIRouter(prefix="/budget", tags=["Budget & Tax"])


def _get_or_create_profile(db: Session) -> BudgetProfile:
    profile = db.query(BudgetProfile).first()
    if profile is None:
        profile = BudgetProfile()
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


@router.get("/overview", response_model=BudgetOverviewResponse)
def get_budget_overview(db: Session = Depends(get_db)):
    profile = _get_or_create_profile(db)
    items = db.query(BudgetItem).order_by(BudgetItem.id.asc()).all()
    allocation = compute_budget_allocation(profile, items)
    thumb_rules = evaluate_indian_thumb_rules(profile, allocation)
    tax_comparison = compare_indian_tax_regimes(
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
    return BudgetOverviewResponse(
        profile=BudgetProfileOut.model_validate(profile),
        items=[BudgetItemOut.model_validate(i) for i in items],
        allocation=allocation,
        thumb_rules=thumb_rules,
        tax_comparison=tax_comparison,
    )


@router.put("/profile", response_model=BudgetProfileOut)
def update_budget_profile(payload: BudgetProfileBase, db: Session = Depends(get_db)):
    profile = _get_or_create_profile(db)
    for field, value in payload.model_dump().items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return BudgetProfileOut.model_validate(profile)


@router.post("/items", response_model=BudgetItemOut, status_code=status.HTTP_201_CREATED)
def create_budget_item(payload: BudgetItemCreate, db: Session = Depends(get_db)):
    item = BudgetItem(**payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return BudgetItemOut.model_validate(item)


@router.patch("/items/{item_id}", response_model=BudgetItemOut)
def update_budget_item(item_id: int, payload: BudgetItemUpdate, db: Session = Depends(get_db)):
    item = db.query(BudgetItem).filter(BudgetItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Budget item not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return BudgetItemOut.model_validate(item)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_budget_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(BudgetItem).filter(BudgetItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Budget item not found")
    db.delete(item)
    db.commit()
    return None


@router.post("/tax-compare", response_model=TaxComparisonResponse)
def compare_tax(payload: TaxCompareRequest):
    return compare_indian_tax_regimes(payload)


@router.post("/sip-projection", response_model=SipProjectionResponse)
def project_sip(payload: SipProjectionRequest):
    return calculate_sip_projection(payload)
