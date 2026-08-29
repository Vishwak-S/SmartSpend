from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.transaction import Transaction, TransactionType, PaymentChannel, ReviewStatus, SourceType
from app.models.financial_instrument import FinancialInstrument, InstrumentType
from app.models.import_record import ImportRecord, ImportStatus, ImportSourceType
from app.parsers.sms.sms_parser import SmsParser, normalize_merchant
from app.services.duplicate_detection import find_duplicate
from app.analytics.spending_engine import update_spending_inclusion
from datetime import datetime

router = APIRouter(prefix="/api/sms", tags=["sms"])
sms_parser = SmsParser()


class SmsParseRequest(BaseModel):
    text: str
    sender: str = ""


class SmsImportRequest(BaseModel):
    text: str
    sender: str = ""
    # Optional user overrides
    financial_instrument_id: Optional[int] = None
    category_id: Optional[int] = None


@router.post("/parse")
async def parse_sms(
    data: SmsParseRequest,
    current_user: User = Depends(get_current_user),
):
    """Parse SMS text and return extracted fields for preview — does not save."""
    result = sms_parser.parse(data.text, data.sender)
    return {
        "amount": float(result.amount) if result.amount else None,
        "transaction_date": result.transaction_date.isoformat() if result.transaction_date else None,
        "merchant": result.merchant,
        "merchant_normalized": normalize_merchant(result.merchant) if result.merchant else None,
        "provider_name": result.provider_name,
        "last_four_digits": result.last_four_digits,
        "account_hint": result.account_hint,
        "reference_id": result.reference_id,
        "upi_id": result.upi_id,
        "transaction_type": result.transaction_type,
        "payment_channel": result.payment_channel,
        "payment_app_hint": result.payment_app_hint,
        "confidence": result.confidence,
    }


@router.post("/import")
async def import_sms(
    data: SmsImportRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Parse and import SMS transaction."""
    parsed = sms_parser.parse(data.text, data.sender)

    if not parsed.amount:
        return {"success": False, "error": "Could not extract amount from SMS"}

    # Find or create financial instrument
    instrument_id = data.financial_instrument_id
    if not instrument_id and parsed.provider_name:
        # Try to find existing instrument
        instrument = db.query(FinancialInstrument).filter(
            FinancialInstrument.user_id == current_user.id,
            FinancialInstrument.provider_name == parsed.provider_name,
        ).first()
        if parsed.last_four_digits and instrument is None:
            instrument = db.query(FinancialInstrument).filter(
                FinancialInstrument.user_id == current_user.id,
                FinancialInstrument.last_four_digits == parsed.last_four_digits,
            ).first()
        if instrument is None:
            # Auto-create as UNKNOWN
            instrument = FinancialInstrument(
                user_id=current_user.id,
                provider_name=parsed.provider_name or "Unknown Bank",
                last_four_digits=parsed.last_four_digits,
                instrument_type=InstrumentType.UNKNOWN,
            )
            db.add(instrument)
            db.flush()
        instrument_id = instrument.id

    merchant_normalized = normalize_merchant(parsed.merchant) if parsed.merchant else None

    txn_data = {
        "user_id": current_user.id,
        "financial_instrument_id": instrument_id,
        "external_transaction_id": parsed.reference_id or parsed.upi_id,
        "amount": parsed.amount,
        "currency": "INR",
        "transaction_date": parsed.transaction_date or datetime.now().date(),
        "transaction_type": parsed.transaction_type or "UNKNOWN",
        "merchant": parsed.merchant,
        "merchant_normalized": merchant_normalized,
        "payment_channel": parsed.payment_channel or "UNKNOWN",
        "payment_app_hint": parsed.payment_app_hint,
        "source_type": SourceType.SMS,
        "parser_confidence": parsed.confidence,
        "review_status": ReviewStatus.AUTO_ACCEPTED if parsed.confidence >= 0.90 else ReviewStatus.PENDING,
    }

    # Duplicate detection
    existing, dup_score, dup_reason = find_duplicate(db, current_user.id, {
        **txn_data,
        "transaction_date": parsed.transaction_date,
    })

    if existing and dup_score >= 0.95:
        return {
            "success": True,
            "duplicate": True,
            "duplicate_score": dup_score,
            "existing_id": existing.id,
            "message": "Exact duplicate detected — transaction already exists",
        }

    if existing and dup_score >= 0.70:
        return {
            "success": False,
            "probable_duplicate": True,
            "duplicate_score": dup_score,
            "duplicate_reason": dup_reason,
            "existing_id": existing.id,
            "message": "Probable duplicate — please review",
            "actions": ["skip", "import_as_new", "merge"],
        }

    # Create new transaction
    t = Transaction(**txn_data)
    if data.category_id:
        t.category_id = data.category_id
    db.add(t)
    db.flush()
    update_spending_inclusion(db, t)
    db.commit()
    db.refresh(t)

    return {
        "success": True,
        "duplicate": False,
        "transaction_id": t.id,
        "message": "Transaction imported successfully",
        "needs_review": t.review_status == ReviewStatus.PENDING,
    }
