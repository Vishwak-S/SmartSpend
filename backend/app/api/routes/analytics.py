from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import extract, func, and_
from pydantic import BaseModel
from typing import Optional
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.transaction import Transaction, TransactionType, ReviewStatus
from app.models.financial_instrument import FinancialInstrument, InstrumentType
from app.models.category import Category
from app.analytics.spending_engine import (
    calculate_monthly_spending,
    calculate_category_spending,
    calculate_instrument_spending,
    calculate_monthly_trend,
)
from datetime import datetime

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


@router.get("/overview")
async def get_overview(
    year: int = None,
    month: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now()
    year = year or now.year
    month = month or now.month

    # Previous month
    if month == 1:
        prev_year, prev_month = year - 1, 12
    else:
        prev_year, prev_month = year, month - 1

    current_spending = calculate_monthly_spending(db, current_user.id, year, month)
    prev_spending = calculate_monthly_spending(db, current_user.id, prev_year, prev_month)

    change_pct = 0.0
    if prev_spending > 0:
        change_pct = float((current_spending - prev_spending) / prev_spending * 100)

    # Transaction counts
    total_txns = db.query(func.count(Transaction.id)).filter(
        Transaction.user_id == current_user.id,
        extract('year', Transaction.transaction_date) == year,
        extract('month', Transaction.transaction_date) == month,
    ).scalar() or 0

    review_count = db.query(func.count(Transaction.id)).filter(
        Transaction.user_id == current_user.id,
        Transaction.review_status == ReviewStatus.PENDING,
    ).scalar() or 0

    unclassified_count = db.query(func.count(FinancialInstrument.id)).filter(
        FinancialInstrument.user_id == current_user.id,
        FinancialInstrument.instrument_type == InstrumentType.UNKNOWN,
        FinancialInstrument.is_active == True,
    ).scalar() or 0

    top_categories = calculate_category_spending(db, current_user.id, year, month)[:5]
    account_contributions = calculate_instrument_spending(db, current_user.id, year, month)

    return {
        "year": year,
        "month": month,
        "current_spending": float(current_spending),
        "prev_spending": float(prev_spending),
        "change_pct": round(change_pct, 1),
        "transaction_count": total_txns,
        "review_count": review_count,
        "unclassified_count": unclassified_count,
        "top_categories": top_categories,
        "account_contributions": account_contributions,
    }


@router.get("/monthly")
async def get_monthly_trend(
    months: int = 12,
    instrument_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    trend = calculate_monthly_trend(db, current_user.id, months, instrument_id)
    return {"trend": trend}


@router.get("/categories")
async def get_category_breakdown(
    year: int = None,
    month: int = None,
    instrument_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now()
    year = year or now.year
    month = month or now.month
    categories = calculate_category_spending(db, current_user.id, year, month, instrument_id)
    return {"categories": categories, "year": year, "month": month}


@router.get("/accounts")
async def get_account_spending(
    year: int = None,
    month: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now()
    year = year or now.year
    month = month or now.month
    instruments = calculate_instrument_spending(db, current_user.id, year, month)
    return {"accounts": instruments, "year": year, "month": month}


@router.get("/accounts/{instrument_id}")
async def get_single_account_analytics(
    instrument_id: int,
    year: int = None,
    month: int = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now()
    year = year or now.year
    month = month or now.month

    instrument = db.query(FinancialInstrument).filter(
        FinancialInstrument.id == instrument_id,
        FinancialInstrument.user_id == current_user.id,
    ).first()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    spending = calculate_monthly_spending(db, current_user.id, year, month, instrument_id)
    categories = calculate_category_spending(db, current_user.id, year, month, instrument_id)
    trend = calculate_monthly_trend(db, current_user.id, 12, instrument_id)

    # Payment mode breakdown
    from app.models.transaction import PaymentChannel
    payment_modes = (
        db.query(Transaction.payment_channel, func.sum(Transaction.amount).label("total"), func.count(Transaction.id).label("count"))
        .filter(
            Transaction.user_id == current_user.id,
            Transaction.financial_instrument_id == instrument_id,
            Transaction.is_included_in_spending == True,
            extract('year', Transaction.transaction_date) == year,
            extract('month', Transaction.transaction_date) == month,
        )
        .group_by(Transaction.payment_channel)
        .all()
    )

    # Stats
    stats_query = db.query(
        func.count(Transaction.id).label("count"),
        func.avg(Transaction.amount).label("avg"),
        func.max(Transaction.amount).label("max"),
    ).filter(
        Transaction.user_id == current_user.id,
        Transaction.financial_instrument_id == instrument_id,
        Transaction.is_included_in_spending == True,
        extract('year', Transaction.transaction_date) == year,
        extract('month', Transaction.transaction_date) == month,
    ).first()

    return {
        "instrument": {
            "id": instrument.id,
            "display_name": instrument.display_name or instrument.provider_name,
            "provider_name": instrument.provider_name,
            "instrument_type": instrument.instrument_type,
            "last_four_digits": instrument.last_four_digits,
            "color": instrument.color_tag,
        },
        "year": year,
        "month": month,
        "total_spending": float(spending),
        "categories": categories,
        "monthly_trend": trend,
        "payment_modes": [
            {"channel": r.payment_channel, "total": float(r.total), "count": r.count}
            for r in payment_modes
        ],
        "stats": {
            "count": stats_query.count if stats_query else 0,
            "average": float(stats_query.avg) if stats_query and stats_query.avg else 0,
            "maximum": float(stats_query.max) if stats_query and stats_query.max else 0,
        }
    }


@router.get("/payment-modes")
async def get_payment_mode_breakdown(
    year: int = None,
    month: int = None,
    instrument_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now = datetime.now()
    year = year or now.year
    month = month or now.month

    query = (
        db.query(Transaction.payment_channel, func.sum(Transaction.amount).label("total"), func.count(Transaction.id).label("count"))
        .filter(
            Transaction.user_id == current_user.id,
            Transaction.is_included_in_spending == True,
            extract('year', Transaction.transaction_date) == year,
            extract('month', Transaction.transaction_date) == month,
        )
        .group_by(Transaction.payment_channel)
    )
    if instrument_id:
        query = query.filter(Transaction.financial_instrument_id == instrument_id)

    results = query.all()
    return {
        "payment_modes": [
            {"channel": r.payment_channel, "total": float(r.total), "count": r.count}
            for r in results
        ],
        "year": year,
        "month": month,
    }
