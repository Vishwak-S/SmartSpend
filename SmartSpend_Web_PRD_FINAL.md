# SmartSpend Web — Final Product Requirements Document (PRD)

**Version:** 2.0 (Final/Merged)
**Platform:** Web Application
**Stack:** React + TypeScript + Vite (frontend) · Python + FastAPI + SQLAlchemy + Pydantic + Pandas + PyMuPDF + scikit-learn (backend) · PostgreSQL (database) · Docker + Docker Compose (infrastructure)
**Architecture:** API-driven, privacy-conscious, multi-user-ready full-stack application

---

## 1. Product Overview

SmartSpend Web is a personal finance and spending-analytics application that consolidates transactions from multiple sources into **one normalized transaction model**, so the user gets a single, reliable picture of their spending regardless of where a transaction came from.

**Supported sources:**
- Manually pasted bank/credit-card SMS
- Google Pay transaction-history PDFs
- PhonePe / Paytm / other UPI PDFs
- Bank statement PDFs
- Credit-card statement PDFs
- CSV statements
- Manual transaction entry

All sources converge into the same transaction entity, the same duplicate-detection logic, and the same centralized spending engine — so Dashboard, Insights, per-account views, and CSV export can never disagree with each other.

---

## 2. Problem Statement

Bank/UPI transaction data is fragmented: some transactions arrive only via SMS, some UPI payments generate **no SMS at all** and appear only in app statements (Google Pay/PhonePe/Paytm), and some transactions later reappear in a bank or credit-card statement PDF/CSV. Importing each source independently causes missing transactions, duplicated entries, and incorrect totals. Credit-card bill payments also look identical to spending unless specifically identified, and internal transfers between the user's own accounts can be mistaken for expenses.

SmartSpend solves this with: normalization → duplicate detection → transaction classification → account/card management → categorization → a centralized spending engine.

---

## 3. Goals

1. Import transactions from multiple sources (SMS paste, PDF, CSV, manual).
2. Parse and normalize transaction data into one shared model.
3. Identify banks, accounts, and cards; require approval for anything new.
4. Classify every financial instrument as Savings Account or Credit Card — unclassified instruments never affect totals.
5. Detect duplicates across sources (SMS ↔ PDF ↔ CSV).
6. Distinguish credit-card purchases from credit-card bill payments.
7. Detect internal transfers between the user's own accounts.
8. Detect payment mode/channel (UPI, Card, ATM, NEFT/IMPS/RTGS, Auto-debit) per transaction.
9. Categorize spending via an editable category master with merchant normalization.
10. Calculate monthly, account-wise, and card-wise spending from one centralized engine, browsable **month by month**.
11. Give every account/card its own dedicated analytics view, not just a shared filter.
12. Provide graphical, drillable insights (overall, per-account, per-category, per-payment-mode).
13. Export CSV reports (detailed + summary).
14. Provide an ML-ready hybrid classification pipeline that improves from user corrections.
15. Protect financial data with proper multi-user authentication, authorization, and data hygiene.

---

## 4. Web Platform Constraints

A browser cannot directly read a user's phone SMS inbox the way a native Android app can. The web version therefore relies on:
- **SMS Paste** — user copies an SMS from their phone and pastes it in.
- **PDF Upload** — statement/transaction-history PDFs.
- **CSV Upload** — bank/card CSV exports.
- **Manual Entry** — direct transaction entry.

Direct SMS synchronization is out of scope for web and is reserved for a future mobile companion app or an authorized bank/aggregator (e.g., Account Aggregator/Plaid-style) integration.

---

## 5. Target Users

- Individual users tracking personal spending across multiple bank accounts and credit cards who prefer a browser-based dashboard over (or alongside) a mobile app.
- Supports **multi-user deployment** (each user's data fully isolated) even though the primary use case is personal/single-tenant.

---

## 6. Technology Stack

### Frontend
- React
- TypeScript
- Vite

### Backend
- Python
- FastAPI
- SQLAlchemy
- Pydantic
- Pandas
- PyMuPDF
- scikit-learn

### Database
- PostgreSQL

### Infrastructure
- Docker
- Docker Compose

### Testing
- Pytest
- Vitest
- React Testing Library
- Playwright

---

## 7. System Architecture

```text
React + TypeScript
        |
     REST API
        |
FastAPI + Python
        |
  +-----+------+------+
  |            |      |
SMS Parser  PDF Parser CSV Parser
  |            |      |
  +------------+------+
             |
      Normalization
             |
      Duplicate Matching
             |
      Classification (Rules + ML)
             |
        Review Queue
             |
        PostgreSQL
             |
      Spending Engine (single source of truth)
             |
      +------+------+------+
      |             |      |
 Dashboard    Account Views  Insights
      |             |      |
      +------+------+------+
             |
        CSV Export
```

---

## 8. Project Structure

```text
smartspend/
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── layouts/
│       ├── hooks/
│       ├── api/
│       ├── services/
│       ├── types/
│       ├── charts/
│       └── utils/
├── backend/
│   ├── app/
│   │   ├── api/routes/
│   │   ├── core/
│   │   ├── database/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── repositories/
│   │   ├── services/
│   │   ├── parsers/sms/
│   │   ├── parsers/statements/
│   │   ├── parsers/csv/
│   │   ├── classifiers/
│   │   ├── analytics/
│   │   ├── exporters/
│   │   └── main.py
│   └── tests/
├── ml/
│   ├── datasets/
│   ├── training/
│   ├── evaluation/
│   └── models/
├── docs/
├── docker-compose.yml
└── README.md
```

---

## 9. Functional Requirements

### FR-01 — Financial Instruments (Accounts & Cards)
```text
id, user_id, provider_name, instrument_type, display_name,
masked_identifier, last_four_digits, color_tag, icon_tag,
is_active, created_at, updated_at
```
Types: `SAVINGS_ACCOUNT`, `CREDIT_CARD`, `UNKNOWN`. Unknown/unclassified instruments remain visible in the transaction list but their transactions **never** affect any spending calculation until classified — classifying retroactively recalculates historical totals for that instrument.

### FR-02 — SMS Paste
Dedicated **"Paste SMS"** screen:
```text
Paste SMS → Normalize → Detect provider → Extract amount/date/account/card/
merchant/reference/payment-mode → Classify → Duplicate check → Review → Save
```
Modular backend components (no single giant regex, no bank logic embedded in routes/UI): `SmsNormalizer, BankDetector, AmountExtractor, DateExtractor, AccountExtractor, CardExtractor, MerchantExtractor, ReferenceExtractor, PaymentChannelDetector, TransactionTypeClassifier`.

### FR-03 — PDF / UPI Statement Import
**"Import Statement"** screen supporting Google Pay, PhonePe, Paytm, bank statements, credit-card statements, and generic text-based transaction PDFs.
```text
PDF Upload → File Validation → Source Detection → Text/Table Extraction
→ Provider Parser → Normalize → Duplicate Detection → Classification
→ Review → PostgreSQL
```
Use PyMuPDF first, pdfplumber where table extraction needs it. Implement text-based PDFs first; OCR/image PDFs are a later enhancement (OCR-derived fields get lower confidence and route to review). Extract where available: date/time, amount, debit/credit, merchant/payee, UPI ID/VPA, UPI transaction ID, UTR/reference, bank/provider, account/card, payment method, description, parser confidence.

### FR-04 — Critical Cross-Source Duplicate Detection
A transaction may already exist from SMS and later reappear in a PDF or CSV — it must never be double-counted.
**Matching priority:** (1) UPI transaction ID / UTR / bank reference / card reference, (2) provider + account/card + date + amount + merchant + transaction type, (3) normalized/fuzzy merchant matching for minor description differences.
```text
SMS:  ₹1,250 Amazon, 12 Aug
PDF:  ₹1,250 Amazon, 12 Aug, UPI Ref 123456
Result: ONE transaction, not two — the PDF enriches the existing record with the UPI ref.
```
If matching is **uncertain**, never silently discard or silently merge — show the user: **Skip / Import as New / Merge**.

### FR-05 — CSV Import
Upload flow: Preview → Automatic column mapping (Date, Amount, Debit, Credit, Description, Merchant, Reference) → Manual mapping when uncertain → Duplicate detection (same engine as FR-04) → Import confirmation with a summary.

### FR-06 — Manual Transaction Entry
Fields: account/card, date, amount, merchant, transaction type, category, description, payment channel — saved through the exact same `Transaction` model as every other source.

### FR-07 — Transaction Entity (Core Model)
```text
id, user_id, financial_instrument_id, external_transaction_id, amount, currency,
transaction_date, transaction_time, transaction_type, merchant, description,
payment_channel, payment_app_hint, category_id,
is_credit_card_payment, is_internal_transfer, is_expense, is_included_in_spending,
source, source_type, source_file_name, source_import_id, source_reference_id,
parser_confidence, classification_confidence, review_status, raw_source_data,
created_at, updated_at
```
Transaction types: `CREDIT, DEBIT, EXPENSE, CREDIT_CARD_PURCHASE, CREDIT_CARD_PAYMENT, INTERNAL_TRANSFER, REFUND, ATM_WITHDRAWAL, FEE, OTHER, UNKNOWN`.

### FR-08 — Centralized Spending Engine
**One** engine, used identically by Dashboard, Insights, Account/Card views, and CSV export — never duplicated per-screen.
```text
Unknown instrument        → exclude
Credit-card payment        → exclude
Internal transfer          → exclude
Credit-card purchase       → include
Genuine expense (debit)    → include
Refund                     → reduce net spend against the original purchase
Other/non-expense          → exclude
```
`DEBIT` is **never** automatically assumed to equal `SPENDING`.

### FR-09 — Credit Card Tracking
Track provider, last 4 digits, merchant, amount, date, category per card; credit-card purchases count toward overall spending exactly once. Automatically detect credit-card **payments** (bill payments) using keywords, issuer identity, card identifiers, and description patterns — the payment itself is excluded from spend since the underlying purchases were already counted. Low-confidence classifications route to the Review Queue with manual override actions: **Mark as Credit Card Payment / Mark as Spending / Mark as Transfer / Ignore.**

### FR-10 — Internal Transfer Detection
Detect transfers between the user's own accounts (e.g., Savings A → Savings B) and exclude from spend via `INTERNAL_TRANSFER`. Model designed so a future enhancement can auto-match the debit and credit sides of the same transfer.

### FR-11 — Payment Mode / Channel Detection
Every transaction is tagged with a `payment_channel`, detected from SMS/PDF/CSV text:
- `UPI` (with a best-effort `payment_app_hint` — e.g., Google Pay/PhonePe/Paytm — when the source names it; most bank SMS only expose a VPA like `merchant@okhdfcbank`, so this is best-effort, not guaranteed)
- `DEBIT_CARD`, `CREDIT_CARD` (POS/online spend)
- `NET_BANKING`, `IMPS`, `NEFT`, `RTGS`
- `ATM_WITHDRAWAL` (tracked as a distinct "Cash" bucket separate from category-based spend)
- `AUTO_DEBIT` / `ECS` / `STANDING_INSTRUCTION` (EMIs, SIPs, subscriptions)
- `OTHER` / `UNKNOWN` (never left blank — always correctable in the UI)
Feeds a dedicated **"Spend by Payment Mode"** chart in Insights (overall and per-instrument) and an extra CSV column. Also strengthens FR-04 duplicate detection, since the same transaction can otherwise appear via both a UPI app export and the bank SMS with slightly different text.

### FR-12 — Categories & Merchant Normalization
Default categories: Food, Groceries, Shopping, Dress, Electronics, Travel, Fuel, Transport, Entertainment, Bills, Utilities, Rent, Education, Healthcare, Subscriptions, Dining, Personal Care, Insurance, Investments, ATM/Cash, Transfers, Other. Users can add, rename, and deactivate categories — **never hard-delete** a category already used historically. Support user-defined keyword→category rules and auto-suggestion from prior categorizations of the same/similar merchant.
**Merchant normalization:** store both raw and normalized merchant names (`AMZN / AMAZON / AMAZON INDIA / AMAZON PAY → Amazon`) — used for cleaner analytics and stronger duplicate/fuzzy matching.

### FR-13 — Dashboard
Show: current month spending, previous-month comparison (% change), top categories, account/card contribution, transaction count, review-required count, unclassified-account count.

### FR-14 — Month Picker (Explicit, Reused Everywhere)
A dedicated, reusable month-selector component — a horizontally scrollable month chip row (`Jan Feb Mar Apr…`) or calendar-style month/year picker with prev/next navigation and a year selector reaching back to any past year with data. Selecting a month instantly reloads totals, charts, and the transaction list for that month. This **same component** is used consistently across Dashboard, Insights, Account/Card Details, and CSV Export — never a one-off control on a single screen. The currently selected period is always shown clearly (e.g., "February 2026").

### FR-15 — Transactions List
Columns: date, merchant, amount, account/card, category, payment channel, transaction type, source, included/excluded status, review status.
Filters: date (via Month Picker or custom range), bank, account/card, category, amount range, transaction type, payment channel, source, included/excluded, needs-review.
Search: merchant, description, reference, bank, account/card.

### FR-16 — Transaction Details (Editable)
Editable fields: amount, date, account/card, type, merchant, category, payment channel, description, credit-card-payment flag, internal-transfer flag, spending-inclusion flag.

### FR-17 — Accounts & Cards + Dedicated Per-Instrument Dashboard
The **Accounts & Cards** list shows provider, account/card, last 4 digits, type, this-month spending, and transaction count per instrument. Clicking any instrument opens a **dedicated Account/Card Details dashboard** — a first-class view, not a filtered copy of the shared Insights screen — showing, scoped to that single instrument only:
- Total spend for the selected month/period (via the shared Month Picker) + month-over-month trend chart.
- Category-wise breakdown (chart + list).
- Payment-mode-wise breakdown.
- Transaction count, average transaction, highest transaction.
- Full transaction list filtered to that instrument, with the same search/filter capability as FR-15.
- For credit cards specifically: current billing-cycle spend (and outstanding-balance tracking if the Section 15-C enhancement is built).
Nickname, color, and icon (FR-01) apply consistently across Dashboard, Account list, Account Details, Insights, and CSV export.

### FR-18 — Insights
Sections: Overall (monthly spending trend, category distribution, account/card contribution, payment-mode distribution), Account/Card (selector → same breakdown scoped to one instrument, reusing FR-17's data), Category (spend trend per category), with month-over-month comparison throughout. Every chart is drillable into the filtered transaction list; a persistent **"View Transactions"** action is always available, not just tap-to-drill. Built with Recharts or Apache ECharts.

### FR-19 — CSV Export
Filters: date range (or Month Picker selection), account/card (single/multi/all), category. Two modes: **Detailed** (row per transaction) and **Summary** (grouped totals). Columns:
```text
Date, Bank, Instrument, Instrument Type, Last 4 Digits, Transaction Type, Amount,
Merchant, Category, Payment Channel, Credit Card Payment, Internal Transfer,
Included In Spending, Source, Confidence, Reference
```
Large exports generate asynchronously/stream to avoid blocking the API.

### FR-20 — Review Queue
Review: unknown accounts/cards, low-confidence parsing, low-confidence classification, possible duplicates, possible credit-card payments, possible transfers, unrecognized transactions. Every user decision here is stored as labeled feedback (see Section 14) for future model improvement.

### FR-21 — Import History
Store: filename, source, file hash, import date, totals (new/duplicate/enriched/failed/needs-review), status (`PROCESSING, COMPLETED, PARTIAL, FAILED`). Use SHA-256 (or equivalent) file fingerprinting to recognize re-imports of the same file, while still running transaction-level duplicate checks every time regardless.

### FR-22 — Refund Handling
`REFUND` transactions net against the original purchase in analytics (e.g., ₹2,000 purchase + ₹2,000 refund = ₹0 net spend shown), rather than inflating total activity.

---

## 10. Additional Recommended Features (Post-MVP)

**A. Budget Tracking & Alerts** — monthly budgets per category with 80%/100% threshold notifications; optional running credit-card outstanding-balance tracker (spend − payments) with due-date reminders.

**B. Recurring Expense / Subscription Detection** — identify recurring merchant+amount patterns (subscriptions, rent, memberships) and surface them as a distinct list.

**C. Unusual Spending Detection** — flag transactions significantly above the user's historical average for a category, presented as informational only, never as an automatic fraud claim.

**D. Income Tracking (optional)** — track credited/income transactions separately (excluded from spend) for a full net cash-flow view.

**E. Data Backup / Export My Data** — user-initiated encrypted export of their full dataset, independent of the CSV spending report.

**F. Parser Test Lab (admin/dev tool)** — an internal screen to paste sample SMS or upload a sample PDF and inspect the extracted JSON/fields, to make onboarding new bank formats fast and low-risk.

**G. PWA Support (optional)** — installable web app with offline shell and a home-screen icon, useful for quick mobile-browser access without a native app.

---

## 11. Non-Functional Requirements

### 11.1 Security
- HTTPS in production.
- Secure password hashing (e.g., bcrypt/argon2).
- Secure sessions/JWT with reasonable expiry and refresh handling.
- Authorization enforced on every user-owned resource — every query scoped to the authenticated `user_id`, with no cross-user data leakage possible.
- File upload validation: size limits, MIME/type validation, server-generated filenames (never trust client filenames), path-traversal protection.
- Parameterized/ORM-only database access (no raw string-interpolated SQL).
- No raw SMS/PDF/CSV content logged.
- Account/card numbers masked everywhere; only last 4 digits stored.
- No bank passwords or credentials ever requested or stored.
- No external AI/cloud upload of raw financial text by default.
- User-controlled delete/retention settings for uploaded documents and full account data.

### 11.2 Authentication (Multi-User Ready)
Registration, login, logout, password reset, session management. All transaction/instrument/category queries are scoped to the authenticated `user_id`.

### 11.3 Performance
- PostgreSQL indexes on frequently filtered/sorted columns.
- Paginated transaction lists; never load full history into frontend memory.
- Database-level aggregation queries for all analytics (Dashboard/Insights/Account views) rather than in-app summation.
- Large PDF/CSV processing runs asynchronously (background task/queue) so uploads don't block the API.
- Large CSV export generation streams/runs asynchronously.

### 11.4 Error Handling
Consistent, user-friendly error responses for: invalid/unsupported SMS or file, missing amount/account, unknown bank, duplicate transaction, low-confidence classification, file too large/wrong type, database errors, export failures.

---

## 12. API (Recommended Endpoints)

```text
POST /api/auth/register
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me

GET    /api/transactions
GET    /api/transactions/{id}
POST   /api/transactions
PUT    /api/transactions/{id}
DELETE /api/transactions/{id}

POST /api/sms/parse
POST /api/sms/import

POST /api/statements/upload
GET  /api/statements/imports
GET  /api/statements/imports/{id}
POST /api/statements/imports/{id}/confirm

POST /api/csv/upload
POST /api/csv/imports/{id}/confirm

GET  /api/instruments
POST /api/instruments
PUT  /api/instruments/{id}

GET  /api/categories
POST /api/categories
PUT  /api/categories/{id}

GET /api/analytics/overview
GET /api/analytics/monthly
GET /api/analytics/accounts
GET /api/analytics/accounts/{id}
GET /api/analytics/cards
GET /api/analytics/categories
GET /api/analytics/payment-modes

POST /api/export/csv

GET /api/review-queue
POST /api/review-queue/{id}/resolve
```
Use Pydantic validation, pagination, filtering, and consistent error response shapes throughout.

---

## 13. UI Screens

Login · Dashboard · Transactions · Transaction Details · Accounts & Cards · Account/Card Details (FR-17) · Categories · Import Statement · Import History · Paste SMS · CSV Import · Review Queue · Insights · Export Report · Settings.

Responsive layouts required for desktop, tablet, and mobile.

---

## 14. ML Strategy

**Do not start with an LLM.** Implement deterministic rule-based extraction first, then layer ML only for genuinely ambiguous classification.

```text
Raw text → Normalization → Rule extraction → Feature extraction
        → ML classification → Confidence score → Business rules → Review → Database
```

**Classifier abstraction:** start experimenting with **TF-IDF + Logistic Regression** via scikit-learn.

**Classification tasks:**
- Expense classification: `EXPENSE, CREDIT_CARD_PAYMENT, INTERNAL_TRANSFER, REFUND, OTHER`
- Category classification: `Food, Groceries, Shopping, Travel, Fuel, Bills, Entertainment, Healthcare, Other, …`
- Payment-mode classification (mostly rules; ML helps only where phrasing is ambiguous/inconsistent across sources)

**Confidence policy** (configurable): `>= 0.90` auto-accept · `0.60–0.89` review queue · `< 0.60` manual classification.

Collect every user correction (FR-20 Review Queue decisions, category edits, credit-card-payment overrides) as labeled training data. Evaluate with precision, recall, F1, and a confusion matrix before deploying any model update. Never upload raw SMS/PDF/CSV text to any external service by default.

---

## 15. Visual Design

Build a polished finance dashboard, not a generic admin template.
- Tailwind CSS + shadcn/ui + Lucide icons.
- Consistent spacing, accessible typography, meaningful empty/loading/error states.
- Light and dark themes.
- Responsive tables and charts.
- **Branding: SmartSpend** — an original finance/analytics visual identity. Do not copy Google Pay, PhonePe, Paytm, Visa, Mastercard, or bank logos.
- Favicon/PWA icon support if PWA (Section 10-G) is enabled.

---

## 16. Testing

**Backend (Pytest):** parser tests, PDF tests, CSV tests, duplicate matching, spending calculation, API authorization.
**Frontend:** Vitest + React Testing Library.
**End-to-end (Playwright):**
```text
Upload statement → Parse → Detect duplicates → Import new transactions
→ Classify → Calculate spending → Display dashboard
```

---

## 17. Acceptance Criteria

MVP is complete when:
- SMS can be pasted and parsed through the shared pipeline.
- PDFs can be uploaded and processed for all supported formats (Google Pay, PhonePe, Paytm, bank, credit card, generic text-based).
- CSV statements can be imported with column mapping and duplicate detection.
- Existing transactions are never duplicated across SMS/PDF/CSV/manual sources; they can be safely enriched instead.
- Accounts/cards can be classified as Savings or Credit Card; unknown instruments never affect spending until classified.
- Credit-card purchases are included in spend exactly once; credit-card payments and internal transfers are excluded.
- Payment mode is captured on every transaction (falling back to Unknown, never blank) and breaks down correctly in Insights.
- Categories can be managed, with merchant normalization improving analytics.
- Monthly/account/card spending is correct and reconciles across Dashboard, Account Details, Insights, and CSV export (single spending engine).
- Every account/card has its own dedicated dashboard (FR-17), and the Month Picker (FR-14) works identically everywhere it appears.
- Insights and all charts are driven by real database data, not mocked/static values.
- CSV reports (detailed + summary) export correctly and match in-app totals.
- Import history and the Review Queue both function, and user decisions are stored as training feedback.
- Core security controls (auth, authorization scoping, file validation, no credential storage) are implemented and tested.

---

## 18. Development Phases

| Phase | Scope |
|---|---|
| 1 — Foundation | React+TS+Vite, FastAPI, PostgreSQL, Docker, routing, API structure, design system |
| 2 — Database | SQLAlchemy, Alembic, users, instruments, transactions, categories, imports, feedback |
| 3 — Authentication | Registration, login, sessions/JWT, authorization |
| 4 — SMS Paste | Parser, preview, classification, duplicate detection, import |
| 5 — PDF Import | Upload, text extraction, Google Pay/UPI parser, generic parser, duplicate matching, import summary |
| 6 — CSV Import | Column mapping, preview, duplicate detection |
| 7 — Transaction Engine | Expense classification, credit-card payments, transfers, refunds, review queue |
| 8 — Categories & Merchant Normalization | Category master, keyword rules, merchant normalization |
| 9 — Dashboard & Per-Account Analytics | Dashboard, dedicated Account/Card dashboards (FR-17), Month Picker (FR-14) |
| 10 — Insights & Charts | Overall/Account/Category/Payment-Mode views, drill-down |
| 11 — CSV Export | Detailed + summary export, async generation |
| 12 — ML | Dataset, labeling, training, evaluation, inference, feedback loop |
| 13 — Security & Production Hardening | Rate limiting, audit logging, backups, penetration-test pass |
| 14 — Polish (post-MVP) | Budgets, recurring-expense detection, anomaly detection, backups, parser test lab, PWA |

---

## 19. Final Architecture Principle

Build SmartSpend as a **transaction-intelligence platform**, not a basic expense tracker.

```text
Multiple Financial Sources (SMS / PDF / CSV / Manual)
        ↓
Reliable Normalization
        ↓
Duplicate Detection
        ↓
Transaction Classification (Rules + ML)
        ↓
Expense Determination (centralized spending engine)
        ↓
Categorization + Payment-Mode Tagging
        ↓
Financial Analytics (Dashboard / Per-Account Dashboards / Insights / Export)
```

Adding a new source must never require rewriting the spending engine, the database model, or the analytics layer — every new import path converges into the same normalized `Transaction` entity from day one.

---

*End of Document*
