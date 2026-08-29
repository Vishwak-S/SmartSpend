"""
Universal Statement Parser — bank-agnostic, format-agnostic.
Supports: PDF (encrypted/plain), Excel (.xlsx/.xls), Word (.docx), CSV
Auto-detects: any bank, credit card vs savings account, card/account number
"""
import io
import re
import csv
from decimal import Decimal, InvalidOperation
from datetime import date
from typing import Optional

from .universal_utils import (
    detect_bank, detect_instrument_type,
    extract_account_info, extract_all_card_numbers,
    extract_cardholder_name, extract_statement_period,
    parse_date_flexible, parse_amount_cell, looks_like_date, looks_like_amount,
    normalize_merchant, auto_categorize, detect_payment_channel,
    classify_transaction_type, ColumnClassifier,
    DetectedInstrument, ParsedTransaction, ParseResult,
)

# ── Regexes ───────────────────────────────────────────────────────────────────

# A line containing ONLY a date
DATE_LINE_RE = re.compile(r'^\d{2}[/\-]\d{2}[/\-]\d{2,4}$')

# A line containing ONLY a serial/reference number (8-15 digits)
SERIAL_LINE_RE = re.compile(r'^\d{8,15}$')

# A line containing ONLY an amount (possibly with CR)
AMOUNT_LINE_RE = re.compile(r'^[`₹$]?([\d,]+\.\d{2})(\s*CR)?\s*$')

# Multi-card statements: card section header like "4477XXXXXXXX9003" alone
CARD_SECTION_RE = re.compile(r'^\s*(\d{4}[Xx\*]{4,8}\d{4})\s*$')

# Inline CC line: DATE  SERIAL  DESC  PTS  [INTL]  AMOUNT
CC_LINE_RE = re.compile(
    r'^(\d{2}[/\-]\d{2}[/\-]\d{2,4})\s+'
    r'(\d{8,15})\s+'
    r'(.+?)\s+'
    r'(\d{1,6})'
    r'(?:\s+([\d,]+\.\d{2}))?'
    r'\s+([\d,]+\.\d{2}(?:\s*CR)?)\s*$'
)

# Inline savings: DATE  DESC  AMT  [DR|CR]  [BALANCE]
SIMPLE_LINE_RE = re.compile(
    r'^(\d{2}[/\-]\d{2}[/\-]\d{2,4})\s+'
    r'(.{5,100}?)\s+'
    r'([\d,]+\.\d{2})\s*'
    r'(DR|CR)?\s*'
    r'([\d,]+\.\d{2})?\s*$'
)

# Header lines to skip when grouping
SKIP_LINE_SET = {
    'date', 'serno.', 'serial no', 'transaction details',
    'reward points', 'intl.# amount', 'amount (in`)', 'amount (in₹)',
    '# international spends', 'sr no', 'narration', 'particulars',
    'debit', 'credit', 'balance', 'cheque no', 'utr no', 'ref no',
}


# ── Instrument metadata extractor ─────────────────────────────────────────────

def extract_instrument_meta(text: str) -> DetectedInstrument:
    bank_name, bank_conf = detect_bank(text)
    instrument_type, inst_conf = detect_instrument_type(text)
    masked_number, account_last4 = extract_account_info(text)
    cardholder = extract_cardholder_name(text)
    period_from, period_to = extract_statement_period(text)

    credit_limit = None
    m = re.search(r'Credit\s+Limit[^\d\n]*?([\d,]+\.\d{2})', text, re.IGNORECASE)
    if m:
        try:
            credit_limit = Decimal(m.group(1).replace(',', ''))
        except Exception:
            pass

    return DetectedInstrument(
        bank_name=bank_name,
        instrument_type=instrument_type,
        account_last4=account_last4,
        masked_number=masked_number,
        cardholder_name=cardholder,
        statement_from=period_from,
        statement_to=period_to,
        credit_limit=credit_limit,
        confidence=min((bank_conf + inst_conf) / 2, 1.0),
    )


# ── Strategy A: Columnar (one field per line) ─────────────────────────────────

def _parse_page_columnar(
    page_text: str,
    instrument_type: str,
    default_card_last4: Optional[str],
) -> list[ParsedTransaction]:
    """
    Handles PDFs where each column value is on its own line:
      04/07/2026
      13728245431
      SMART BAZAAR CHENNAI IN
      91
      4,585.54
    Triggered by a date-only line, collects the next fields.
    """
    lines = [l.strip() for l in page_text.replace('\r', '').split('\n')]
    transactions = []
    current_card = default_card_last4
    i = 0

    while i < len(lines):
        line = lines[i]

        if not line or line.lower() in SKIP_LINE_SET:
            i += 1
            continue

        # Card section header
        card_m = CARD_SECTION_RE.match(line)
        if card_m:
            digits = re.findall(r'\d', card_m.group(1))
            if len(digits) >= 4:
                current_card = ''.join(digits[-4:])
            i += 1
            continue

        # Date-only line → start of a transaction group
        if DATE_LINE_RE.match(line):
            txn_date = parse_date_flexible(line)
            if not txn_date:
                i += 1
                continue

            # Gather next non-empty, non-skip lines until next date
            lookahead: list[str] = []
            j = i + 1
            while j < len(lines) and len(lookahead) < 7:
                nxt = lines[j].strip()
                j += 1
                if not nxt:
                    continue
                if nxt.lower() in SKIP_LINE_SET:
                    continue
                # If we hit a new date and already have enough context, stop
                if DATE_LINE_RE.match(nxt) and len(lookahead) >= 2:
                    j -= 1  # will be processed by outer loop
                    break
                if CARD_SECTION_RE.match(nxt) and len(lookahead) >= 2:
                    j -= 1
                    break
                lookahead.append(nxt)

            txn = _build_from_group(txn_date, lookahead, current_card, instrument_type)
            if txn:
                transactions.append(txn)
                i = j  # jump past consumed lines
            else:
                i += 1
            continue

        i += 1

    return transactions


def _build_from_group(
    txn_date: date,
    fields: list[str],
    card_last4: Optional[str],
    instrument_type: str,
) -> Optional[ParsedTransaction]:
    """Build a ParsedTransaction from a group of field lines."""
    if not fields:
        return None

    remaining = list(fields)
    serial_no: Optional[str] = None
    amount: Optional[Decimal] = None
    is_debit = True

    # First item: serial number? (8-15 pure digits, no decimal)
    if remaining and SERIAL_LINE_RE.match(remaining[0]):
        serial_no = remaining.pop(0)

    # Find transaction amount — last item that matches AMOUNT_LINE_RE
    for k in range(len(remaining) - 1, -1, -1):
        am_m = AMOUNT_LINE_RE.match(remaining[k])
        if am_m:
            try:
                amount = Decimal(am_m.group(1).replace(',', ''))
                is_debit = not bool(am_m.group(2))
                remaining.pop(k)
                break
            except InvalidOperation:
                pass

    if amount is None or amount == 0:
        return None

    # Description: collect non-numeric text lines
    desc_parts = []
    for item in remaining:
        if re.match(r'^\d{1,6}$', item):          # reward points / small num
            continue
        if re.match(r'^[\d,]+\.\d{2}$', item):    # intl amount or extra amount
            continue
        desc_parts.append(item)

    description = ' '.join(desc_parts).strip()
    if not description or len(description) < 2:
        return None

    merchant = normalize_merchant(description)
    channel = detect_payment_channel(description, instrument_type)
    tx_type = classify_transaction_type(description, is_debit)
    category, is_excluded = auto_categorize(merchant, description, is_debit, tx_type)

    return ParsedTransaction(
        txn_date=txn_date,
        description=description,
        merchant=merchant,
        merchant_normalized=merchant,
        amount=amount,
        is_debit=is_debit,
        transaction_type=tx_type,
        payment_channel=channel,
        reference_id=serial_no,
        balance_after=None,
        category=category,
        card_last4=card_last4,
        is_excluded=is_excluded,
    )


# ── Strategy B: Inline single-line ────────────────────────────────────────────

def _parse_page_inline(
    page_text: str,
    instrument_type: str,
    default_card_last4: Optional[str],
) -> list[ParsedTransaction]:
    """
    Handles statements where each transaction is a single line:
    DATE  SERIAL  DESCRIPTION  PTS  AMOUNT [CR]
    or
    DATE  DESCRIPTION  DEBIT  CREDIT  BALANCE
    """
    transactions = []
    current_card = default_card_last4

    for line in page_text.replace('\r', '').split('\n'):
        line_s = line.strip()
        if not line_s:
            continue

        card_m = CARD_SECTION_RE.match(line_s)
        if card_m:
            digits = re.findall(r'\d', card_m.group(1))
            if len(digits) >= 4:
                current_card = ''.join(digits[-4:])
            continue

        # Try CC inline
        m = CC_LINE_RE.match(line_s)
        if m:
            txn = _build_cc_inline(m, current_card, instrument_type)
            if txn:
                transactions.append(txn)
                continue

        # Try simple/savings inline
        m = SIMPLE_LINE_RE.match(line_s)
        if m:
            txn = _build_simple_inline(m, current_card, instrument_type)
            if txn:
                transactions.append(txn)

    return transactions


def _build_cc_inline(m: re.Match, card_last4: Optional[str], instrument_type: str) -> Optional[ParsedTransaction]:
    txn_date = parse_date_flexible(m.group(1))
    if not txn_date:
        return None
    description = m.group(3).strip()
    amount_str = m.group(6).strip()
    is_debit = 'CR' not in amount_str.upper()
    try:
        amount = Decimal(re.sub(r'[^\d.]', '', amount_str.replace(',', '')))
    except InvalidOperation:
        return None
    if not amount:
        return None
    merchant = normalize_merchant(description)
    channel = detect_payment_channel(description, instrument_type)
    tx_type = classify_transaction_type(description, is_debit)
    category, is_excluded = auto_categorize(merchant, description, is_debit, tx_type)
    return ParsedTransaction(
        txn_date=txn_date, description=description, merchant=merchant,
        merchant_normalized=merchant, amount=amount, is_debit=is_debit,
        transaction_type=tx_type, payment_channel=channel,
        reference_id=m.group(2), balance_after=None, category=category,
        card_last4=card_last4, is_excluded=is_excluded,
    )


def _build_simple_inline(m: re.Match, card_last4: Optional[str], instrument_type: str) -> Optional[ParsedTransaction]:
    txn_date = parse_date_flexible(m.group(1))
    if not txn_date:
        return None
    description = m.group(2).strip()
    if len(description) < 3:
        return None
    try:
        amount = Decimal(m.group(3).replace(',', ''))
    except InvalidOperation:
        return None
    if not amount:
        return None
    dr_cr = (m.group(4) or '').upper()
    if dr_cr == 'CR':
        is_debit = False
    elif dr_cr == 'DR':
        is_debit = True
    else:
        is_debit = True
    balance_str = m.group(5)
    balance_after = None
    if balance_str:
        try:
            balance_after = Decimal(balance_str.replace(',', ''))
        except Exception:
            pass
    merchant = normalize_merchant(description)
    channel = detect_payment_channel(description, instrument_type)
    tx_type = classify_transaction_type(description, is_debit)
    category, is_excluded = auto_categorize(merchant, description, is_debit, tx_type)
    return ParsedTransaction(
        txn_date=txn_date, description=description, merchant=merchant,
        merchant_normalized=merchant, amount=amount, is_debit=is_debit,
        transaction_type=tx_type, payment_channel=channel,
        reference_id=None, balance_after=balance_after, category=category,
        card_last4=card_last4, is_excluded=is_excluded,
    )


# ── Generic row parser (Excel/CSV/DOCX) ──────────────────────────────────────

def parse_row_generic(
    row: list[str],
    col_map: dict[str, int],
    instrument_type: str,
    card_last4: Optional[str],
) -> Optional[ParsedTransaction]:
    n = len(row)

    def get(col_type: str) -> str:
        idx = col_map.get(col_type, -1)
        return row[idx].strip() if 0 <= idx < n else ''

    date_str = get('date')
    txn_date = parse_date_flexible(date_str) if date_str else None
    if not txn_date:
        return None

    description = get('description') or ''
    if not description:
        description = next(
            (c.strip() for c in row
             if c and len(c.strip()) > 8
             and not looks_like_date(c.strip())
             and not looks_like_amount(c.strip())),
            ''
        )
    if not description:
        return None

    debit_str = get('debit')
    credit_str = get('credit')
    amount_str = get('amount')
    balance_str = get('balance')
    reference = get('reference')

    amount: Optional[Decimal] = None
    is_debit: Optional[bool] = None

    if debit_str:
        a, _ = parse_amount_cell(debit_str)
        if a and a > 0:
            amount, is_debit = a, True

    if amount is None and credit_str:
        a, _ = parse_amount_cell(credit_str)
        if a and a > 0:
            amount, is_debit = a, False

    if amount is None and amount_str:
        amount, is_debit = parse_amount_cell(amount_str)

    if amount is None:
        for cell in row:
            a, d = parse_amount_cell(cell)
            if a and a > 0:
                amount, is_debit = a, d
                break

    if not amount or amount == 0:
        return None

    if is_debit is None:
        is_debit = True

    balance_after = parse_amount_cell(balance_str)[0] if balance_str else None
    merchant = normalize_merchant(description)
    channel = detect_payment_channel(description, instrument_type)
    tx_type = classify_transaction_type(description, is_debit)
    category, is_excluded = auto_categorize(merchant, description, is_debit, tx_type)

    return ParsedTransaction(
        txn_date=txn_date, description=description, merchant=merchant,
        merchant_normalized=merchant, amount=amount, is_debit=is_debit,
        transaction_type=tx_type, payment_channel=channel,
        reference_id=reference or None, balance_after=balance_after,
        category=category, card_last4=card_last4, is_excluded=is_excluded,
    )


# ══════════════════════════════════════════════════════════════════════════════
# PDF PARSER
# ══════════════════════════════════════════════════════════════════════════════

class PDFStatementParser:
    """Universal PDF parser — ANY bank statement, encrypted or plain."""

    def parse(self, content: bytes, password: Optional[str] = None) -> ParseResult:
        import pymupdf

        parse_errors: list[str] = []
        text_pages: list[str] = []

        # ── Open PDF ──────────────────────────────────────────────────────
        try:
            doc = pymupdf.open(stream=content, filetype="pdf")
        except Exception as e:
            return self._error(f"Cannot open PDF: {e}", "PDF")

        if doc.is_encrypted:
            if not password:
                return self._password_required()
            if not doc.authenticate(password):
                return self._wrong_password()

        total_pages = doc.page_count
        for i in range(total_pages):
            try:
                text_pages.append(doc[i].get_text())
            except Exception as e:
                parse_errors.append(f"Page {i+1} error: {e}")
                text_pages.append("")
        doc.close()

        full_text = "\n".join(text_pages)
        instrument = extract_instrument_meta(full_text)

        # ── Strategy A: Columnar (one field per line) ────────────────────
        transactions: list[ParsedTransaction] = []
        current_card = instrument.account_last4

        for page_text in text_pages:
            txns = _parse_page_columnar(page_text, instrument.instrument_type, current_card)
            # Update current_card if we found card sections
            transactions.extend(txns)

        # ── Strategy B: Inline single-line ───────────────────────────────
        if not transactions:
            for page_text in text_pages:
                txns = _parse_page_inline(page_text, instrument.instrument_type, current_card)
                transactions.extend(txns)

        # ── Strategy C: Table extraction (pdfplumber) ────────────────────
        if not transactions:
            transactions, tbl_errors = self._extract_from_tables(
                content, password, instrument.instrument_type, instrument.account_last4
            )
            parse_errors.extend(tbl_errors)
            if transactions:
                parse_errors.append("Extracted from tables (text gave nothing).")

        return ParseResult(
            instrument=instrument,
            transactions=transactions,
            source_format="PDF",
            total_pages=total_pages,
            parse_errors=parse_errors,
            raw_text_sample=full_text[:500],
        )

    def _extract_from_tables(self, content: bytes, password, instrument_type, account_last4):
        import pdfplumber
        transactions = []
        errors = []
        current_card = account_last4

        try:
            open_kw = {"password": password} if password else {}
            with pdfplumber.open(io.BytesIO(content), **open_kw) as pdf:
                for page in pdf.pages:
                    page_text = page.extract_text() or ""
                    m = CARD_SECTION_RE.search(page_text)
                    if m:
                        digits = re.findall(r'\d', m.group(1))
                        if len(digits) >= 4:
                            current_card = ''.join(digits[-4:])
                    for table in (page.extract_tables() or []):
                        if not table or len(table) < 2:
                            continue
                        classifier = ColumnClassifier()
                        headers = [str(c or '').strip() for c in table[0]]
                        col_map = classifier.classify(headers)
                        data_start = 1
                        if len(col_map) < 2:
                            col_map = classifier.sniff_from_data(table)
                            data_start = 0
                        for row in table[data_start:]:
                            if not row:
                                continue
                            row_str = [str(c or '').strip() for c in row]
                            txn = parse_row_generic(row_str, col_map, instrument_type, current_card)
                            if txn:
                                transactions.append(txn)
        except Exception as e:
            errors.append(f"Table error: {e}")
        return transactions, errors

    def _password_required(self) -> ParseResult:
        return ParseResult(
            instrument=DetectedInstrument(
                bank_name="Unknown", instrument_type="UNKNOWN",
                account_last4=None, masked_number=None,
                cardholder_name=None, statement_from=None, statement_to=None,
                confidence=0.0,
            ),
            transactions=[], source_format="PDF", total_pages=0,
            parse_errors=["PDF_PASSWORD_REQUIRED"],
            raw_text_sample="",
        )

    def _wrong_password(self) -> ParseResult:
        return ParseResult(
            instrument=DetectedInstrument(
                bank_name="Unknown", instrument_type="UNKNOWN",
                account_last4=None, masked_number=None,
                cardholder_name=None, statement_from=None, statement_to=None,
                confidence=0.0,
            ),
            transactions=[], source_format="PDF", total_pages=0,
            parse_errors=["PDF_WRONG_PASSWORD"],
            raw_text_sample="",
        )

    def _error(self, msg: str, fmt: str) -> ParseResult:
        return ParseResult(
            instrument=DetectedInstrument(
                bank_name="Unknown", instrument_type="UNKNOWN",
                account_last4=None, masked_number=None,
                cardholder_name=None, statement_from=None, statement_to=None,
                confidence=0.0,
            ),
            transactions=[], source_format=fmt, total_pages=0,
            parse_errors=[msg], raw_text_sample="",
        )


# ══════════════════════════════════════════════════════════════════════════════
# EXCEL PARSER
# ══════════════════════════════════════════════════════════════════════════════

class ExcelStatementParser:
    def parse(self, content: bytes, ext: str = "xlsx") -> ParseResult:
        parse_errors: list[str] = []
        all_rows: list[list[str]] = []
        sheet_count = 0

        try:
            if ext in ("xlsx", "xlsm"):
                import openpyxl
                wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
                sheet_count = len(wb.sheetnames)
                for sn in wb.sheetnames:
                    ws = wb[sn]
                    for row in ws.iter_rows(values_only=True):
                        all_rows.append([str(c) if c is not None else '' for c in row])
            else:
                import xlrd
                wb = xlrd.open_workbook(file_contents=content)
                sheet_count = wb.nsheets
                for si in range(wb.nsheets):
                    ws = wb.sheet_by_index(si)
                    for ri in range(ws.nrows):
                        all_rows.append([str(ws.cell_value(ri, ci)) for ci in range(ws.ncols)])
        except Exception as e:
            return self._err("Excel error: " + str(e), ext.upper())

        if not all_rows:
            return self._err("Empty Excel file", ext.upper())

        full_text = "\n".join(" ".join(r) for r in all_rows[:50])
        instrument = extract_instrument_meta(full_text)

        classifier = ColumnClassifier()
        header_idx, col_map = self._find_headers(all_rows, classifier)
        if not col_map:
            col_map = classifier.sniff_from_data(all_rows)

        data_start = header_idx + 1 if header_idx >= 0 else 0
        transactions = []
        for row in all_rows[data_start:]:
            if not any(r.strip() for r in row):
                continue
            txn = parse_row_generic(row, col_map, instrument.instrument_type, instrument.account_last4)
            if txn:
                transactions.append(txn)

        return ParseResult(
            instrument=instrument, transactions=transactions,
            source_format=ext.upper(), total_pages=sheet_count,
            parse_errors=parse_errors, raw_text_sample=full_text[:500],
        )

    def _find_headers(self, rows: list[list[str]], classifier: ColumnClassifier) -> tuple[int, dict]:
        for i, row in enumerate(rows[:30]):
            col_map = classifier.classify(row)
            if len(col_map) >= 2 and ('date' in col_map or 'amount' in col_map):
                return i, col_map
        return -1, {}

    def _err(self, msg: str, fmt: str) -> ParseResult:
        return ParseResult(
            instrument=DetectedInstrument(
                bank_name="Unknown", instrument_type="UNKNOWN",
                account_last4=None, masked_number=None,
                cardholder_name=None, statement_from=None, statement_to=None,
                confidence=0.0,
            ),
            transactions=[], source_format=fmt, total_pages=0,
            parse_errors=[msg], raw_text_sample="",
        )


# ══════════════════════════════════════════════════════════════════════════════
# WORD PARSER
# ══════════════════════════════════════════════════════════════════════════════

class WordStatementParser:
    def parse(self, content: bytes) -> ParseResult:
        from docx import Document
        xl = ExcelStatementParser()
        try:
            doc = Document(io.BytesIO(content))
        except Exception as e:
            return xl._err("Word error: " + str(e), "DOCX")

        full_text = "\n".join(p.text for p in doc.paragraphs)
        all_rows: list[list[str]] = []
        for table in doc.tables:
            for row in table.rows:
                all_rows.append([c.text.strip() for c in row.cells])

        instrument = extract_instrument_meta(full_text)
        classifier = ColumnClassifier()
        header_idx, col_map = xl._find_headers(all_rows, classifier)
        if not col_map:
            col_map = classifier.sniff_from_data(all_rows)

        data_start = header_idx + 1 if header_idx >= 0 else 0
        transactions = []
        for row in all_rows[data_start:]:
            txn = parse_row_generic(row, col_map, instrument.instrument_type, instrument.account_last4)
            if txn:
                transactions.append(txn)

        return ParseResult(
            instrument=instrument, transactions=transactions,
            source_format="DOCX", total_pages=1, parse_errors=[],
            raw_text_sample=full_text[:500],
        )


# ══════════════════════════════════════════════════════════════════════════════
# CSV PARSER
# ══════════════════════════════════════════════════════════════════════════════

class CsvStatementParser:
    def parse(self, content: bytes) -> ParseResult:
        xl = ExcelStatementParser()
        text = None
        for enc in ['utf-8-sig', 'utf-8', 'latin-1', 'cp1252']:
            try:
                text = content.decode(enc)
                break
            except Exception:
                continue
        if not text:
            return xl._err("Cannot decode CSV", "CSV")

        delimiter = ','
        for d in [',', '\t', '|', ';']:
            if text.count(d) > text.count(delimiter):
                delimiter = d

        all_rows = list(csv.reader(io.StringIO(text), delimiter=delimiter))
        if not all_rows:
            return xl._err("Empty CSV", "CSV")

        full_text = "\n".join(" ".join(r) for r in all_rows[:30])
        instrument = extract_instrument_meta(full_text)
        classifier = ColumnClassifier()
        header_idx, col_map = xl._find_headers(all_rows, classifier)
        if not col_map:
            col_map = classifier.sniff_from_data(all_rows)

        data_start = header_idx + 1 if header_idx >= 0 else 0
        transactions = []
        for row in all_rows[data_start:]:
            txn = parse_row_generic(row, col_map, instrument.instrument_type, instrument.account_last4)
            if txn:
                transactions.append(txn)

        return ParseResult(
            instrument=instrument, transactions=transactions,
            source_format="CSV", total_pages=1, parse_errors=[],
            raw_text_sample=full_text[:500],
        )


# ══════════════════════════════════════════════════════════════════════════════
# MAIN DISPATCHER
# ══════════════════════════════════════════════════════════════════════════════

class UniversalStatementParser:
    """Single entry point — routes to correct parser by file extension."""

    def parse(
        self,
        content: bytes,
        filename: str,
        password: Optional[str] = None,
    ) -> ParseResult:
        ext = filename.rsplit('.', 1)[-1].lower() if '.' in filename else ''
        if ext == 'pdf':
            return PDFStatementParser().parse(content, password)
        elif ext in ('xlsx', 'xlsm'):
            return ExcelStatementParser().parse(content, 'xlsx')
        elif ext == 'xls':
            return ExcelStatementParser().parse(content, 'xls')
        elif ext in ('docx', 'doc'):
            return WordStatementParser().parse(content)
        elif ext == 'csv':
            return CsvStatementParser().parse(content)
        else:
            return PDFStatementParser().parse(content, password)
