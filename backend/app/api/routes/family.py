"""
Family classification routes.
- POST /api/family/classify  — mark a transaction (and its account pattern) as family/not-family
- GET  /api/family/rules     — list learned family rules
- DELETE /api/family/rules/{id} — remove a rule
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.transaction import Transaction
from app.models.family_rule import FamilyRule

router = APIRouter(prefix="/api/family", tags=["family"])


class ClassifyFamilyRequest(BaseModel):
    transaction_id: int
    is_family: bool
    label: Optional[str] = None          # e.g. "Mom", "Dad"
    relationship: Optional[str] = None   # e.g. "Wife", "Son", "Brother", "Other"


class UpdateRuleRequest(BaseModel):
    label: Optional[str] = None
    is_family: Optional[bool] = None


@router.post("/classify")
async def classify_family(
    req: ClassifyFamilyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark a transaction as family and learn the pattern for future imports."""
    txn = db.query(Transaction).filter(
        Transaction.id == req.transaction_id,
        Transaction.user_id == current_user.id
    ).first()
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found")

    # Update this transaction
    txn.is_family = req.is_family
    # Compose a rich label: "Wife" or "Wife (Priya)" if both relationship + label given
    combined_label: Optional[str] = None
    if req.is_family:
        if req.relationship and req.label:
            combined_label = f"{req.relationship} ({req.label})"
        elif req.relationship:
            combined_label = req.relationship
        elif req.label:
            combined_label = req.label
    txn.family_label = combined_label

    # Derive the account pattern — prefer normalized merchant (for UPI transfers);
    # fall back to plain merchant name
    pattern = txn.merchant_normalized or txn.merchant
    if pattern:
        pattern = pattern.strip()
        existing = db.query(FamilyRule).filter(
            FamilyRule.user_id == current_user.id,
            FamilyRule.account_pattern == pattern,
        ).first()
        if existing:
            existing.is_family = req.is_family
            existing.label = combined_label  # always update label
        else:
            rule = FamilyRule(
                user_id=current_user.id,
                account_pattern=pattern,
                is_family=req.is_family,
                label=combined_label,
            )
            db.add(rule)

        # Retroactively update all transactions from same pattern for this user
        db.query(Transaction).filter(
            Transaction.user_id == current_user.id,
            Transaction.merchant_normalized == pattern,
        ).update({"is_family": req.is_family, "family_label": combined_label})

    db.commit()
    db.refresh(txn)
    return {
        "message": "Classified successfully",
        "transaction_id": txn.id,
        "is_family": txn.is_family,
        "family_label": txn.family_label,
        "pattern_learned": pattern,
    }


@router.get("/rules")
async def list_family_rules(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rules = db.query(FamilyRule).filter(FamilyRule.user_id == current_user.id).all()
    return [
        {
            "id": r.id,
            "account_pattern": r.account_pattern,
            "label": r.label,
            "is_family": r.is_family,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rules
    ]


@router.put("/rules/{rule_id}")
async def update_family_rule(
    rule_id: int,
    req: UpdateRuleRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rule = db.query(FamilyRule).filter(
        FamilyRule.id == rule_id,
        FamilyRule.user_id == current_user.id,
    ).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    if req.label is not None:
        rule.label = req.label
    if req.is_family is not None:
        rule.is_family = req.is_family
    db.commit()
    db.refresh(rule)
    return {"id": rule.id, "account_pattern": rule.account_pattern, "label": rule.label, "is_family": rule.is_family}


@router.delete("/rules/{rule_id}")
async def delete_family_rule(
    rule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rule = db.query(FamilyRule).filter(
        FamilyRule.id == rule_id,
        FamilyRule.user_id == current_user.id,
    ).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    db.delete(rule)
    db.commit()
    return {"message": "Deleted"}
