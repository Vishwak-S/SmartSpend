"""
Modular SMS Parser for Indian bank/UPI SMS messages.
No single giant regex — each extractor is a separate component.
"""
import re
from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from dataclasses import dataclass, field


@dataclass
class ParsedSMS:
    amount: Optional[Decimal] = None
    transaction_date: Optional[date] = None
    merchant: Optional[str] = None
    merchant_normalized: Optional[str] = None
    account_hint: Optional[str] = None
    card_hint: Optional[str] = None
    last_four_digits: Optional[str] = None
    provider_name: Optional[str] = None
    reference_id: Optional[str] = None
    upi_id: Optional[str] = None
    transaction_type: Optional[str] = None
    payment_channel: Optional[str] = None
    payment_app_hint: Optional[str] = None
    balance: Optional[Decimal] = None
    confidence: float = 0.0
    raw_text: str = ""
    errors: list = field(default_factory=list)


class SmsNormalizer:
    """Normalize SMS text for consistent parsing."""

    @staticmethod
    def normalize(text: str) -> str:
        text = text.strip()
        text = re.sub(r'\s+', ' ', text)
        text = text.replace('\u20b9', 'INR ')
        text = text.replace('Rs.', 'INR ')
        text = text.replace('Rs ', 'INR ')
        text = text.replace('INR.', 'INR ')
        return text


class BankDetector:
    """Detect the bank/provider from SMS sender or content."""

    BANK_PATTERNS = {
        "HDFC Bank": [r'hdfc', r'hdfcbank'],
        "ICICI Bank": [r'icici', r'icicibk'],
        "SBI": [r'\bsbi\b', r'state bank'],
        "Axis Bank": [r'axis', r'axisbank'],
        "Kotak Bank": [r'kotak', r'kotakbank'],
        "Yes Bank": [r'yesbank', r'yes bank'],
        "IndusInd Bank": [r'indusind', r'induslnd'],
        "IDFC Bank": [r'idfc'],
        "Federal Bank": [r'federal bank', r'federalbank'],
        "Punjab National Bank": [r'\bpnb\b', r'punjab national'],
        "Bank of Baroda": [r'\bbob\b', r'bank of baroda'],
        "Canara Bank": [r'canara'],
        "Union Bank": [r'union bank'],
        "PayTM": [r'paytm'],
        "PhonePe": [r'phonepe'],
        "Google Pay": [r'googlepay', r'google pay', r'gpay'],
        "Amazon Pay": [r'amazonpay', r'amazon pay'],
    }

    def detect(self, text: str, sender: str = "") -> Optional[str]:
        combined = (text + " " + sender).lower()
        for bank, patterns in self.BANK_PATTERNS.items():
            for pattern in patterns:
                if re.search(pattern, combined, re.IGNORECASE):
                    return bank
        return None


class AmountExtractor:
    """Extract transaction amount from SMS."""

    PATTERNS = [
        r'(?:INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)',
        r'(?:debited|credited|paid|spent|sent|received)\s+(?:with\s+)?(?:INR|Rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)',
        r'(?:of|for)\s+(?:INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)',
        r'([\d,]+(?:\.\d{2})?)\s+(?:debited|credited)',
    ]

    def extract(self, text: str) -> Optional[Decimal]:
        for pattern in self.PATTERNS:
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                amount_str = match.group(1).replace(',', '')
                try:
                    return Decimal(amount_str)
                except Exception:
                    continue
        return None


class DateExtractor:
    """Extract transaction date from SMS."""

    PATTERNS = [
        (r'(\d{2}[-/]\d{2}[-/]\d{2,4})', ['%d-%m-%Y', '%d/%m/%Y', '%d-%m-%y', '%d/%m/%y']),
        (r'(\d{2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{2,4})', ['%d %b %Y', '%d %b %y']),
        (r'(\d{1,2}(?:st|nd|rd|th)?\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s*\d{2,4})', ['%d %b %Y']),
    ]

    def extract(self, text: str) -> Optional[date]:
        for pattern, formats in self.PATTERNS:
            match = re.search(pattern, text, re.IGNORECASE)
            if match:
                date_str = match.group(1)
                date_str = re.sub(r'(?:st|nd|rd|th)', '', date_str)
                for fmt in formats:
                    try:
                        return datetime.strptime(date_str.strip(), fmt).date()
                    except ValueError:
                        continue
        return date.today()  # fallback


class AccountExtractor:
    """Extract account number hints from SMS."""

    def extract(self, text: str) -> Optional[str]:
        patterns = [
            r'a/c[:\s]*[Xx*]*(\d{4})',
            r'acct?[:\s]*[Xx*]*(\d{4})',
            r'account[:\s]*[Xx*]*(\d{4})',
            r'[Xx*]{4,}(\d{4})',
        ]
        for p in patterns:
            m = re.search(p, text, re.IGNORECASE)
            if m:
                return m.group(1)
        return None


class CardExtractor:
    """Extract credit/debit card hints from SMS."""

    def extract(self, text: str) -> tuple[Optional[str], Optional[str]]:
        """Returns (last_four_digits, card_type)"""
        card_type = None
        if re.search(r'credit card|cc\b|credit\s*card', text, re.IGNORECASE):
            card_type = "CREDIT_CARD"
        elif re.search(r'debit card|dc\b', text, re.IGNORECASE):
            card_type = "DEBIT_CARD"

        patterns = [
            r'card\s+(?:no\.?\s+)?[Xx*]{4,}[-\s]?(\d{4})',
            r'card\s+ending\s+(?:in\s+)?(\d{4})',
            r'(?:cc|dc)\s*[Xx*]{4,}(\d{4})',
        ]
        for p in patterns:
            m = re.search(p, text, re.IGNORECASE)
            if m:
                return m.group(1), card_type
        return None, card_type


class MerchantExtractor:
    """Extract merchant name from SMS."""

    PATTERNS = [
        r'(?:at|to|@)\s+([A-Za-z0-9\s&\-_\.]{3,50}?)(?:\s+on|\s+via|\s+ref|\.|,|$)',
        r'(?:paid\s+to|payment\s+to)\s+([A-Za-z0-9\s&\-_\.]{3,50}?)(?:\s+on|\s+ref|\.|,|$)',
        r'(?:purchase|transaction)\s+at\s+([A-Za-z0-9\s&\-_\.]{3,50}?)(?:\s+on|\s+ref|\.|,|$)',
    ]

    def extract(self, text: str) -> Optional[str]:
        for p in self.PATTERNS:
            m = re.search(p, text, re.IGNORECASE)
            if m:
                merchant = m.group(1).strip()
                if len(merchant) >= 3:
                    return merchant
        return None


class ReferenceExtractor:
    """Extract UTR/UPI/reference IDs from SMS."""

    def extract(self, text: str) -> tuple[Optional[str], Optional[str]]:
        """Returns (reference_id, upi_id)"""
        ref_id = None
        upi_id = None

        ref_patterns = [
            r'(?:UTR|UPI\s*Ref|Ref\.?\s*No\.?|Txn\s*ID|Ref\s*ID)[:\s]*([A-Za-z0-9]{8,30})',
            r'(?:transaction\s+id|txn\s+id)[:\s]*([A-Za-z0-9]{8,30})',
        ]
        for p in ref_patterns:
            m = re.search(p, text, re.IGNORECASE)
            if m:
                ref_id = m.group(1)
                break

        upi_match = re.search(r'([a-zA-Z0-9.\-_]+@[a-zA-Z0-9.\-_]+)', text)
        if upi_match:
            upi_id = upi_match.group(1)

        return ref_id, upi_id


class PaymentChannelDetector:
    """Detect payment channel from SMS content."""

    def detect(self, text: str) -> tuple[str, Optional[str]]:
        """Returns (payment_channel, payment_app_hint)"""
        text_lower = text.lower()

        if any(kw in text_lower for kw in ['upi', 'vpa', '@okhdfcbank', '@okaxis', '@oksbi', '@ybl', '@ibl']):
            app_hint = None
            if 'gpay' in text_lower or 'google pay' in text_lower:
                app_hint = "Google Pay"
            elif 'phonepe' in text_lower:
                app_hint = "PhonePe"
            elif 'paytm' in text_lower:
                app_hint = "Paytm"
            elif 'amazon pay' in text_lower or 'amazonpay' in text_lower:
                app_hint = "Amazon Pay"
            return "UPI", app_hint

        if re.search(r'neft|rtgs', text_lower):
            return "NEFT" if 'neft' in text_lower else "RTGS", None
        if 'imps' in text_lower:
            return "IMPS", None
        if re.search(r'atm|cash\s+withdrawal', text_lower):
            return "ATM_WITHDRAWAL", None
        if re.search(r'emi|auto.?debit|ecs|standing\s+instruction', text_lower):
            return "AUTO_DEBIT", None
        if re.search(r'pos|point\s+of\s+sale|swipe', text_lower):
            if re.search(r'credit\s+card|cc\b', text_lower):
                return "CREDIT_CARD", None
            return "DEBIT_CARD", None
        if 'net banking' in text_lower or 'netbanking' in text_lower:
            return "NET_BANKING", None

        return "UNKNOWN", None


class TransactionTypeClassifier:
    """Classify transaction type from SMS content."""

    def classify(self, text: str, payment_channel: str) -> str:
        text_lower = text.lower()

        if re.search(r'credit(?:ed)?(?!\s+card)', text_lower):
            if re.search(r'\b(?:received|refund|cashback|reward)\b', text_lower):
                return "CREDIT"

        if re.search(r'credit\s+card\s+bill|bill\s+payment|cc\s+payment', text_lower):
            return "CREDIT_CARD_PAYMENT"

        if re.search(r'transferred?\s+(?:to|from)\s+your\s+(?:own|self)', text_lower):
            return "INTERNAL_TRANSFER"

        if re.search(r'refund|reversal', text_lower):
            return "REFUND"

        if payment_channel == "ATM_WITHDRAWAL" or re.search(r'atm\s+withdrawal|cash\s+withdrawal', text_lower):
            return "ATM_WITHDRAWAL"

        if re.search(r'(?:debited|paid|spent|purchase|debit)', text_lower):
            if payment_channel == "CREDIT_CARD":
                return "CREDIT_CARD_PURCHASE"
            return "EXPENSE"

        if re.search(r'credited|received', text_lower):
            return "CREDIT"

        return "UNKNOWN"


class SmsParser:
    """Main SMS parser that orchestrates all modular extractors."""

    def __init__(self):
        self.normalizer = SmsNormalizer()
        self.bank_detector = BankDetector()
        self.amount_extractor = AmountExtractor()
        self.date_extractor = DateExtractor()
        self.account_extractor = AccountExtractor()
        self.card_extractor = CardExtractor()
        self.merchant_extractor = MerchantExtractor()
        self.reference_extractor = ReferenceExtractor()
        self.payment_channel_detector = PaymentChannelDetector()
        self.transaction_type_classifier = TransactionTypeClassifier()

    def parse(self, raw_text: str, sender: str = "") -> ParsedSMS:
        result = ParsedSMS(raw_text=raw_text)
        normalized = self.normalizer.normalize(raw_text)

        # Extract components
        result.amount = self.amount_extractor.extract(normalized)
        result.transaction_date = self.date_extractor.extract(normalized)
        result.provider_name = self.bank_detector.detect(normalized, sender)
        result.account_hint = self.account_extractor.extract(normalized)
        last_four, card_type = self.card_extractor.extract(normalized)
        result.last_four_digits = last_four
        result.merchant = self.merchant_extractor.extract(normalized)
        result.reference_id, result.upi_id = self.reference_extractor.extract(normalized)
        result.payment_channel, result.payment_app_hint = self.payment_channel_detector.detect(normalized)
        result.transaction_type = self.transaction_type_classifier.classify(normalized, result.payment_channel or "")

        # Calculate confidence
        score = 0
        if result.amount: score += 30
        if result.transaction_date: score += 20
        if result.merchant: score += 15
        if result.provider_name: score += 10
        if result.reference_id or result.upi_id: score += 15
        if result.payment_channel and result.payment_channel != "UNKNOWN": score += 10
        result.confidence = score / 100.0

        return result


# Merchant normalization map
MERCHANT_NORMALIZATION = {
    r'amzn|amazon(?:\s+india)?(?:\s+pay)?': 'Amazon',
    r'flipkart': 'Flipkart',
    r'swiggy': 'Swiggy',
    r'zomato': 'Zomato',
    r'uber(?:\s+eats)?': 'Uber',
    r'ola(?:\s+cabs)?': 'Ola',
    r'netflix': 'Netflix',
    r'spotify': 'Spotify',
    r'youtube(?:\s+premium)?': 'YouTube Premium',
    r'google': 'Google',
    r'apple': 'Apple',
    r'airtel': 'Airtel',
    r'jio': 'Jio',
    r'vodafone|vi\b': 'Vi (Vodafone Idea)',
    r'bsnl': 'BSNL',
    r'paytm': 'Paytm',
    r'phonepe': 'PhonePe',
}


def normalize_merchant(merchant: str) -> str:
    if not merchant:
        return merchant
    for pattern, normalized in MERCHANT_NORMALIZATION.items():
        if re.search(pattern, merchant, re.IGNORECASE):
            return normalized
    return merchant.title()
