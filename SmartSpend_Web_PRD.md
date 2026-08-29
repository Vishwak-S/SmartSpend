# SmartSpend Web — Product Requirements Document (PRD)

**Version:** 1.0  
**Platform:** Web Application  
**Stack:** React + TypeScript + Vite + FastAPI + Python + PostgreSQL  
**Architecture:** API-driven, privacy-conscious full-stack application

## 1. Product Overview

SmartSpend Web is a personal finance and spending analytics application that consolidates transactions from multiple sources into one normalized transaction system.

Supported sources:
- Manually pasted bank/credit-card SMS
- Google Pay transaction-history PDFs
- PhonePe/Paytm and other UPI PDFs
- Bank statement PDFs
- Credit-card statement PDFs
- CSV statements
- Manual transactions

All sources must use the same normalized transaction model.

## 2. Problem

Some transactions arrive through SMS while UPI payments may not generate SMS. The same transaction can also appear in SMS, Google Pay history and bank/card statements. Directly importing everything causes missing transactions, duplicates and incorrect spending totals.

SmartSpend solves this using normalization, duplicate detection, transaction classification, account/card management and a centralized spending engine.

## 3. Goals

1. Import transactions from multiple sources.
2. Parse and normalize transaction data.
3. Identify banks, accounts and cards.
4. Classify instruments as Savings Account or Credit Card.
5. Detect duplicates across sources.
6. Detect credit-card purchases versus credit-card payments.
7. Detect internal transfers.
8. Categorize spending.
9. Calculate monthly, account-wise and card-wise spending.
10. Provide graphical insights and transaction drill-down.
11. Export CSV reports.
12. Provide an ML-ready classification pipeline.
13. Protect financial data.

## 4. Web Limitation

A normal browser cannot directly read a user's phone SMS inbox. Therefore the web version uses:
- SMS paste
- PDF upload
- CSV upload
- Manual transaction entry

Direct SMS synchronization can be a future mobile companion or authorized banking integration.

## 5. Technology Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui
- Recharts or Apache ECharts
- TanStack Query
- React Hook Form
- Zod where useful

### Backend
- Python
- FastAPI
- Pydantic
- SQLAlchemy
- Alembic
- Pandas
- PyMuPDF
- pdfplumber where useful
- scikit-learn
- python-multipart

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

## 6. Architecture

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
      Classification
             |
        Review Queue
             |
        PostgreSQL
             |
      Spending Engine
             |
      +------+------+
      |             |
 Dashboard       Insights
```

## 7. Project Structure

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

## 8. Financial Instruments

Fields:

```text
id
user_id
provider_name
instrument_type
display_name
masked_identifier
last_four_digits
is_active
created_at
updated_at
```

Types:
- SAVINGS_ACCOUNT
- CREDIT_CARD
- UNKNOWN

Unknown instruments remain visible but their transactions do not affect spending until classified.

## 9. SMS Paste

Provide a Paste SMS screen:

```text
Paste SMS
→ Normalize
→ Detect provider
→ Extract amount/date/account/card/merchant/reference
→ Classify
→ Duplicate check
→ Review
→ Save
```

Use modular components:
- SmsNormalizer
- BankDetector
- AmountExtractor
- DateExtractor
- AccountExtractor
- CardExtractor
- MerchantExtractor
- ReferenceExtractor
- PaymentChannelDetector
- TransactionTypeClassifier

Do not use one giant regex.

## 10. PDF / UPI Import

Provide an Import Statement screen supporting:
- Google Pay
- PhonePe
- Paytm
- Bank statements
- Credit-card statements
- Generic text-based transaction PDFs

Pipeline:

```text
PDF Upload
→ File Validation
→ Source Detection
→ Text/Table Extraction
→ Provider Parser
→ Normalize
→ Duplicate Detection
→ Classification
→ Review
→ PostgreSQL
```

Use PyMuPDF first and pdfplumber where useful. Implement text PDFs first; OCR/image PDFs are a future enhancement.

Extract where available:
- Date/time
- Amount
- Debit/credit
- Merchant/payee
- UPI ID/VPA
- UPI transaction ID
- UTR/reference
- Bank/provider
- Account/card
- Payment method
- Description
- Parser confidence

## 11. Critical Duplicate Detection

A transaction may already exist from SMS and later appear in a PDF.

Matching priority:
1. UPI transaction ID / UTR / bank reference / card reference.
2. Provider + account/card + date + amount + merchant + transaction type.
3. Normalized/fuzzy merchant matching.

Example:

```text
SMS:  ₹1,250 Amazon, 12 Aug
PDF:  ₹1,250 Amazon, 12 Aug, UPI Ref 123456
Result: ONE transaction, not two
```

If the PDF has additional information, safely enrich the existing record.

If matching is uncertain, show:
- Skip
- Import as New
- Merge

Never silently discard uncertain matches.

## 12. CSV Import

Allow CSV upload with:
- Preview
- Automatic column mapping
- Manual mapping when uncertain
- Duplicate detection
- Import confirmation

Support common columns such as Date, Amount, Debit, Credit, Description, Merchant and Reference.

## 13. Manual Transaction

Allow:
- Account/card
- Date
- Amount
- Merchant
- Transaction type
- Category
- Description
- Payment channel

Use the same transaction model.

## 14. Transaction Entity

```text
id
user_id
financial_instrument_id
external_transaction_id
amount
currency
transaction_date
transaction_time
transaction_type
merchant
description
payment_channel
category_id
is_credit_card_payment
is_internal_transfer
is_expense
is_included_in_spending
source
source_type
source_file_name
source_import_id
source_reference_id
parser_confidence
classification_confidence
review_status
raw_source_data
created_at
updated_at
```

Transaction types:
- CREDIT
- DEBIT
- EXPENSE
- CREDIT_CARD_PURCHASE
- CREDIT_CARD_PAYMENT
- INTERNAL_TRANSFER
- REFUND
- ATM_WITHDRAWAL
- FEE
- OTHER
- UNKNOWN

## 15. Spending Engine

Create one centralized spending engine used by Dashboard, Insights, Accounts, Cards and CSV export.

Rules:

```text
Unknown instrument → exclude
Credit-card payment → exclude
Internal transfer → exclude
Credit-card purchase → include
Genuine expense → include
Other/non-expense → exclude
```

Never assume `DEBIT = SPENDING`.

Examples:
- Credit-card purchase → spending
- Credit-card bill payment → not spending
- Own-account transfer → not spending
- Unclassified account → not spending until classified
- Refund → reduce net spending where applicable

## 16. Credit Cards

Track:
- Provider
- Last four digits
- Merchant
- Amount
- Date
- Category

Credit-card purchases count toward overall spending.

Automatically detect credit-card payments using keywords, issuer, card identifiers and transaction descriptions.

Low-confidence classifications go to Review Queue.

## 17. Internal Transfers

Detect transfers between the user's own accounts and exclude them from spending. Design the model so debit/credit sides can be matched in future.

## 18. Categories

Default categories:
- Food
- Groceries
- Shopping
- Dress
- Electronics
- Travel
- Fuel
- Transport
- Entertainment
- Bills
- Utilities
- Rent
- Education
- Healthcare
- Subscriptions
- Dining
- Personal Care
- Insurance
- Investments
- ATM/Cash
- Other

Users can add, rename and deactivate categories. Do not hard-delete categories used by historical transactions.

## 19. Merchant Normalization

Store raw and normalized merchant names.

Example:

```text
AMZN
AMAZON
AMAZON INDIA
AMAZON PAY
→ normalized merchant where appropriate
```

Use normalization for analytics and duplicate matching.

## 20. Dashboard

Show:
- Current month spending
- Previous month comparison
- Top categories
- Account/card contribution
- Transaction count
- Review-required count
- Unclassified account count

## 21. Transactions

Show:
- Date
- Merchant
- Amount
- Account/card
- Category
- Transaction type
- Source
- Included/excluded status
- Review status

Filters:
- Date
- Bank
- Account/card
- Category
- Amount
- Transaction type
- Source
- Included/excluded
- Needs review

Search by merchant, description, reference, bank and account/card.

## 22. Transaction Details

Allow editing:
- Amount
- Date
- Account/card
- Type
- Merchant
- Category
- Description
- Credit-card payment flag
- Internal transfer flag
- Spending inclusion

## 23. Accounts & Cards

Show provider, account/card, last four digits, type, monthly spending and transaction count.

Clicking an instrument opens its analytics and transactions.

## 24. Insights

Provide:
- Monthly spending trend
- Category distribution
- Account/card contribution
- Average transaction
- Transaction count
- Month-over-month comparison
- Account-wise trends
- Credit-card-wise trends

Charts should allow a View Transactions drill-down.

Use Recharts or Apache ECharts.

## 25. CSV Export

Filters:
- Date range
- Account/card
- Category
- All accounts

Fields:

```text
Date
Bank
Instrument
Instrument Type
Last 4 Digits
Transaction Type
Amount
Merchant
Category
Payment Channel
Credit Card Payment
Internal Transfer
Included In Spending
Source
Confidence
Reference
```

## 26. Review Queue

Review:
- Unknown accounts/cards
- Low-confidence parsing
- Low-confidence classification
- Possible duplicates
- Possible credit-card payments
- Possible transfers
- Unrecognized transactions

Store user decisions as feedback.

## 27. Import History

Store:
- Filename
- Source
- File hash
- Import date
- Total
- New
- Duplicates
- Enriched
- Failed
- Needs review
- Status

Statuses:
- PROCESSING
- COMPLETED
- PARTIAL
- FAILED

Use SHA-256 or equivalent file fingerprinting for re-import detection, while still performing transaction-level duplicate checks.

## 28. ML Strategy

Do not start with an LLM.

First implement deterministic extraction and rules.

Create a classifier abstraction and initially experiment with:
- TF-IDF
- Logistic Regression
- scikit-learn

Potential classes:
- EXPENSE
- CREDIT_CARD_PAYMENT
- INTERNAL_TRANSFER
- REFUND
- OTHER

Category classifier:
- Food
- Groceries
- Shopping
- Travel
- Fuel
- Bills
- Entertainment
- Healthcare
- Other

Pipeline:

```text
Raw text
→ Normalization
→ Rule extraction
→ Feature extraction
→ ML classification
→ Confidence
→ Business rules
→ Review
→ Database
```

Collect user corrections as labeled training data.

Evaluate using precision, recall, F1 and confusion matrix before deployment.

Initial confidence policy:
- >= 0.90: auto accept
- 0.60–0.89: review
- < 0.60: manual classification

Keep thresholds configurable.

## 29. Security

Financial data is sensitive.

Requirements:
- HTTPS in production
- Secure password hashing
- Secure sessions/JWT
- Authorization on every user-owned resource
- File upload validation
- File size limits
- MIME/type validation
- Server-side filenames
- Path traversal protection
- Parameterized/ORM database access
- No raw SMS logging
- Mask account/card numbers
- No bank passwords
- No external AI upload by default
- Delete/retention controls for uploaded documents

## 30. Authentication

For multi-user deployment support:
- Registration
- Login
- Logout
- Password reset
- Session management

All transaction queries must be scoped to authenticated `user_id`.

## 31. API

Recommended endpoints:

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

GET  /api/instruments
POST /api/instruments
PUT  /api/instruments/{id}

GET  /api/categories
POST /api/categories
PUT  /api/categories/{id}

GET /api/analytics/overview
GET /api/analytics/monthly
GET /api/analytics/accounts
GET /api/analytics/cards
GET /api/analytics/categories

POST /api/export/csv
```

Use Pydantic validation, pagination, filtering and consistent error responses.

## 32. Performance

- Use PostgreSQL indexes.
- Paginate transaction lists.
- Use database aggregation queries.
- Avoid loading all transactions into frontend memory.
- Process large PDFs asynchronously when needed.
- Generate large CSV files asynchronously/stream them.
- Never block the API/UI with large processing tasks.

## 33. UI Screens

Required:
- Login
- Dashboard
- Transactions
- Transaction Details
- Accounts & Cards
- Account/Card Details
- Categories
- Import Statement
- Import History
- Paste SMS
- Review Queue
- Insights
- Export Report
- Settings

Responsive desktop, tablet and mobile layouts are required.

## 34. Visual Design

Build a polished finance dashboard, not a generic template.

Use:
- Tailwind CSS
- shadcn/ui
- Lucide icons
- Consistent spacing
- Accessible typography
- Meaningful empty/loading/error states
- Light and dark themes
- Responsive tables and charts

Application branding:
**SmartSpend**

Use an original finance/analytics visual identity. Do not copy Google Pay, PhonePe, Paytm, Visa, Mastercard or bank logos.

Provide favicon/PWA icon support if PWA is enabled.

## 35. Testing

Backend:
- Pytest
- Parser tests
- PDF tests
- CSV tests
- Duplicate matching
- Spending calculation
- API authorization

Frontend:
- Vitest
- React Testing Library

End-to-end:
- Playwright

Critical end-to-end flow:

```text
Upload statement
→ Parse
→ Detect duplicates
→ Import new transactions
→ Classify
→ Calculate spending
→ Display dashboard
```

## 36. Acceptance Criteria

MVP is complete when:
- SMS can be pasted and parsed.
- PDFs can be uploaded and processed for supported formats.
- CSV statements can be imported.
- Existing transactions are not duplicated.
- Existing transactions can be enriched.
- Accounts/cards can be classified.
- Unknown instruments do not affect spending.
- Credit-card purchases are included.
- Credit-card payments are excluded.
- Internal transfers are excluded.
- Categories can be managed.
- Monthly/account/card spending works.
- Insights and charts use real database data.
- CSV reports can be exported.
- Import history works.
- Review queue works.
- User corrections are stored.
- Core security controls and tests are implemented.

## 37. Development Phases

### Phase 1 — Foundation
React + TypeScript + Vite, FastAPI, PostgreSQL, Docker, routing, API structure and design system.

### Phase 2 — Database
SQLAlchemy, Alembic, users, instruments, transactions, categories, imports and feedback.

### Phase 3 — Authentication
Registration, login, sessions/JWT and authorization.

### Phase 4 — SMS Paste
Parser, preview, classification, duplicate detection and import.

### Phase 5 — PDF Import
File upload, text extraction, Google Pay/UPI parser, generic parser, duplicate matching and import summary.

### Phase 6 — CSV Import
Column mapping, preview and duplicate detection.

### Phase 7 — Transaction Engine
Expense classification, credit-card payments, transfers, refunds and review queue.

### Phase 8 — Categories and Merchant Normalization

### Phase 9 — Dashboard and Analytics

### Phase 10 — Insights and Charts

### Phase 11 — CSV Export

### Phase 12 — ML
Dataset, labeling, training, evaluation, inference and feedback.

### Phase 13 — Security and Production Hardening

## 38. Final Architecture Principle

Build SmartSpend as a transaction-intelligence platform rather than a basic expense tracker.

The central pipeline is:

```text
Multiple Financial Sources
        ↓
Reliable Normalization
        ↓
Duplicate Detection
        ↓
Transaction Classification
        ↓
Expense Determination
        ↓
Categorization
        ↓
Financial Analytics
```

Adding a new source must not require rewriting the spending engine, database model or analytics system.
