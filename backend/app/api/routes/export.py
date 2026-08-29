import io
import csv
from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import extract
from typing import Optional
from datetime import date
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.transaction import Transaction

router = APIRouter(prefix="/api/export", tags=["export"])


@router.post("/csv")
async def export_csv(
    year: Optional[int] = None,
    month: Optional[int] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    instrument_id: Optional[int] = None,
    category_id: Optional[int] = None,
    mode: str = Query("detailed", regex="^(detailed|summary)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(Transaction)
        .options(joinedload(Transaction.financial_instrument), joinedload(Transaction.category))
        .filter(Transaction.user_id == current_user.id, Transaction.is_included_in_spending == True)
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

    transactions = query.order_by(Transaction.transaction_date.desc()).all()

    output = io.StringIO()
    writer = csv.writer(output)

    headers = [
        "Date", "Bank", "Instrument", "Instrument Type", "Last 4 Digits",
        "Transaction Type", "Amount", "Merchant", "Category", "Payment Channel",
        "Credit Card Payment", "Internal Transfer", "Included In Spending",
        "Source", "Confidence", "Reference"
    ]
    writer.writerow(headers)

    for t in transactions:
        writer.writerow([
            t.transaction_date.isoformat() if t.transaction_date else "",
            t.financial_instrument.provider_name if t.financial_instrument else "",
            t.financial_instrument.display_name or t.financial_instrument.provider_name if t.financial_instrument else "",
            t.financial_instrument.instrument_type if t.financial_instrument else "",
            t.financial_instrument.last_four_digits if t.financial_instrument else "",
            t.transaction_type,
            float(t.amount),
            t.merchant or "",
            t.category.name if t.category else "",
            t.payment_channel,
            t.is_credit_card_payment,
            t.is_internal_transfer,
            t.is_included_in_spending,
            t.source_type or "",
            round(t.parser_confidence or 0, 2),
            t.external_transaction_id or "",
        ])

    output.seek(0)
    filename = f"smartspend_export_{year or 'all'}_{month or 'all'}.csv"
    return StreamingResponse(
        io.BytesIO(output.getvalue().encode('utf-8-sig')),  # BOM for Excel
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
