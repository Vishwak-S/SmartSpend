export type InstrumentType = 'SAVINGS_ACCOUNT' | 'CREDIT_CARD' | 'UNKNOWN'
export type TransactionType =
  | 'CREDIT' | 'DEBIT' | 'EXPENSE' | 'CREDIT_CARD_PURCHASE'
  | 'CREDIT_CARD_PAYMENT' | 'INTERNAL_TRANSFER' | 'REFUND'
  | 'ATM_WITHDRAWAL' | 'FEE' | 'OTHER' | 'UNKNOWN'
export type PaymentChannel =
  | 'UPI' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'NET_BANKING'
  | 'IMPS' | 'NEFT' | 'RTGS' | 'ATM_WITHDRAWAL' | 'AUTO_DEBIT' | 'OTHER' | 'UNKNOWN'
export type ReviewStatus = 'PENDING' | 'REVIEWED' | 'AUTO_ACCEPTED'
export type SourceType = 'SMS' | 'PDF' | 'CSV' | 'MANUAL'
export type ImportStatus = 'PROCESSING' | 'COMPLETED' | 'PARTIAL' | 'FAILED'

export interface User {
  id: number
  email: string
  full_name: string
  is_active: boolean
}

export interface FinancialInstrument {
  id: number
  provider_name: string
  instrument_type: InstrumentType
  display_name: string
  masked_identifier?: string
  last_four_digits?: string
  color_tag: string
  icon_tag?: string
  is_active: boolean
  created_at: string
}

export interface Category {
  id: number
  name: string
  icon: string
  color: string
  is_active: boolean
  is_default: boolean
  transaction_count: number
}

export interface Transaction {
  id: number
  financial_instrument_id?: number
  instrument_name?: string
  instrument_type?: InstrumentType
  last_four_digits?: string
  instrument_color?: string
  external_transaction_id?: string
  amount: number
  currency: string
  transaction_date: string
  transaction_time?: string
  transaction_type: TransactionType
  merchant?: string
  merchant_normalized?: string
  description?: string
  payment_channel: PaymentChannel
  payment_app_hint?: string
  category_id?: number
  category_name?: string
  category_icon?: string
  category_color?: string
  is_credit_card_payment: boolean
  is_internal_transfer: boolean
  is_expense: boolean
  is_included_in_spending: boolean
  source_type?: SourceType
  source_file_name?: string
  parser_confidence?: number
  classification_confidence?: number
  review_status: ReviewStatus
  created_at: string
  updated_at?: string
}

export interface PaginatedTransactions {
  items: Transaction[]
  total: number
  page: number
  per_page: number
  total_pages: number
}

export interface ImportRecord {
  id: number
  filename: string
  source?: string
  source_type: SourceType
  status: ImportStatus
  total_count: number
  new_count: number
  duplicate_count: number
  enriched_count: number
  failed_count: number
  review_count: number
  error_message?: string
  imported_at: string
  completed_at?: string
}

export interface AnalyticsOverview {
  year: number
  month: number
  current_spending: number
  prev_spending: number
  change_pct: number
  transaction_count: number
  review_count: number
  unclassified_count: number
  top_categories: CategorySpend[]
  account_contributions: AccountSpend[]
}

export interface CategorySpend {
  name: string
  color: string
  icon: string
  total: number
}

export interface AccountSpend {
  id: number
  display_name: string
  provider_name: string
  instrument_type: InstrumentType
  last_four_digits?: string
  color: string
  total: number
  count: number
}

export interface MonthlyTrend {
  year: number
  month: number
  total: number
  count: number
}

export interface ReviewQueueItem {
  id: number
  review_reason: string
  review_detail?: string
  transaction?: {
    id: number
    amount: number
    merchant?: string
    transaction_date: string
    transaction_type: TransactionType
  }
  created_at: string
}
