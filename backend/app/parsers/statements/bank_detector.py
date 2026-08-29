"""
ICICI Bank Credit Card Statement Parser
Handles encrypted PDFs, multi-card statements
"""
import re
from datetime import datetime, date
from decimal import Decimal
from typing import Optional

import pymupdf
import pdfplumber


# ── Bank identification patterns ──────────────────────────────────────────────
BANK_PATTERNS = {
    "ICICI Bank": [
        r"icici bank", r"icici\.bank\.in", r"aaaci1195h", r"iPal",
        r"Invoice No:\s*\d+", r"HSN Code: 997113"
    ],
    "HDFC Bank": [
        r"hdfc bank", r"hdfcbank\.com", r"HDFC BANK LTD",
        r"netbanking\.hdfcbank", r"SmartBuy"
    ],
    "SBI": [
        r"state bank of india", r"sbicard", r"SBI Card",
        r"sbicard\.com", r"sbicards"
    ],
    "Axis Bank": [
        r"axis bank", r"axisbank\.com", r"AXIS BANK LIMITED"
    ],
    "Kotak Bank": [
        r"kotak mahindra", r"kotak bank", r"kotakbank\.com"
    ],
    "Yes Bank": [
        r"yes bank", r"yesbank\.in", r"YBL"
    ],
    "IndusInd Bank": [
        r"indusind bank", r"indusind\.com"
    ],
    "American Express": [
        r"american express", r"amex", r"americanexpress\.com"
    ],
}

# ── Instrument type detection ──────────────────────────────────────────────────
CC_KEYWORDS = [
    "credit card", "credit limit", "minimum amount due", "statement date",
    "payment due date", "reward points", "cash advance", "total amount due",
    "credit card statement", "cc statement", "card statement",
]

SAVINGS_KEYWORDS = [
    "savings account", "current account", "account statement",
    "balance brought forward", "opening balance", "closing balance",
    "debit card", "passbook", "sweep",
]


def detect_bank(text: str) -> str:
    text_lower = text.lower()
    for bank, patterns in BANK_PATTERNS.items():
        for p in patterns:
            if re.search(p, text_lower, re.IGNORECASE):
                return bank
    return "Unknown Bank"


def detect_instrument_type(text: str) -> str:
    text_lower = text.lower()
    cc_score = sum(1 for kw in CC_KEYWORDS if kw in text_lower)
    sa_score = sum(1 for kw in SAVINGS_KEYWORDS if kw in text_lower)
    if cc_score > sa_score:
        return "CREDIT_CARD"
    elif sa_score > 0:
        return "SAVINGS_ACCOUNT"
    return "UNKNOWN"


def extract_card_numbers(text: str) -> list[str]:
    """
    Extract masked card numbers like 4477XXXXXXXX9003, 4375 XXXX XXXX 3010
    Also handles: XXXX-XXXX-XXXX-1234
    """
    patterns = [
        r'\b\d{4}X{4,8}\d{4}\b',               # 4477XXXXXXXX9003
        r'\b\d{4}[Xx\*]{4,8}\d{4}\b',            # 4375XXXX3010
        r'\b\d{4}[\s\-][X\*]{4}[\s\-][X\*]{4}[\s\-]\d{4}\b',  # 4375 XXXX XXXX 3010
        r'\b\d{4}[Xx\*]{4}\d{4}\b',              # short form
    ]
    results = set()
    for pattern in patterns:
        for m in re.finditer(pattern, text):
            raw = m.group().replace(' ', '').replace('-', '')
            # Extract last 4
            digits = re.findall(r'\d', raw)
            if len(digits) >= 4:
                last4 = ''.join(digits[-4:])
                results.add((raw, last4))
    return list(results)


def extract_statement_period(text: str) -> tuple[Optional[str], Optional[str]]:
    patterns = [
        r'Statement period\s*[:\-]\s*(\w+ \d+,\s*\d{4})\s*to\s*(\w+ \d+,\s*\d{4})',
        r'Statement Date\s*[:\-]?\s*(\d{2}[/\-]\d{2}[/\-]\d{4})',
        r'Period\s*[:\-]?\s*(\d{2}[/\-]\d{2}[/\-]\d{4})\s*to\s*(\d{2}[/\-]\d{2}[/\-]\d{4})',
        r'From\s*[:\-]?\s*(\d{2}[/\-]\d{2}[/\-]\d{4})\s*to\s*(\d{2}[/\-]\d{2}[/\-]\d{4})',
    ]
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            groups = m.groups()
            if len(groups) == 2:
                return groups[0], groups[1]
            elif len(groups) == 1:
                return groups[0], None
    return None, None


def parse_amount(amount_str: str) -> tuple[Decimal, bool]:
    """Returns (amount, is_credit). is_credit=True means money came in (payment/refund)."""
    if not amount_str:
        return Decimal("0"), False
    
    s = amount_str.strip()
    is_credit = s.upper().endswith("CR") or s.startswith("+")
    
    # Remove CR, currency symbols, commas
    clean = re.sub(r'[CR\+\-₹`\$,\s]', '', s, flags=re.IGNORECASE)
    
    try:
        return Decimal(clean), is_credit
    except Exception:
        return Decimal("0"), False


def parse_date(date_str: str) -> Optional[date]:
    formats = [
        "%d/%m/%Y", "%d-%m-%Y", "%d/%m/%y", "%d-%m-%y",
        "%B %d, %Y", "%b %d, %Y", "%d %B %Y", "%d %b %Y",
        "%Y-%m-%d",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(date_str.strip(), fmt).date()
        except ValueError:
            continue
    return None


def normalize_merchant(raw: str) -> str:
    """Clean up merchant names from credit card statements."""
    if not raw:
        return raw
    
    # Remove location suffix (CITY IN, CITY US etc.)
    cleaned = re.sub(r'\s+[A-Z]{2,20}\s+IN\s*$', '', raw.strip())
    cleaned = re.sub(r'\s+[A-Z]{2,20}\s+US\s*$', '', cleaned)
    
    # Remove common prefixes
    for prefix in ["PHP*", "PAY*", "PNB*", "BBPS/", "BBPS*"]:
        cleaned = cleaned.replace(prefix, "")
    
    # Known normalizations
    normalizations = {
        r'AMZN|AMAZON IN|AMAZONIN|AMAZON\.IN': 'Amazon',
        r'ZEPTO(NOW)?|Zepto Marketplace': 'Zepto',
        r'MEESHO|Meesho Technologies': 'Meesho',
        r'SMART BAZAAR': 'Smart Bazaar',
        r'MEDPLUS': 'MedPlus',
        r'IRCTC': 'IRCTC',
        r'PHONEPE|PhonePe': 'PhonePe',
        r'AIRTEL|BHARTI AIRTEL': 'Airtel',
        r'ASSPL': 'Amazon (ASSPL)',
        r'Fashnear': 'Fashnear',
        r'PURPLLE|Purplle': 'Purplle',
        r'METROPOLIS': 'Metropolis Healthcare',
    }
    for pattern, replacement in normalizations.items():
        if re.search(pattern, cleaned, re.IGNORECASE):
            return replacement
    
    return cleaned.strip().title()


# Category detection based on merchant / description
CATEGORY_RULES = [
    (r'zepto|amazon|smart bazaar|flipkart|blinkit|swiggy instamart|bigbasket|meesho|purplle|asspl|fashne', 'Shopping'),
    (r'swiggy|zomato|restaurant|food|eats|cafe|kitchen|biryani|dominos|kfc|mcdonalds|pizza|hotel', 'Food'),
    (r'irctc|railway|train|flight|indigo|spicejet|vistara|ola|uber|rapido|metro', 'Travel'),
    (r'petrol|fuel|hp petro|indian oil|bpcl|shell|nayara', 'Fuel'),
    (r'airtel|jio|vodafone|bsnl|tata sky|dish tv|hotstar|netflix|amazon prime|spotify|youtube premium', 'Subscriptions'),
    (r'electricity|water|gas|bescom|tneb|tangedco|mahanagar|msedcl', 'Utilities'),
    (r'medplus|pharmacy|hospital|clinic|healthcare|lab|diagnostic|metropolis|dr\.|physician|medicine|carewell', 'Healthcare'),
    (r'insurance|lic|term plan|health insurance|motor insurance|phonepe insurance', 'Insurance'),
    (r'emi|principal amortization|interest amount', 'Bills'),
    (r'interest charges|igst-ci|late fee|gst', 'Other'),
    (r'institute|college|university|school|tuition|icai|icsi|coaching|anusuya', 'Education'),
    (r'salon|spa|beauty|haircut', 'Personal Care'),
    (r'rent|flat|house|apartment|maintenance|society', 'Rent'),
]


def categorize(merchant: str, description: str, is_credit: bool) -> str:
    if is_credit:
        return "Transfers"
    
    text = f"{merchant} {description}".lower()
    for pattern, category in CATEGORY_RULES:
        if re.search(pattern, text, re.IGNORECASE):
            return category
    return "Other"
