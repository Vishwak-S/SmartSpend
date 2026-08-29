import { format, parseISO } from 'date-fns'

export const formatCurrency = (amount: number, currency = 'INR'): string => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}

export const formatDate = (dateStr: string): string => {
  try {
    return format(parseISO(dateStr), 'd MMM yyyy')
  } catch {
    return dateStr
  }
}

export const formatMonth = (year: number, month: number): string => {
  const date = new Date(year, month - 1, 1)
  return format(date, 'MMMM yyyy')
}

export const getMonthName = (month: number): string => {
  return new Date(2024, month - 1, 1).toLocaleString('default', { month: 'short' })
}

export const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
]

export const clsx = (...classes: (string | boolean | undefined | null)[]): string =>
  classes.filter(Boolean).join(' ')

export const txTypeColors: Record<string, string> = {
  CREDIT: '#10b981',
  DEBIT: '#f43f5e',
  EXPENSE: '#f43f5e',
  CREDIT_CARD_PURCHASE: '#f59e0b',
  CREDIT_CARD_PAYMENT: '#6366f1',
  INTERNAL_TRANSFER: '#06b6d4',
  REFUND: '#10b981',
  ATM_WITHDRAWAL: '#8b5cf6',
  FEE: '#94a3b8',
  OTHER: '#64748b',
  UNKNOWN: '#475569',
}

export const txTypeLabels: Record<string, string> = {
  CREDIT: 'Credit',
  DEBIT: 'Debit',
  EXPENSE: 'Expense',
  CREDIT_CARD_PURCHASE: 'CC Purchase',
  CREDIT_CARD_PAYMENT: 'CC Payment',
  INTERNAL_TRANSFER: 'Transfer',
  REFUND: 'Refund',
  ATM_WITHDRAWAL: 'ATM',
  FEE: 'Fee',
  OTHER: 'Other',
  UNKNOWN: 'Unknown',
}

export const channelLabels: Record<string, string> = {
  UPI: 'UPI',
  DEBIT_CARD: 'Debit Card',
  CREDIT_CARD: 'Credit Card',
  NET_BANKING: 'Net Banking',
  IMPS: 'IMPS',
  NEFT: 'NEFT',
  RTGS: 'RTGS',
  ATM_WITHDRAWAL: 'ATM',
  AUTO_DEBIT: 'Auto Debit',
  OTHER: 'Other',
  UNKNOWN: 'Unknown',
}

export const CHART_COLORS = [
  '#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b',
  '#f43f5e', '#ec4899', '#84cc16', '#0ea5e9', '#a855f7',
]
