"""
Universal Bank Statement Parser
Works for ALL banks - auto-detects format, extracts transactions generically.
Supports: PDF (encrypted/plain), Excel (.xlsx/.xls), Word (.docx), CSV
"""
import re
import io
from decimal import Decimal, InvalidOperation
from datetime import datetime, date
from typing import Optional
from dataclasses import dataclass, field


# ── Output data structures ────────────────────────────────────────────────────

@dataclass
class DetectedInstrument:
    """Auto-detected bank/card info from statement."""
    bank_name: str                  # "ICICI Bank", "HDFC Bank", etc.
    instrument_type: str            # "CREDIT_CARD" | "SAVINGS_ACCOUNT" | "CURRENT_ACCOUNT" | "UNKNOWN"
    account_last4: Optional[str]    # Last 4 digits of account/card
    masked_number: Optional[str]    # Full masked like "4477XXXXXXXX9003"
    cardholder_name: Optional[str]
    statement_from: Optional[date]
    statement_to: Optional[date]
    credit_limit: Optional[Decimal] = None
    confidence: float = 0.0


@dataclass
class ParsedTransaction:
    txn_date: Optional[date]
    description: str
    merchant: str
    merchant_normalized: str
    amount: Decimal
    is_debit: bool                  # True = money going out
    transaction_type: str           # DEBIT/CREDIT/REFUND/FEE/PAYMENT
    payment_channel: str            # UPI/NEFT/CARD/ATM/etc.
    reference_id: Optional[str]
    balance_after: Optional[Decimal]
    category: str
    card_last4: Optional[str]       # Which card (for multi-card statements)
    is_excluded: bool = False       # CC payments, internal transfers, fees
    raw_row: list = field(default_factory=list)
    confidence: float = 0.9


@dataclass
class ParseResult:
    instrument: DetectedInstrument
    transactions: list[ParsedTransaction]
    source_format: str              # "PDF" | "XLSX" | "XLS" | "DOCX" | "CSV"
    total_pages: int
    parse_errors: list[str]
    raw_text_sample: str            # First 500 chars for debugging


# ── Bank identification ───────────────────────────────────────────────────────

BANK_SIGNATURES = {
    "ICICI Bank": [
        r"icici bank", r"aaaci1195h", r"ipal", r"invoice no.*\d{10,16}",
        r"icici bank credit card", r"iмobile", r"imobile pay",
    ],
    "HDFC Bank": [
        r"hdfc bank", r"hdfcbank", r"hdfc bank limited", r"smartbuy",
        r"netbanking\.hdfcbank", r"hdfcbank\.com",
    ],
    "SBI": [
        r"state bank of india", r"sbi card", r"sbicard", r"sbi bank",
        r"sbicards\.com",
    ],
    "Axis Bank": [
        r"axis bank", r"axisbank", r"axis bank limited",
    ],
    "Kotak Bank": [
        r"kotak mahindra", r"kotak bank", r"kotakbank",
    ],
    "Yes Bank": [
        r"yes bank", r"yesbank",
    ],
    "IndusInd Bank": [
        r"indusind bank", r"indusind",
    ],
    "IDFC First Bank": [
        r"idfc first", r"idfcfirst",
    ],
    "Federal Bank": [
        r"federal bank", r"federalbank\.co\.in",
    ],
    "RBL Bank": [
        r"rbl bank", r"ratnakar bank",
    ],
    "Standard Chartered": [
        r"standard chartered", r"sc bank",
    ],
    "Citi Bank": [
        r"citibank", r"citi bank", r"citicorp",
    ],
    "American Express": [
        r"american express", r"\bamex\b", r"americanexpress\.com",
    ],
    "Union Bank": [
        r"union bank of india", r"union bank",
    ],
    "Bank of Baroda": [
        r"bank of baroda", r"\bbob\b.*bank",
    ],
    "Canara Bank": [
        r"canara bank",
    ],
    "Punjab National Bank": [
        r"punjab national bank", r"\bpnb\b.*bank",
    ],
    "Bank of India": [
        r"bank of india",
    ],
    "Google Pay": [
        r"google pay", r"gpay\.app", r"google payment",
    ],
    "PhonePe": [
        r"phonepe", r"phone pe",
    ],
    "Paytm": [
        r"paytm payments bank", r"paytm bank",
    ],
}


def detect_bank(text: str) -> tuple[str, float]:
    """Returns (bank_name, confidence)."""
    text_lower = text.lower()
    scores: dict[str, int] = {}
    for bank, patterns in BANK_SIGNATURES.items():
        score = 0
        for p in patterns:
            if re.search(p, text_lower, re.IGNORECASE):
                score += 1
        if score > 0:
            scores[bank] = score

    if not scores:
        return "Unknown Bank", 0.0

    best = max(scores, key=lambda b: scores[b])
    confidence = min(scores[best] / 3.0, 1.0)
    return best, confidence


# ── Instrument type detection ─────────────────────────────────────────────────

CC_SIGNALS = [
    r"credit card", r"credit limit", r"minimum amount due",
    r"payment due date", r"reward points", r"cash advance",
    r"total amount due", r"statement date", r"card statement",
    r"outstanding", r"unbilled", r"emi.*conversion",
]

SAVINGS_SIGNALS = [
    r"savings account", r"current account", r"account statement",
    r"opening balance", r"closing balance", r"available balance",
    r"passbook", r"account number", r"ifsc", r"debit card",
    r"sweep.*fd", r"fd.*sweep",
]


def detect_instrument_type(text: str) -> tuple[str, float]:
    """Returns (type, confidence)."""
    lower = text.lower()
    cc_hits = sum(1 for s in CC_SIGNALS if re.search(s, lower))
    sa_hits = sum(1 for s in SAVINGS_SIGNALS if re.search(s, lower))

    total = cc_hits + sa_hits
    if total == 0:
        return "UNKNOWN", 0.3

    if cc_hits > sa_hits:
        return "CREDIT_CARD", min(cc_hits / 4.0, 1.0)
    else:
        return "SAVINGS_ACCOUNT", min(sa_hits / 4.0, 1.0)


# ── Account / Card number extraction ─────────────────────────────────────────

CARD_PATTERNS = [
    # 4477XXXXXXXX9003
    r'\b(\d{4})([Xx\*]{4,8})(\d{4})\b',
    # 4375 XXXX XXXX 3010
    r'\b(\d{4})\s([Xx\*]{4})\s([Xx\*]{4})\s(\d{4})\b',
    # XXXX-XXXX-XXXX-1234
    r'\b([Xx\*]{4})\-([Xx\*]{4})\-([Xx\*]{4})\-(\d{4})\b',
    # Account: XXXX1234 or XXXXXXXX1234
    r'\bAccount\s*(?:No|Number|#)?[:\.\s]+[Xx\*\d]{5,15}\b',
]

ACCOUNT_NUMBER_PATTERNS = [
    r'A/c\.?\s*(?:No\.?\s*)?[:\-]?\s*([Xx\*\d]{6,18})',
    r'Account\s*(?:No\.?|Number)[:\s]*([Xx\*\d]{6,18})',
    r'Acct\.?\s*(?:No\.?\s*)?[:\-]?\s*([Xx\*\d]{6,18})',
    r'\bA/c\s+(\d{6,18})\b',
]


def extract_account_info(text: str) -> tuple[Optional[str], Optional[str]]:
    """Returns (masked_number, last4_digits)."""
    # Credit card patterns
    for pattern in CARD_PATTERNS:
        for m in re.finditer(pattern, text, re.IGNORECASE):
            raw = m.group(0).replace(' ', '').replace('-', '')
            digits = re.findall(r'\d', raw)
            if len(digits) >= 4:
                return raw, ''.join(digits[-4:])

    # Account number patterns
    for pattern in ACCOUNT_NUMBER_PATTERNS:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            raw = m.group(1).strip()
            digits = re.findall(r'\d', raw)
            if len(digits) >= 4:
                last4 = ''.join(digits[-4:])
                masked = f"XXXXXXXX{last4}"
                return masked, last4

    return None, None


def extract_all_card_numbers(text: str) -> list[tuple[str, str]]:
    """Extract all card numbers from multi-card statements. Returns [(masked, last4)]."""
    results = []
    seen_last4 = set()

    for pattern in CARD_PATTERNS:
        for m in re.finditer(pattern, text, re.IGNORECASE):
            raw = m.group(0).replace(' ', '').replace('-', '')
            digits = re.findall(r'\d', raw)
            if len(digits) >= 4:
                last4 = ''.join(digits[-4:])
                if last4 not in seen_last4:
                    seen_last4.add(last4)
                    results.append((raw, last4))

    return results


# ── Cardholder name ───────────────────────────────────────────────────────────

NAME_PATTERNS = [
    r'(?:Mr|Mrs|Ms|Dr|Prof)\.?\s+([A-Z][A-Z\s]{3,50})',
    r'Dear\s+(?:Mr|Mrs|Ms|Dr)\.?\s+([A-Z][A-Za-z\s]{3,40})',
    r'Customer\s+Name\s*[:\-]\s*([A-Za-z\s]{4,50})',
    r'Name\s*[:\-]\s*([A-Z][A-Za-z\s]{4,50})',
    r'Prepared for[:\s]+([A-Z][A-Za-z\s]{4,50})',
    r'Account\s+Holder[:\s]+([A-Z][A-Za-z\s]{4,50})',
]


def extract_cardholder_name(text: str) -> Optional[str]:
    for pattern in NAME_PATTERNS:
        m = re.search(pattern, text)
        if m:
            name = m.group(1).strip()
            # Filter out junk (must be mostly alpha)
            if len(name) >= 3 and re.match(r'^[A-Za-z\s\.]+$', name):
                return name.title()
    return None


# ── Statement period ──────────────────────────────────────────────────────────

PERIOD_PATTERNS = [
    r'(?:Statement\s+[Pp]eriod|Period)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\s+(?:to|To)\s+(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})',
    r'(?:Statement\s+[Pp]eriod|Period)\s*[:\-]?\s*(\w+\s+\d{1,2},?\s*\d{4})\s+(?:to|To)\s+(\w+\s+\d{1,2},?\s*\d{4})',
    r'(?:From|From Date)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\s+(?:To|To Date)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})',
    r'(\d{2}/\d{2}/\d{4})\s+to\s+(\d{2}/\d{2}/\d{4})',
    r'(\d{2}-\d{2}-\d{4})\s+to\s+(\d{2}-\d{2}-\d{4})',
    r'(\w{3,9}\s+\d{4})\s+Statement',  # "July 2026 Statement"
]

DATE_FORMATS = [
    "%d/%m/%Y", "%d-%m-%Y", "%d/%m/%y", "%d-%m-%y",
    "%B %d, %Y", "%b %d, %Y", "%d %B %Y", "%d %b %Y",
    "%Y-%m-%d", "%d/%m/%Y", "%B %Y",
]


def parse_date_flexible(s: str) -> Optional[date]:
    s = s.strip()
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def extract_statement_period(text: str) -> tuple[Optional[date], Optional[date]]:
    for pattern in PERIOD_PATTERNS:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            groups = m.groups()
            if len(groups) >= 2:
                d1 = parse_date_flexible(groups[0])
                d2 = parse_date_flexible(groups[1])
                if d1 and d2:
                    return d1, d2
            elif len(groups) == 1:
                d1 = parse_date_flexible(groups[0])
                if d1:
                    return d1, None
    return None, None


# ── Generic date detection ────────────────────────────────────────────────────

DATE_CELL_PATTERNS = [
    re.compile(r'^\d{2}[/-]\d{2}[/-]\d{4}$'),               # DD/MM/YYYY or DD-MM-YYYY
    re.compile(r'^\d{4}[/-]\d{2}[/-]\d{2}$'),               # YYYY-MM-DD
    re.compile(r'^\d{2}\s+\w{3}\s+\d{4}$'),                  # 28 Jul 2026
    re.compile(r'^\w{3,9}\s+\d{1,2},?\s+\d{4}$'),            # July 28, 2026
    re.compile(r'^\d{2}[/-]\d{2}[/-]\d{2}$'),               # DD/MM/YY
]


def looks_like_date(cell: str) -> bool:
    if not cell:
        return False
    cell = cell.strip()
    return any(p.match(cell) for p in DATE_CELL_PATTERNS)


# ── Generic amount detection ──────────────────────────────────────────────────

AMOUNT_CELL_RE = re.compile(
    r'^[\-\+]?[₹$£€¥`]?\s*([\d,]+\.?\d{0,2})\s*(CR|DR|Cr|Dr|cr|dr)?$'
)


def parse_amount_cell(cell: str) -> tuple[Optional[Decimal], Optional[bool]]:
    """Returns (amount, is_debit). is_debit=True means money going out."""
    if not cell:
        return None, None
    cell = cell.strip()

    m = AMOUNT_CELL_RE.match(cell)
    if not m:
        return None, None

    raw_num = m.group(1).replace(',', '')
    label = (m.group(2) or '').upper()
    has_minus = cell.startswith('-')

    try:
        amount = Decimal(raw_num)
    except InvalidOperation:
        return None, None

    if label == 'CR':
        is_debit = False
    elif label == 'DR':
        is_debit = True
    elif has_minus:
        is_debit = True
    else:
        is_debit = None  # unknown — caller resolves from column context

    return amount, is_debit


def looks_like_amount(cell: str) -> bool:
    return parse_amount_cell(cell)[0] is not None


# ── Merchant normalization ────────────────────────────────────────────────────

MERCHANT_CLEANUPS = [
    # Remove location suffix: "MERCHANT NAME BANGALORE IN"
    (re.compile(r'\s+[A-Z]{2,25}\s+IN\s*$'), ''),
    (re.compile(r'\s+[A-Z]{2,25}\s+US\s*$'), ''),
    (re.compile(r'\s+[A-Z]{2,25}\s+GB\s*$'), ''),
    # Remove common prefixes
    (re.compile(r'^PHP\*'), ''),
    (re.compile(r'^PAY\*'), ''),
    (re.compile(r'^PNB\*'), ''),
    (re.compile(r'^BBPS/'), ''),
    (re.compile(r'^BBPS\*'), ''),
    (re.compile(r'^UPI[-\*]', re.IGNORECASE), ''),
    # Remove trailing serial codes
    (re.compile(r'\s+\d{5,}\s*$'), ''),
]

MERCHANT_ALIASES = {
    r'AMZN|AMAZONIN|AMAZON\.IN|AMAZON IN|ASSPL': 'Amazon',
    r'ZEPTO(NOW)?|Zepto Marketplace|PHP\*Zepto': 'Zepto',
    r'MEESHO|MEESHO TECHNOLOGIES': 'Meesho',
    r'SMART BAZAAR': 'Smart Bazaar',
    r'MEDPLUS': 'MedPlus',
    r'PNB\*IRCTC|IRCTC': 'IRCTC',
    r'PHONEPE|PhonePe': 'PhonePe',
    r'BHARTI AIRTEL|AIRTEL': 'Airtel',
    r'SWIGGY': 'Swiggy',
    r'ZOMATO': 'Zomato',
    r'OLA\b': 'Ola',
    r'UBER': 'Uber',
    r'NETFLIX': 'Netflix',
    r'SPOTIFY': 'Spotify',
    r'HOTSTAR|JIO HOTSTAR': 'Disney+ Hotstar',
    r'AMAZON PRIME': 'Amazon Prime',
    r'BLINKIT': 'Blinkit',
    r'BIGBASKET|BIG BASKET': 'BigBasket',
    r'FLIPKART': 'Flipkart',
    r'MYNTRA': 'Myntra',
    r'FASHNEAR': 'Fashnear',
    r'PURPLLE': 'Purplle',
    r'METROPOLIS': 'Metropolis Healthcare',
    r'NEFT PAYMENT|NEFT PMT': 'NEFT Payment',
    r'UPI PAYMENT|UPI PMT': 'UPI Payment',
    r'ATM WITHDRAWAL|ATM WITH': 'ATM Withdrawal',
    r'PETROL|BPCL|HPCL|IOCL|INDIAN OIL|HP PETRO': 'Fuel',
    r'LIC|LIFE INSURANCE CORP': 'LIC Premium',
}

CATEGORY_RULES = [
    (r'zepto|amazon|smart bazaar|flipkart|blinkit|swiggy instamart|bigbasket|meesho|purplle|myntra|fashnear|ajio', 'Shopping', False),
    (r'swiggy|zomato|restaurant|food|eats|cafe|kitchen|biryani|dominos|kfc|mcdonalds|pizza|dunzo', 'Food & Dining', False),
    (r'irctc|railway|train|flight|indigo|spicejet|vistara|ola\b|uber\b|rapido|metro|bus|toll', 'Travel & Transport', False),
    (r'petrol|fuel|hp petro|indian oil|bpcl|hpcl|iocl|shell|nayara|essar oil', 'Fuel', False),
    (r'airtel|jio|vodafone|vi\b|bsnl|tata sky|dish tv|netflix|amazon prime|spotify|hotstar|youtube premium', 'Bills & Utilities', False),
    (r'electricity|water\s+bill|gas\s+bill|bescom|tneb|tangedco|mahanagar|msedcl|bescom', 'Bills & Utilities', False),
    (r'medplus|pharmacy|hospital|clinic|healthcare|lab|diagnostic|metropolis|apollo|fortis|max hospital|medicine', 'Healthcare', False),
    (r'insurance|lic\b|term plan|health insurance|motor insurance|phonepe insurance|bbps.*insurance', 'Insurance', False),
    (r'emi|principal amortization|interest amount amortization', 'EMI / Loan', True),
    (r'interest charges|igst-ci|late fee|over limit|processing fee|annual fee|renewal fee', 'Charges & Fees', True),
    (r'neft payment received|payment received|upi.*received|bill payment.*received|credit.*received', 'Payment Received', True),
    (r'atm withdrawal|atm cash|cash withdrawal', 'ATM Cash', False),
    (r'institute|college|university|school|tuition|icai|icsi|coaching|education|fees', 'Education', False),
    (r'salon|spa|beauty|haircut|grooming|nykaa|lakme|wella', 'Personal Care', False),
    (r'rent|flat|house|apartment|maintenance|society|stayinn|oyo|hotel|resort', 'Housing & Accommodation', False),
    (r'mutual fund|investment|zerodha|groww|smallcase|fd\b|fixed deposit|stocks|trading', 'Investments', False),
    (r'recharge|mobile recharge|dth recharge|prepaid', 'Recharge', False),
]


def normalize_merchant(raw: str) -> str:
    if not raw:
        return raw
    
    cleaned = raw.strip()

    # Apply alias mapping first
    for pattern, replacement in MERCHANT_ALIASES.items():
        if re.search(pattern, cleaned, re.IGNORECASE):
            return replacement

    # Apply cleanups
    for regex, replacement in MERCHANT_CLEANUPS:
        cleaned = regex.sub(replacement, cleaned).strip()

    return cleaned.title() if cleaned else raw.strip().title()


def auto_categorize(merchant: str, description: str, is_debit: bool, transaction_type: str) -> tuple[str, bool]:
    """Returns (category, is_excluded_from_spending)."""
    if transaction_type in ("CREDIT_CARD_PAYMENT", "REFUND"):
        return "Payment / Refund", True

    text = f"{merchant} {description}".lower()

    for pattern, category, is_excluded in CATEGORY_RULES:
        if re.search(pattern, text, re.IGNORECASE):
            return category, is_excluded

    return "Uncategorized", False


# ── Payment channel detection ─────────────────────────────────────────────────

CHANNEL_PATTERNS = [
    (re.compile(r'\bUPI\b', re.IGNORECASE), "UPI"),
    (re.compile(r'\bNEFT\b', re.IGNORECASE), "NEFT"),
    (re.compile(r'\bRTGS\b', re.IGNORECASE), "RTGS"),
    (re.compile(r'\bIMPS\b', re.IGNORECASE), "IMPS"),
    (re.compile(r'\bATM\b.*\b(WITH|CASH|WD)\b', re.IGNORECASE), "ATM_WITHDRAWAL"),
    (re.compile(r'\b(ATM|ATW)\b', re.IGNORECASE), "ATM_WITHDRAWAL"),
    (re.compile(r'\b(POS|SWIPE|POINT OF SALE)\b', re.IGNORECASE), "DEBIT_CARD"),
    (re.compile(r'\b(NET ?BANKING|INTERNET BANKING|NETBANK)\b', re.IGNORECASE), "NET_BANKING"),
    (re.compile(r'\b(ECS|NACH|AUTO ?DEBIT|SI|STANDING INSTRUCTION)\b', re.IGNORECASE), "AUTO_DEBIT"),
    (re.compile(r'\b(CHQ|CHEQUE|CLEARANCE)\b', re.IGNORECASE), "CHEQUE"),
    (re.compile(r'\bCREDIT CARD\b', re.IGNORECASE), "CREDIT_CARD"),
]


def detect_payment_channel(text: str, instrument_type: str = "UNKNOWN") -> str:
    for pattern, channel in CHANNEL_PATTERNS:
        if pattern.search(text):
            return channel
    if instrument_type == "CREDIT_CARD":
        return "CREDIT_CARD"
    return "OTHER"


# ── Transaction type classification ──────────────────────────────────────────

def classify_transaction_type(description: str, is_debit: bool) -> str:
    desc_lower = description.lower()

    if not is_debit:
        if any(kw in desc_lower for kw in ["payment received", "bill payment", "neft received", "upi received", "cr received"]):
            return "CREDIT_CARD_PAYMENT"
        if any(kw in desc_lower for kw in ["refund", "reversal", "cashback", "chargeback"]):
            return "REFUND"
        return "CREDIT"

    if any(kw in desc_lower for kw in ["interest charges", "finance charge", "igst-ci", "igst_ci"]):
        return "FEE"
    if any(kw in desc_lower for kw in ["late fee", "over limit", "overdue", "penalty", "annual fee", "renewal fee"]):
        return "FEE"
    if any(kw in desc_lower for kw in ["emi", "principal amortization", "interest amortization"]):
        return "EMI"
    if any(kw in desc_lower for kw in ["atm withdrawal", "atm cash", "cash withdrawal"]):
        return "ATM_WITHDRAWAL"
    if any(kw in desc_lower for kw in ["transfer", "trf", "neft", "rtgs", "imps"]):
        return "DEBIT"

    return "CREDIT_CARD_PURCHASE"


# ── Table column classifier ───────────────────────────────────────────────────

class ColumnClassifier:
    """
    Given a list of column headers (or auto-sniffed from data),
    identify which column has: date, description, debit_amount, credit_amount,
    combined_amount, balance, reference.
    """

    DATE_HEADERS = {"date", "txn date", "transaction date", "value date", "posting date", "trans date", "dt", "transaction_date"}
    DESC_HEADERS = {"description", "particulars", "narration", "transaction details", "details", "remarks", "memo", "narrative", "merchant"}
    DEBIT_HEADERS = {"debit", "withdrawal", "dr", "debit amount", "amount (dr)", "amount(dr)", "withdrawals"}
    CREDIT_HEADERS = {"credit", "deposit", "cr", "credit amount", "amount (cr)", "amount(cr)", "deposits"}
    AMOUNT_HEADERS = {"amount", "amount (in₹)", "amount (in`)", "txn amount", "transaction amount", "amt"}
    BALANCE_HEADERS = {"balance", "running balance", "available balance", "closing balance", "bal"}
    REF_HEADERS = {"reference", "ref no", "ref.", "cheque no", "chq no", "transaction id", "utr", "serno", "sno", "serial no", "sr no"}
    POINTS_HEADERS = {"reward points", "points", "reward", "bonus points"}

    def classify(self, headers: list[str]) -> dict[str, int]:
        """Returns {column_type: col_index}."""
        result = {}
        for i, h in enumerate(headers):
            h_clean = (h or '').strip().lower()
            if h_clean in self.DATE_HEADERS:
                result.setdefault('date', i)
            elif h_clean in self.DESC_HEADERS:
                result.setdefault('description', i)
            elif h_clean in self.DEBIT_HEADERS:
                result.setdefault('debit', i)
            elif h_clean in self.CREDIT_HEADERS:
                result.setdefault('credit', i)
            elif h_clean in self.AMOUNT_HEADERS:
                result.setdefault('amount', i)
            elif h_clean in self.BALANCE_HEADERS:
                result.setdefault('balance', i)
            elif h_clean in self.REF_HEADERS:
                result.setdefault('reference', i)
            elif h_clean in self.POINTS_HEADERS:
                result.setdefault('reward_points', i)
        return result

    def sniff_from_data(self, rows: list[list[str]], max_rows: int = 20) -> dict[str, int]:
        """Auto-detect column roles from data values when headers are missing."""
        if not rows:
            return {}

        n_cols = max(len(r) for r in rows[:max_rows])
        date_col = amount_col = desc_col = balance_col = ref_col = -1

        col_date_hits = [0] * n_cols
        col_amount_hits = [0] * n_cols
        col_text_lens = [0] * n_cols

        for row in rows[:max_rows]:
            for j, cell in enumerate(row):
                if j >= n_cols:
                    continue
                cell_str = str(cell or '').strip()
                if looks_like_date(cell_str):
                    col_date_hits[j] += 1
                if looks_like_amount(cell_str):
                    col_amount_hits[j] += 1
                col_text_lens[j] += len(cell_str)

        if max(col_date_hits) > 0:
            date_col = col_date_hits.index(max(col_date_hits))
        if max(col_amount_hits) > 0:
            amount_col = col_amount_hits.index(max(col_amount_hits))

        # Description: longest text column that isn't date/amount
        for j in range(n_cols):
            if j != date_col and j != amount_col:
                if desc_col == -1 or col_text_lens[j] > col_text_lens[desc_col]:
                    desc_col = j

        result = {}
        if date_col >= 0:
            result['date'] = date_col
        if amount_col >= 0:
            result['amount'] = amount_col
        if desc_col >= 0:
            result['description'] = desc_col
        return result
