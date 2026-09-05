"""
Universal statement upload & processing route.
Handles: PDF (encrypted), Excel (.xlsx/.xls), Word (.docx), CSV
"""
import hashlib
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.import_record import ImportRecord, ImportStatus, ImportSourceType
from app.models.transaction import (
    Transaction, TransactionType, PaymentChannel, ReviewStatus, SourceType
)
from app.models.financial_instrument import FinancialInstrument, InstrumentType
from app.parsers.statements import UniversalStatementParser

router = APIRouter(prefix="/api/statements", tags=["statements"])

ALLOWED_EXTENSIONS = {'pdf', 'xlsx', 'xls', 'xlsm', 'docx', 'doc', 'csv'}
MAX_FILE_MB = 50


@router.post("/upload")
async def upload_statement(
    file: UploadFile = File(...),
    password: Optional[str] = Form(None),
    source: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    filename = file.filename or "upload"
    ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '.{ext}'. Allowed: PDF, Excel (.xlsx/.xls), Word (.docx), CSV"
        )

    content = await file.read()
    if len(content) > MAX_FILE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File too large. Maximum {MAX_FILE_MB}MB allowed.")

    file_hash = hashlib.sha256(content).hexdigest()

    # Check for duplicate import
    existing = db.query(ImportRecord).filter(
        ImportRecord.user_id == current_user.id,
        ImportRecord.file_hash == file_hash,
        ImportRecord.status == ImportStatus.COMPLETED,
    ).first()

    if existing:
        return {
            "already_imported": True,
            "import_id": existing.id,
            "message": "This file was already imported.",
            "stats": {
                "total_parsed": existing.total_count,
                "new_saved": existing.new_count,
                "duplicates_skipped": existing.duplicate_count,
                "excluded_entries": 0,
            }
        }

    src_type_map = {
        'pdf': ImportSourceType.PDF,
        'xlsx': ImportSourceType.EXCEL if hasattr(ImportSourceType, 'EXCEL') else ImportSourceType.CSV,
        'xlsm': ImportSourceType.EXCEL if hasattr(ImportSourceType, 'EXCEL') else ImportSourceType.CSV,
        'xls': ImportSourceType.EXCEL if hasattr(ImportSourceType, 'EXCEL') else ImportSourceType.CSV,
        'docx': ImportSourceType.OTHER if hasattr(ImportSourceType, 'OTHER') else ImportSourceType.CSV,
        'doc': ImportSourceType.OTHER if hasattr(ImportSourceType, 'OTHER') else ImportSourceType.CSV,
        'csv': ImportSourceType.CSV,
    }
    # Fallback: use PDF for pdf, CSV for everything else
    try:
        source_type = src_type_map.get(ext, ImportSourceType.PDF)
    except Exception:
        source_type = ImportSourceType.PDF

    record = ImportRecord(
        user_id=current_user.id,
        filename=filename,
        source=source,
        source_type=source_type,
        file_hash=file_hash,
        status=ImportStatus.PROCESSING,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    # Parse
    try:
        parser = UniversalStatementParser()
        result = parser.parse(content, filename, password=password or "")
    except Exception as e:
        record.status = ImportStatus.FAILED
        record.error_message = str(e)
        db.commit()
        raise HTTPException(status_code=500, detail=f"Parsing error: {e}")

    # Handle password errors
    if result.parse_errors:
        if "PDF_PASSWORD_REQUIRED" in result.parse_errors:
            record.status = ImportStatus.FAILED
            record.error_message = "Password required"
            db.commit()
            return {
                "password_required": True,
                "import_id": record.id,
                "message": "This PDF is password-protected. Please provide the password.",
            }
        if "PDF_WRONG_PASSWORD" in result.parse_errors:
            record.status = ImportStatus.FAILED
            record.error_message = "Wrong password"
            db.commit()
            raise HTTPException(status_code=422, detail="Incorrect PDF password. Please try again.")

    inst = result.instrument
    transactions = result.transactions

    detected_instrument = {
        "bank_name": inst.bank_name,
        "instrument_type": inst.instrument_type,
        "account_last4": inst.account_last4,
        "masked_number": inst.masked_number,
        "cardholder_name": inst.cardholder_name,
        "statement_from": inst.statement_from.isoformat() if inst.statement_from else None,
        "statement_to": inst.statement_to.isoformat() if inst.statement_to else None,
        "credit_limit": str(inst.credit_limit) if inst.credit_limit else None,
        "detection_confidence": inst.confidence,
    }

    # Find or create financial instrument
    fi = _find_or_create_instrument(db, current_user.id, inst)

    # Save transactions
    new_count = 0
    dup_count = 0
    errors_count = 0
    sample_txns = []

    # Map instrument type string → enum
    txn_type_map = {
        "CREDIT": TransactionType.CREDIT,
        "DEBIT": TransactionType.DEBIT,
        "EXPENSE": TransactionType.EXPENSE,
        "CREDIT_CARD_PURCHASE": TransactionType.CREDIT_CARD_PURCHASE,
        "CREDIT_CARD_PAYMENT": TransactionType.CREDIT_CARD_PAYMENT,
        "INTERNAL_TRANSFER": TransactionType.INTERNAL_TRANSFER,
        "REFUND": TransactionType.REFUND,
        "FEE": TransactionType.FEE,
    }
    channel_map = {
        "UPI": PaymentChannel.UPI,
        "CREDIT_CARD": PaymentChannel.CREDIT_CARD,
        "DEBIT_CARD": PaymentChannel.DEBIT_CARD,
        "NET_BANKING": PaymentChannel.NET_BANKING,
        "NEFT": PaymentChannel.NEFT,
        "IMPS": PaymentChannel.IMPS,
        "RTGS": PaymentChannel.RTGS,
        "ATM": PaymentChannel.ATM_WITHDRAWAL,
    }

    # Fetch user categories
    from app.models.category import Category
    from app.models.category_rule import CategoryRule
    user_categories = db.query(Category).filter(Category.user_id == current_user.id).all()
    cat_map = {c.name: c.id for c in user_categories}
    
    # Fetch learned rules
    user_rules = db.query(CategoryRule).filter(CategoryRule.user_id == current_user.id).all()
    rule_map = {r.merchant_pattern: r.category_id for r in user_rules}

    # Fetch family rules
    from app.models.family_rule import FamilyRule
    family_rules = db.query(FamilyRule).filter(FamilyRule.user_id == current_user.id).all()
    family_map = {r.account_pattern: r.is_family for r in family_rules}

    for txn in transactions:
        if txn.is_excluded:
            continue
        if not txn.txn_date or not txn.amount:
            continue

        # Dedup check: same user + date + amount + first 30 chars of description
        desc_key = (txn.description or '')[:30]
        existing_txn = db.query(Transaction).filter(
            Transaction.user_id == current_user.id,
            Transaction.amount == txn.amount,
            Transaction.transaction_date == txn.txn_date,
            Transaction.description.like(f"{desc_key}%"),
        ).first()

        if existing_txn:
            dup_count += 1
            continue

        try:
            # Resolve enums
            resolved_type = txn_type_map.get(
                txn.transaction_type,
                TransactionType.CREDIT_CARD_PURCHASE if not txn.is_debit else TransactionType.EXPENSE
            )
            resolved_channel = channel_map.get(txn.payment_channel, PaymentChannel.CREDIT_CARD)

            db_txn = Transaction(
                user_id=current_user.id,
                financial_instrument_id=fi.id if fi else None,
                transaction_date=txn.txn_date,
                amount=txn.amount,
                transaction_type=resolved_type,
                merchant=txn.merchant,
                merchant_normalized=txn.merchant_normalized,
                description=txn.description,
                payment_channel=resolved_channel,
                category_id=rule_map.get(txn.merchant_normalized) or cat_map.get(txn.category) or cat_map.get("Other"),
                is_expense=txn.is_debit,
                is_included_in_spending=txn.is_debit and not txn.is_excluded,
                is_family=family_map.get(txn.merchant_normalized, False),
                source=f"statement:{record.id}",
                source_type=SourceType.PDF,
                source_file_name=filename,
                source_import_id=record.id,
                source_reference_id=txn.reference_id,
                review_status=ReviewStatus.AUTO_ACCEPTED,
            )
            db.add(db_txn)
            new_count += 1

            if len(sample_txns) < 5:
                sample_txns.append({
                    "date": txn.txn_date.isoformat() if txn.txn_date else None,
                    "merchant": txn.merchant,
                    "amount": float(txn.amount),
                    "is_debit": txn.is_debit,
                    "category": txn.category,
                    "card_last4": getattr(txn, 'card_last4', None),
                })
        except Exception as e:
            errors_count += 1

    db.commit()

    record.status = ImportStatus.COMPLETED
    record.total_count = len(transactions)
    record.new_count = new_count
    record.duplicate_count = dup_count
    record.completed_at = datetime.utcnow()
    db.commit()

    return {
        "import_id": record.id,
        "status": "completed",
        "detected_instrument": detected_instrument,
        "source_format": result.source_format,
        "parse_warnings": [e for e in result.parse_errors if not e.startswith("PDF_")],
        "stats": {
            "total_parsed": len(transactions),
            "new_saved": new_count,
            "duplicates_skipped": dup_count,
            "excluded_entries": len([t for t in transactions if t.is_excluded]),
            "errors": errors_count,
        },
        "sample_transactions": sample_txns,
    }


def _find_or_create_instrument(
    db: Session,
    user_id: int,
    inst,
) -> Optional[FinancialInstrument]:
    if not inst.account_last4 and not inst.bank_name:
        return None

    type_map = {
        "CREDIT_CARD": InstrumentType.CREDIT_CARD,
        "SAVINGS_ACCOUNT": InstrumentType.SAVINGS_ACCOUNT,
        "CURRENT_ACCOUNT": InstrumentType.SAVINGS_ACCOUNT,
    }
    fi_type = type_map.get(inst.instrument_type, InstrumentType.UNKNOWN)

    # Try to find by last4 + bank
    query = db.query(FinancialInstrument).filter(
        FinancialInstrument.user_id == user_id,
        FinancialInstrument.provider_name == inst.bank_name,
    )
    if inst.account_last4:
        query = query.filter(FinancialInstrument.last_four_digits == inst.account_last4)
    existing = query.first()

    if existing:
        return existing

    # Create new
    fi = FinancialInstrument(
        user_id=user_id,
        provider_name=inst.bank_name or "Unknown Bank",
        display_name=f"{inst.bank_name} ••{inst.account_last4}" if inst.account_last4 else inst.bank_name,
        instrument_type=fi_type,
        last_four_digits=inst.account_last4,
        masked_identifier=inst.masked_number,
        is_active=True,
    )
    db.add(fi)
    db.commit()
    db.refresh(fi)
    return fi


@router.get("/supported-formats")
async def get_supported_formats():
    return {
        "formats": [
            {"extension": "pdf", "label": "PDF Statement", "supports_password": True, "icon": "📄"},
            {"extension": "xlsx", "label": "Excel Statement (.xlsx)", "supports_password": False, "icon": "📊"},
            {"extension": "xls", "label": "Excel Statement (.xls)", "supports_password": False, "icon": "📊"},
            {"extension": "docx", "label": "Word Document (.docx)", "supports_password": False, "icon": "📝"},
            {"extension": "csv", "label": "CSV Export", "supports_password": False, "icon": "📋"},
        ],
        "auto_detected": [
            "Bank name", "Account type (Credit Card / Savings)",
            "Card / account number", "Statement period",
            "Cardholder name", "Categories", "Merchant names",
        ]
    }
