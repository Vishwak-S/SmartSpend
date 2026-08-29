import api from './client'
import type {
  User, FinancialInstrument, Category, Transaction,
  PaginatedTransactions, ImportRecord, AnalyticsOverview,
  MonthlyTrend, ReviewQueueItem
} from '../types'

// ── Auth ────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (data: { email: string; full_name: string; password: string }) =>
    api.post('/auth/register', data).then(r => r.data),
  login: (data: { email: string; password: string }) =>
    api.post('/auth/login', data).then(r => r.data),
  me: () => api.get<User>('/auth/me').then(r => r.data),
}

// ── Transactions ─────────────────────────────────────────────────────────────
export const transactionsApi = {
  list: (params: Record<string, any>) =>
    api.get<PaginatedTransactions>('/transactions', { params }).then(r => r.data),
  get: (id: number) =>
    api.get<Transaction>(`/transactions/${id}`).then(r => r.data),
  create: (data: any) => api.post('/transactions', data).then(r => r.data),
  update: (id: number, data: any) =>
    api.put(`/transactions/${id}`, data).then(r => r.data),
  delete: (id: number) => api.delete(`/transactions/${id}`).then(r => r.data),
}

// ── Instruments ──────────────────────────────────────────────────────────────
export const instrumentsApi = {
  list: () => api.get<FinancialInstrument[]>('/instruments').then(r => r.data),
  create: (data: any) => api.post('/instruments', data).then(r => r.data),
  update: (id: number, data: any) =>
    api.put(`/instruments/${id}`, data).then(r => r.data),
}

// ── Categories ──────────────────────────────────────────────────────────────
export const categoriesApi = {
  list: () => api.get<Category[]>('/categories').then(r => r.data),
  create: (data: any) => api.post('/categories', data).then(r => r.data),
  update: (id: number, data: any) =>
    api.put(`/categories/${id}`, data).then(r => r.data),
}

// ── Analytics ────────────────────────────────────────────────────────────────
export const analyticsApi = {
  overview: (params?: { year?: number; month?: number }) =>
    api.get<AnalyticsOverview>('/analytics/overview', { params }).then(r => r.data),
  monthly: (params?: { months?: number; instrument_id?: number }) =>
    api.get<{ trend: MonthlyTrend[] }>('/analytics/monthly', { params }).then(r => r.data),
  categories: (params?: { year?: number; month?: number; instrument_id?: number }) =>
    api.get('/analytics/categories', { params }).then(r => r.data),
  accounts: (params?: { year?: number; month?: number }) =>
    api.get('/analytics/accounts', { params }).then(r => r.data),
  accountDetail: (id: number, params?: { year?: number; month?: number }) =>
    api.get(`/analytics/accounts/${id}`, { params }).then(r => r.data),
  paymentModes: (params?: { year?: number; month?: number; instrument_id?: number }) =>
    api.get('/analytics/payment-modes', { params }).then(r => r.data),
}

// ── SMS ──────────────────────────────────────────────────────────────────────
export const smsApi = {
  parse: (data: { text: string; sender?: string }) =>
    api.post('/sms/parse', data).then(r => r.data),
  import: (data: { text: string; sender?: string; financial_instrument_id?: number }) =>
    api.post('/sms/import', data).then(r => r.data),
}

// ── Import History ───────────────────────────────────────────────────────────
export const importsApi = {
  list: () => api.get<ImportRecord[]>('/statements/imports').then(r => r.data),
}

// ── Review Queue ─────────────────────────────────────────────────────────────
export const reviewApi = {
  list: () => api.get<ReviewQueueItem[]>('/review-queue').then(r => r.data),
  resolve: (id: number, data: { resolution: string; transaction_updates?: any }) =>
    api.post(`/review-queue/${id}/resolve`, data).then(r => r.data),
}

// ── Export ───────────────────────────────────────────────────────────────────
export const exportApi = {
  csv: (params: any) =>
    api.post('/export/csv', {}, { params, responseType: 'blob' }).then(r => r.data),
}

// ── Health ───────────────────────────────────────────────────────────────────
export const healthApi = {
  check: () => api.get('/health').then(r => r.data),
}
