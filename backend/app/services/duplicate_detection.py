"""
Duplicate Detection Engine — cross-source duplicate matching.
Priority: (1) external ref IDs, (2) composite key, (3) fuzzy merchant
"""
from sqlalchemy.orm import Session
from sqlalchemy import and_, func
from decimal import Decimal
from datetime import date, timedelta
from typing import Optional
from app.models.transaction import Transaction
import re


def compute_match_score(t1: dict, t2: Transaction) -> float:
    """Compute a similarity score between a new transaction and an existing one."""
    score = 0.0

    # Priority 1: External reference ID match (strongest)
    if t1.get('external_transaction_id') and t2.external_transaction_id:
        if t1['external_transaction_id'].strip().lower() == t2.external_transaction_id.strip().lower():
            return 1.0

    # Priority 2: Composite key (amount + date + instrument + type)
    amount_match = abs(float(t1.get('amount', 0)) - float(t2.amount)) < 0.01
    date_match = False
    if t1.get('transaction_date') and t2.transaction_date:
        diff = abs((t1['transaction_date'] - t2.transaction_date).days)
        date_match = diff <= 1  # Allow 1-day difference

    if amount_match and date_match:
        score += 0.6
        # Check instrument match
        if (t1.get('financial_instrument_id') and
                t1['financial_instrument_id'] == t2.financial_instrument_id):
            score += 0.2

        # Check merchant similarity
        m1 = _normalize_for_comparison(t1.get('merchant', '') or '')
        m2 = _normalize_for_comparison(t2.merchant or '')
        if m1 and m2 and (m1 in m2 or m2 in m1 or _similarity(m1, m2) > 0.8):
            score += 0.2

    return min(score, 1.0)


def _normalize_for_comparison(text: str) -> str:
    return re.sub(r'[^a-z0-9]', '', text.lower())


def _similarity(s1: str, s2: str) -> float:
    """Simple character overlap similarity."""
    if not s1 or not s2:
        return 0.0
    longer = max(len(s1), len(s2))
    common = sum(c1 == c2 for c1, c2 in zip(s1, s2))
    return common / longer


def find_duplicate(db: Session, user_id: int, transaction_data: dict) -> tuple[Optional[Transaction], float, str]:
    """
    Find a potential duplicate transaction.
    Returns: (existing_transaction, confidence, reason)
    - confidence 1.0 = definite duplicate
    - confidence 0.7-0.99 = probable duplicate, show merge UI
    - confidence < 0.7 = no duplicate
    """
    # Quick check by external transaction ID first
    ext_id = transaction_data.get('external_transaction_id')
    if ext_id:
        existing = db.query(Transaction).filter(
            Transaction.user_id == user_id,
            Transaction.external_transaction_id == ext_id
        ).first()
        if existing:
            return existing, 1.0, "Exact reference ID match"

    # Date range window
    txn_date = transaction_data.get('transaction_date')
    if not txn_date:
        return None, 0.0, "No date"

    window_start = txn_date - timedelta(days=1)
    window_end = txn_date + timedelta(days=1)
    amount = transaction_data.get('amount')

    # Query candidates in date window with same approximate amount
    candidates = db.query(Transaction).filter(
        Transaction.user_id == user_id,
        Transaction.transaction_date >= window_start,
        Transaction.transaction_date <= window_end,
    ).all()

    best_match = None
    best_score = 0.0
    best_reason = ""

    for candidate in candidates:
        score = compute_match_score(transaction_data, candidate)
        if score > best_score:
            best_score = score
            best_match = candidate
            best_reason = f"Composite match (score: {score:.2f})"

    if best_score >= 0.95:
        return best_match, best_score, best_reason
    elif best_score >= 0.70:
        return best_match, best_score, f"Probable duplicate — {best_reason}"
    return None, 0.0, "No duplicate found"


def enrich_transaction(existing: Transaction, new_data: dict) -> Transaction:
    """Safely enrich an existing transaction with new information from another source."""
    # Only add info we don't have yet — never overwrite
    if not existing.external_transaction_id and new_data.get('external_transaction_id'):
        existing.external_transaction_id = new_data['external_transaction_id']
    if not existing.merchant and new_data.get('merchant'):
        existing.merchant = new_data['merchant']
    if not existing.merchant_normalized and new_data.get('merchant_normalized'):
        existing.merchant_normalized = new_data['merchant_normalized']
    if (not existing.reference_id if hasattr(existing, 'reference_id') else True) and new_data.get('source_reference_id'):
        existing.source_reference_id = new_data['source_reference_id']
    if existing.payment_channel == 'UNKNOWN' and new_data.get('payment_channel') != 'UNKNOWN':
        existing.payment_channel = new_data['payment_channel']
    return existing
