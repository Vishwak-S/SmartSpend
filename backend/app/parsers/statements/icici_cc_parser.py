"""
ICICI Bank Credit Card Statement Parser
Handles multi-card ICICI statements, encrypted PDFs
"""
import re
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Optional
from datetime import date

from .bank_detector import (
    extract_card_numbers, extract_statement_period,
    parse_amount, parse_date, normalize_merchant, categorize
)


@dataclass
class ParsedTransaction:
    date: Optional[date]
    serial_no: Optional[str]
    description: str
    reward_points: int
    amount: Decimal
    is_credit: bool           # True = money received (payment/refund)
    card_last4: Optional[str]
    merchant: str
    merchant_normalized: str
    category: str
    payment_channel: str = "CREDIT_CARD"
    transaction_type: str = "CREDIT_CARD_PURCHASE"
    is_excluded: bool = False  # CC payments, charges etc.


@dataclass
class ParsedStatement:
    bank_name: str
    instrument_type: str
    card_numbers: list[tuple[str, str]]   # [(masked_number, last4), ...]
    statement_from: Optional[str]
    statement_to: Optional[str]
    total_amount_due: Optional[Decimal]
    minimum_amount_due: Optional[Decimal]
    credit_limit: Optional[Decimal]
    cardholder_name: Optional[str]
    transactions: list[ParsedTransaction]
    raw_text: str
    confidence: float = 0.9


class IciciBankCCParser:
    """Parser specifically tuned for ICICI Bank Credit Card statements."""

    # ICICI transaction table columns:
    # Date | SerNo. | Transaction Details | Reward Points | Intl.# amount | Amount (in₹)
    
    TX_ROW_PATTERN = re.compile(
        r'(\d{2}/\d{2}/\d{4})\s+'           # Date  DD/MM/YYYY
        r'(\d{10,14})\s+'                    # Serial No (10-14 digits)
        r'(.+?)\s+'                          # Description (non-greedy)
        r'(\d+)\s+'                          # Reward points
        r'([\d,\.]+)?\s*'                    # Intl amount (optional)
        r'([\d,\.]+(?:\.\d{2})?(?:\s*CR)?)', # Amount (with optional CR)
        re.MULTILINE
    )

    # Simpler alternative: parse line-by-line from raw text
    DATE_LINE_RE = re.compile(r'^(\d{2}/\d{2}/\d{4})\s+(\d{10,14})\s+(.+)$')
    CARD_HEADER_RE = re.compile(r'\b(\d{4}X{4,8}\d{4})\b')
    AMOUNT_RE = re.compile(r'([\d,]+\.\d{2})(\s*CR)?$')

    def parse(self, text_pages: list[str]) -> ParsedStatement:
        full_text = "\n".join(text_pages)

        # Extract metadata
        card_numbers = extract_card_numbers(full_text)
        period_from, period_to = extract_statement_period(full_text)
        bank_name = "ICICI Bank"
        instrument_type = "CREDIT_CARD"

        # Extract financial summary
        total_due = self._extract_amount(full_text, r'Total Amount due\s+[`₹]?([\d,]+\.\d{2})')
        min_due = self._extract_amount(full_text, r'Minimum Amount due\s+[`₹]?([\d,]+\.\d{2})')
        credit_limit = self._extract_amount(full_text, r'Credit Limit[^₹`\n]*[`₹]?([\d,]+\.\d{2})')
        cardholder = self._extract_name(full_text)

        # Parse transactions page by page
        transactions = []
        current_card = None

        for page_text in text_pages:
            lines = page_text.split('\n')
            i = 0
            while i < len(lines):
                line = lines[i].strip()

                # Detect card section header
                card_match = self.CARD_HEADER_RE.search(line)
                if card_match and len(line.strip()) < 30:
                    raw_card = card_match.group(1)
                    digits = re.findall(r'\d', raw_card)
                    if len(digits) >= 4:
                        current_card = ''.join(digits[-4:])
                    i += 1
                    continue

                # Try to parse a transaction row
                txn = self._parse_transaction_line(line, current_card)
                if txn:
                    transactions.append(txn)

                i += 1

        return ParsedStatement(
            bank_name=bank_name,
            instrument_type=instrument_type,
            card_numbers=card_numbers,
            statement_from=period_from,
            statement_to=period_to,
            total_amount_due=total_due,
            minimum_amount_due=min_due,
            credit_limit=credit_limit,
            cardholder_name=cardholder,
            transactions=transactions,
            raw_text=full_text,
            confidence=0.92,
        )

    def _parse_transaction_line(self, line: str, card_last4: Optional[str]) -> Optional[ParsedTransaction]:
        """Parse a single transaction line like:
        18/07/2026  13807111756  NEFT PAYMENT RECEIVED  0  12,000.00 CR
        """
        line = line.strip()
        if not line:
            return None

        # Must start with a date
        date_match = re.match(r'^(\d{2}/\d{2}/\d{4})\s+', line)
        if not date_match:
            return None

        txn_date = parse_date(date_match.group(1))
        rest = line[date_match.end():]

        # Serial number (10-14 digits)
        serial_match = re.match(r'^(\d{10,14})\s+', rest)
        if not serial_match:
            return None

        serial_no = serial_match.group(1)
        rest = rest[serial_match.end():]

        # Amount at end: could be "12,000.00 CR" or "1,250.00"
        amount_match = re.search(r'([\d,]+\.\d{2})\s*(CR)?\s*$', rest)
        if not amount_match:
            return None

        amount_str = amount_match.group(1)
        is_credit = bool(amount_match.group(2))
        description_part = rest[:amount_match.start()].strip()

        # Remove reward points and intl amount from the end of description
        # Reward points are typically a standalone number at the end
        desc_match = re.match(r'^(.+?)\s+(\d+)\s+([\d,]+\.\d{2})?\s*$', description_part)
        if desc_match:
            description = desc_match.group(1).strip()
            reward_points = int(desc_match.group(2))
        else:
            description = description_part.strip()
            reward_points = 0

        amount, _ = parse_amount(amount_str)
        merchant = normalize_merchant(description)
        category = categorize(merchant, description, is_credit)

        # Determine transaction type
        if is_credit:
            if "payment received" in description.lower():
                tx_type = "CREDIT_CARD_PAYMENT"
                is_excluded = True
            else:
                tx_type = "REFUND"
                is_excluded = False
        elif any(kw in description.lower() for kw in ["interest charges", "igst-ci", "gst", "late fee", "over limit", "processing fee", "amortization"]):
            tx_type = "FEE"
            is_excluded = True
        else:
            tx_type = "CREDIT_CARD_PURCHASE"
            is_excluded = False

        return ParsedTransaction(
            date=txn_date,
            serial_no=serial_no,
            description=description,
            reward_points=reward_points,
            amount=amount,
            is_credit=is_credit,
            card_last4=card_last4,
            merchant=merchant,
            merchant_normalized=merchant,
            category=category,
            payment_channel="CREDIT_CARD",
            transaction_type=tx_type,
            is_excluded=is_excluded,
        )

    def _extract_amount(self, text: str, pattern: str) -> Optional[Decimal]:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            try:
                return Decimal(m.group(1).replace(',', ''))
            except Exception:
                pass
        return None

    def _extract_name(self, text: str) -> Optional[str]:
        patterns = [
            r'(?:Mr|Mrs|Ms|Dr)\.\s+([A-Z][A-Z\s]+)',
            r'Dear\s+([A-Z][A-Z\s]+)',
            r'Customer Name\s*[:\-]\s*([A-Z][A-Za-z\s]+)',
        ]
        for p in patterns:
            m = re.search(p, text)
            if m:
                name = m.group(1).strip()
                if len(name) > 3 and len(name) < 60:
                    return name.title()
        return None
