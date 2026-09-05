from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import and_, or_, desc, asc, extract
from pydantic import BaseModel
from typing import Optional
from datetime import date
from decimal import Decimal
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.transaction import Transaction, TransactionType, PaymentChannel, ReviewStatus, SourceType
from app.models.financial_instrument import FinancialInstrument
from app.models.category import Category
from app.analytics.spending_engine import update_spending_inclusion

router = APIRouter(prefix="/api/transactions", tags=["transactions"])


class TransactionCreate(BaseModel):
    financial_instrument_id: Optional[int] = None
    amount: Decimal
    currency: str = "INR"
    transaction_date: date
    transaction_type: TransactionType = TransactionType.UNKNOWN
    merchant: Optional[str] = None
    description: Optional[str] = None
    payment_channel: PaymentChannel = PaymentChannel.UNKNOWN
    category_id: Optional[int] = None
    is_credit_card_payment: bool = False
    is_internal_transfer: bool = False


class TransactionUpdate(BaseModel):
    financial_instrument_id: Optional[int] = None
    amount: Optional[Decimal] = None
    transaction_date: Optional[date] = None
    transaction_type: Optional[TransactionType] = None
    merchant: Optional[str] = None
    description: Optional[str] = None
    payment_channel: Optional[PaymentChannel] = None
    category_id: Optional[int] = None
    is_credit_card_payment: Optional[bool] = None
    is_internal_transfer: Optional[bool] = None
    is_included_in_spending: Optional[bool] = None
    review_status: Optional[ReviewStatus] = None


def transaction_to_dict(t: Transaction) -> dict:
    return {
        "id": t.id,
        "financial_instrument_id": t.financial_instrument_id,
        "instrument_name": (t.financial_instrument.display_name or t.financial_instrument.provider_name) if t.financial_instrument else None,
        "instrument_type": t.financial_instrument.instrument_type if t.financial_instrument else None,
        "last_four_digits": t.financial_instrument.last_four_digits if t.financial_instrument else None,
        "instrument_color": t.financial_instrument.color_tag if t.financial_instrument else None,
        "external_transaction_id": t.external_transaction_id,
        "amount": float(t.amount),
        "currency": t.currency,
        "transaction_date": t.transaction_date.isoformat() if t.transaction_date else None,
        "transaction_time": t.transaction_time.isoformat() if t.transaction_time else None,
        "transaction_type": t.transaction_type,
        "merchant": t.merchant,
        "merchant_normalized": t.merchant_normalized,
        "description": t.description,
        "payment_channel": t.payment_channel,
        "payment_app_hint": t.payment_app_hint,
        "category_id": t.category_id,
        "category_name": t.category.name if t.category else None,
        "category_icon": t.category.icon if t.category else None,
        "category_color": t.category.color if t.category else None,
        "is_credit_card_payment": t.is_credit_card_payment,
        "is_internal_transfer": t.is_internal_transfer,
        "is_expense": t.is_expense,
        "is_included_in_spending": t.is_included_in_spending,
        "is_family": t.is_family,
        "family_label": t.family_label,
        "source_type": t.source_type,
        "source_file_name": t.source_file_name,
        "parser_confidence": t.parser_confidence,
        "classification_confidence": t.classification_confidence,
        "review_status": t.review_status,
        "created_at": t.created_at.isoformat() if t.created_at else None,
        "updated_at": t.updated_at.isoformat() if t.updated_at else None,
    }


@router.get("")
async def list_transactions(
    page: int = Query(1, ge=1),
    per_page: int = Query(25, ge=1, le=100),
    year: Optional[int] = None,
    month: Optional[int] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    instrument_id: Optional[int] = None,
    category_id: Optional[int] = None,
    transaction_type: Optional[str] = None,
    payment_channel: Optional[str] = None,
    source_type: Optional[str] = None,
    is_included: Optional[bool] = None,
    is_family: Optional[bool] = None,
    needs_review: Optional[bool] = None,
    search: Optional[str] = None,
    sort_by: str = "transaction_date",
    sort_dir: str = "desc",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(Transaction)
        .options(
            joinedload(Transaction.financial_instrument),
            joinedload(Transaction.category),
        )
        .filter(Transaction.user_id == current_user.id)
    )

    if year and month:
        query = query.filter(
            extract('year', Transaction.transaction_date) == year,
            extract('month', Transaction.transaction_date) == month,
        )
    elif date_from:
        query = query.filter(Transaction.transaction_date >= date_from)
        if date_to:
            query = query.filter(Transaction.transaction_date <= date_to)

    if instrument_id:
        query = query.filter(Transaction.financial_instrument_id == instrument_id)
    if category_id:
        query = query.filter(Transaction.category_id == category_id)
    if transaction_type:
        query = query.filter(Transaction.transaction_type == transaction_type)
    if payment_channel:
        query = query.filter(Transaction.payment_channel == payment_channel)
    if source_type:
        query = query.filter(Transaction.source_type == source_type)
    if is_included is not None:
        query = query.filter(Transaction.is_included_in_spending == is_included)
    if is_family is not None:
        query = query.filter(Transaction.is_family == is_family)
    if needs_review:
        query = query.filter(Transaction.review_status == ReviewStatus.PENDING)
    if search:
        search_term = f"%{search}%"
        query = query.filter(or_(
            Transaction.merchant.ilike(search_term),
            Transaction.description.ilike(search_term),
            Transaction.external_transaction_id.ilike(search_term),
        ))

    total = query.count()

    if sort_dir == "asc":
        query = query.order_by(asc(getattr(Transaction, sort_by, Transaction.transaction_date)))
    else:
        query = query.order_by(desc(getattr(Transaction, sort_by, Transaction.transaction_date)))

    transactions = query.offset((page - 1) * per_page).limit(per_page).all()
    return {
        "items": [transaction_to_dict(t) for t in transactions],
        "total": total,
        "page": page,
        "per_page": per_page,
        "total_pages": (total + per_page - 1) // per_page,
    }


@router.get("/{transaction_id}")
async def get_transaction(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    t = (
        db.query(Transaction)
        .options(joinedload(Transaction.financial_instrument), joinedload(Transaction.category))
        .filter(Transaction.id == transaction_id, Transaction.user_id == current_user.id)
        .first()
    )
    if not t:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return transaction_to_dict(t)


@router.post("")
async def create_transaction(
    data: TransactionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    t = Transaction(user_id=current_user.id, source_type=SourceType.MANUAL, **data.model_dump())
    t.review_status = ReviewStatus.REVIEWED
    db.add(t)
    db.flush()
    update_spending_inclusion(db, t)
    db.commit()
    db.refresh(t)
    return transaction_to_dict(t)


@router.put("/{transaction_id}")
async def update_transaction(
    transaction_id: int,
    data: TransactionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    t = db.query(Transaction).filter(
        Transaction.id == transaction_id, Transaction.user_id == current_user.id
    ).first()
    if not t:
        raise HTTPException(status_code=404, detail="Transaction not found")

    update_data = data.model_dump(exclude_unset=True)
    
    # If category changed, learn from it
    if 'category_id' in update_data and update_data['category_id'] is not None:
        if t.merchant_normalized:
            from app.models.category_rule import CategoryRule
            rule = db.query(CategoryRule).filter(
                CategoryRule.user_id == current_user.id,
                CategoryRule.merchant_pattern == t.merchant_normalized
            ).first()
            if rule:
                rule.category_id = update_data['category_id']
            else:
                rule = CategoryRule(
                    user_id=current_user.id,
                    merchant_pattern=t.merchant_normalized,
                    category_id=update_data['category_id']
                )
                db.add(rule)

    for field, value in update_data.items():
        setattr(t, field, value)

    if 'is_included_in_spending' not in update_data:
        update_spending_inclusion(db, t)

    db.commit()
    db.refresh(t)
    return transaction_to_dict(t)


@router.delete("/{transaction_id}")
async def delete_transaction(
    transaction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    t = db.query(Transaction).filter(
        Transaction.id == transaction_id, Transaction.user_id == current_user.id
    ).first()
    if not t:
        raise HTTPException(status_code=404, detail="Transaction not found")
    db.delete(t)
    db.commit()
    return {"message": "Deleted"}
