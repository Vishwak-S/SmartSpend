"""
Centralized Spending Engine — single source of truth for all spending calculations.
Used by Dashboard, Insights, Account/Card views, and CSV export.
"""
from sqlalchemy.orm import Session
from sqlalchemy import func, and_, extract
from decimal import Decimal
from datetime import date
from typing import Optional
from app.models.transaction import Transaction, TransactionType, ReviewStatus
from app.models.financial_instrument import FinancialInstrument, InstrumentType


def is_included_in_spending(transaction: Transaction, instrument: Optional[FinancialInstrument]) -> bool:
    """
    Determine whether a transaction should be counted as spending.
    Rules:
    - Unknown/unclassified instrument → EXCLUDE
    - Credit-card payment (bill payment) → EXCLUDE
    - Internal transfer → EXCLUDE
    - Credit-card purchase → INCLUDE
    - Genuine expense (debit) → INCLUDE
    - Refund → REDUCES net spending (handled separately)
    - Other/non-expense → EXCLUDE
    """
    if instrument is None or instrument.instrument_type == InstrumentType.UNKNOWN:
        return False
    if transaction.is_credit_card_payment:
        return False
    if transaction.is_internal_transfer:
        return False
    if transaction.transaction_type == TransactionType.CREDIT_CARD_PURCHASE:
        return True
    if transaction.transaction_type == TransactionType.EXPENSE:
        return True
    if transaction.transaction_type == TransactionType.ATM_WITHDRAWAL:
        return True
    # DEBIT alone is NOT automatically spending
    return False


def calculate_monthly_spending(
    db: Session,
    user_id: int,
    year: int,
    month: int,
    instrument_id: Optional[int] = None
) -> Decimal:
    """Calculate total spending for a given month, optionally filtered by instrument."""
    query = (
        db.query(func.sum(Transaction.amount))
        .join(FinancialInstrument, Transaction.financial_instrument_id == FinancialInstrument.id)
        .filter(
            Transaction.user_id == user_id,
            Transaction.is_included_in_spending == True,
            extract('year', Transaction.transaction_date) == year,
            extract('month', Transaction.transaction_date) == month,
            FinancialInstrument.instrument_type != InstrumentType.UNKNOWN,
        )
    )
    if instrument_id:
        query = query.filter(Transaction.financial_instrument_id == instrument_id)
    result = query.scalar()
    return result or Decimal("0")


def calculate_category_spending(
    db: Session,
    user_id: int,
    year: int,
    month: int,
    instrument_id: Optional[int] = None
) -> list[dict]:
    """Category-wise spending breakdown for a month."""
    from app.models.category import Category
    query = (
        db.query(Category.name, Category.color, Category.icon, func.sum(Transaction.amount).label("total"))
        .join(Transaction, Transaction.category_id == Category.id)
        .join(FinancialInstrument, Transaction.financial_instrument_id == FinancialInstrument.id)
        .filter(
            Transaction.user_id == user_id,
            Transaction.is_included_in_spending == True,
            extract('year', Transaction.transaction_date) == year,
            extract('month', Transaction.transaction_date) == month,
            FinancialInstrument.instrument_type != InstrumentType.UNKNOWN,
        )
        .group_by(Category.name, Category.color, Category.icon)
        .order_by(func.sum(Transaction.amount).desc())
    )
    if instrument_id:
        query = query.filter(Transaction.financial_instrument_id == instrument_id)
    return [
        {"name": r.name, "color": r.color, "icon": r.icon, "total": float(r.total)}
        for r in query.all()
    ]


def calculate_instrument_spending(
    db: Session,
    user_id: int,
    year: int,
    month: int,
) -> list[dict]:
    """Account/card-wise spending breakdown."""
    results = (
        db.query(
            FinancialInstrument.id,
            FinancialInstrument.display_name,
            FinancialInstrument.provider_name,
            FinancialInstrument.instrument_type,
            FinancialInstrument.last_four_digits,
            FinancialInstrument.color_tag,
            func.sum(Transaction.amount).label("total"),
            func.count(Transaction.id).label("count")
        )
        .join(Transaction, Transaction.financial_instrument_id == FinancialInstrument.id)
        .filter(
            Transaction.user_id == user_id,
            Transaction.is_included_in_spending == True,
            FinancialInstrument.instrument_type != InstrumentType.UNKNOWN,
            extract('year', Transaction.transaction_date) == year,
            extract('month', Transaction.transaction_date) == month,
        )
        .group_by(
            FinancialInstrument.id,
            FinancialInstrument.display_name,
            FinancialInstrument.provider_name,
            FinancialInstrument.instrument_type,
            FinancialInstrument.last_four_digits,
            FinancialInstrument.color_tag,
        )
        .order_by(func.sum(Transaction.amount).desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "display_name": r.display_name or r.provider_name,
            "provider_name": r.provider_name,
            "instrument_type": r.instrument_type,
            "last_four_digits": r.last_four_digits,
            "color": r.color_tag,
            "total": float(r.total),
            "count": r.count,
        }
        for r in results
    ]


def calculate_monthly_trend(
    db: Session,
    user_id: int,
    months: int = 12,
    instrument_id: Optional[int] = None
) -> list[dict]:
    """Monthly spending trend for the last N months."""
    query = (
        db.query(
            extract('year', Transaction.transaction_date).label("year"),
            extract('month', Transaction.transaction_date).label("month"),
            func.sum(Transaction.amount).label("total"),
            func.count(Transaction.id).label("count"),
        )
        .join(FinancialInstrument, Transaction.financial_instrument_id == FinancialInstrument.id)
        .filter(
            Transaction.user_id == user_id,
            Transaction.is_included_in_spending == True,
            FinancialInstrument.instrument_type != InstrumentType.UNKNOWN,
        )
        .group_by("year", "month")
        .order_by("year", "month")
        .limit(months)
    )
    if instrument_id:
        query = query.filter(Transaction.financial_instrument_id == instrument_id)
    return [
        {
            "year": int(r.year),
            "month": int(r.month),
            "total": float(r.total),
            "count": r.count,
        }
        for r in query.all()
    ]


def update_spending_inclusion(db: Session, transaction: Transaction) -> None:
    """Recalculate and update the is_included_in_spending flag for a transaction."""
    instrument = None
    if transaction.financial_instrument_id:
        instrument = db.query(FinancialInstrument).filter(
            FinancialInstrument.id == transaction.financial_instrument_id
        ).first()
    transaction.is_included_in_spending = is_included_in_spending(transaction, instrument)
    transaction.is_expense = transaction.is_included_in_spending
