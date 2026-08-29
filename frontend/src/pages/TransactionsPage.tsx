import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { transactionsApi, categoriesApi, instrumentsApi } from '../api'
import {
  Search, Filter, ChevronLeft, ChevronRight, Eye, Edit2, Trash2,
  Plus, Download, X, Check
} from 'lucide-react'
import { formatCurrency, formatDate, txTypeColors, txTypeLabels, channelLabels } from '../utils'
import type { Transaction } from '../types'
import toast from 'react-hot-toast'

const REVIEW_STATUS_STYLE: Record<string, any> = {
  PENDING: { background: 'rgba(245,158,11,0.15)', color: '#f59e0b', label: 'Review' },
  REVIEWED: { background: 'rgba(16,185,129,0.15)', color: '#10b981', label: 'Reviewed' },
  AUTO_ACCEPTED: { background: 'rgba(99,102,241,0.15)', color: '#818cf8', label: 'Auto' },
}

export default function TransactionsPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [filterMonth, setFilterMonth] = useState<number | undefined>()
  const [filterYear, setFilterYear] = useState<number | undefined>()
  const [filterCategory, setFilterCategory] = useState<number | undefined>()
  const [filterType, setFilterType] = useState('')
  const [filterChannel, setFilterChannel] = useState('')
  const [filterIncluded, setFilterIncluded] = useState<string>('')
  const [selectedTxn, setSelectedTxn] = useState<Transaction | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const qc = useQueryClient()
  const now = new Date()

  const params = {
    page, per_page: 25, search: search || undefined,
    year: filterYear || undefined,
    month: filterMonth || undefined,
    category_id: filterCategory || undefined,
    transaction_type: filterType || undefined,
    payment_channel: filterChannel || undefined,
    is_included: filterIncluded === '' ? undefined : filterIncluded === 'true',
  }

  const { data, isLoading } = useQuery({
    queryKey: ['transactions', params],
    queryFn: () => transactionsApi.list(params),
  })

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: categoriesApi.list,
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => transactionsApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['analytics-overview'] })
      toast.success('Category updated (system will learn this for future)')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: transactionsApi.delete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      qc.invalidateQueries({ queryKey: ['analytics-overview'] })
      toast.success('Transaction deleted')
      setSelectedTxn(null)
    },
  })

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>
            Transactions
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
            {data?.total ?? 0} transactions found
          </p>
        </div>
        <div className="flex gap-3">
          <button className="btn btn-ghost" onClick={() => setShowFilters(!showFilters)}>
            <Filter size={14} /> Filters
          </button>
        </div>
      </div>

      {/* Search */}
      <div style={{ position: 'relative', marginBottom: 16 }}>
        <Search size={16} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
        <input
          className="input"
          style={{ paddingLeft: 40 }}
          placeholder="Search merchant, description, reference..."
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }}
        />
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="glass-card" style={{ padding: 16, marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <select className="input" style={{ width: 'auto', flex: 1, minWidth: 120 }}
            value={filterYear ?? ''}
            onChange={e => { setFilterYear(e.target.value ? Number(e.target.value) : undefined); setPage(1) }}>
            <option value="">All Years</option>
            {Array.from({ length: 5 }, (_, i) => now.getFullYear() - i).map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <select className="input" style={{ width: 'auto', flex: 1, minWidth: 120 }}
            value={filterMonth ?? ''}
            onChange={e => { setFilterMonth(e.target.value ? Number(e.target.value) : undefined); setPage(1) }}>
            <option value="">All Months</option>
            {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, i) => (
              <option key={i} value={i + 1}>{m}</option>
            ))}
          </select>
          <select className="input" style={{ width: 'auto', flex: 1, minWidth: 140 }}
            value={filterCategory ?? ''}
            onChange={e => { setFilterCategory(e.target.value ? Number(e.target.value) : undefined); setPage(1) }}>
            <option value="">All Categories</option>
            {categories?.map(c => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </select>
          <select className="input" style={{ width: 'auto', flex: 1, minWidth: 140 }}
            value={filterType}
            onChange={e => { setFilterType(e.target.value); setPage(1) }}>
            <option value="">All Types</option>
            {Object.entries(txTypeLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="input" style={{ width: 'auto', flex: 1, minWidth: 120 }}
            value={filterIncluded}
            onChange={e => { setFilterIncluded(e.target.value); setPage(1) }}>
            <option value="">All</option>
            <option value="true">Included</option>
            <option value="false">Excluded</option>
          </select>
          <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => {
            setFilterYear(undefined); setFilterMonth(undefined); setFilterCategory(undefined);
            setFilterType(''); setFilterChannel(''); setFilterIncluded(''); setPage(1);
          }}>
            <X size={14} /> Clear
          </button>
        </div>
      )}

      {/* Table */}
      <div className="table-container glass-card">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Merchant</th>
              <th>Account</th>
              <th>Type</th>
              <th>Category</th>
              <th>Channel</th>
              <th style={{ textAlign: 'right' }}>Amount</th>
              <th>Status</th>
              <th>Source</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={i}>
                  {Array.from({ length: 10 }).map((_, j) => (
                    <td key={j}><div className="skeleton" style={{ height: 16, width: j === 6 ? 80 : '80%' }} /></td>
                  ))}
                </tr>
              ))
            ) : data?.items?.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ textAlign: 'center', padding: '48px', color: '#475569' }}>
                  No transactions found
                </td>
              </tr>
            ) : (
              data?.items?.map(t => (
                <tr key={t.id} onClick={() => setSelectedTxn(t)} style={{ cursor: 'pointer' }}>
                  <td style={{ whiteSpace: 'nowrap', color: '#94a3b8', fontSize: '0.8rem' }}>
                    {formatDate(t.transaction_date)}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500, color: '#e2e8f0', maxWidth: 160 }} className="truncate">
                      {t.merchant || t.description || '—'}
                    </div>
                    {t.merchant_normalized && t.merchant_normalized !== t.merchant && (
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{t.merchant_normalized}</div>
                    )}
                  </td>
                  <td>
                    {t.instrument_name ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: t.instrument_color || '#6366f1' }} />
                        <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>
                          {t.instrument_name}
                          {t.last_four_digits && <span style={{ color: '#64748b' }}> ••{t.last_four_digits}</span>}
                        </span>
                      </div>
                    ) : <span style={{ color: '#475569' }}>—</span>}
                  </td>
                  <td>
                    <span className="badge" style={{
                      background: `${txTypeColors[t.transaction_type]}20`,
                      color: txTypeColors[t.transaction_type],
                    }}>
                      {txTypeLabels[t.transaction_type]}
                    </span>
                  </td>
                  <td onClick={e => e.stopPropagation()}>
                    <select 
                      className="input" 
                      style={{ 
                        padding: '2px 24px 2px 6px', 
                        height: 'auto', 
                        fontSize: '0.8rem', 
                        minHeight: 24,
                        background: 'rgba(15,23,42,0.5)',
                        border: '1px solid rgba(255,255,255,0.1)',
                        color: t.category_name ? '#cbd5e1' : '#475569'
                      }}
                      value={t.category_id || ''}
                      onChange={e => {
                        const val = e.target.value;
                        if (val) {
                          updateMutation.mutate({ id: t.id, data: { category_id: Number(val) } })
                        }
                      }}
                      disabled={updateMutation.isPending}
                    >
                      <option value="" disabled>Uncategorized</option>
                      {categories?.map(c => (
                        <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                      ))}
                    </select>
                  </td>
                  <td style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    {channelLabels[t.payment_channel] || t.payment_channel}
                    {t.payment_app_hint && (
                      <span style={{ color: '#64748b' }}> ({t.payment_app_hint})</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right', fontWeight: 700, whiteSpace: 'nowrap' }}>
                    <span style={{ color: t.is_included_in_spending ? '#f43f5e' : '#94a3b8' }}>
                      {formatCurrency(t.amount)}
                    </span>
                  </td>
                  <td>
                    <span className="badge" style={REVIEW_STATUS_STYLE[t.review_status] || {}}>
                      {REVIEW_STATUS_STYLE[t.review_status]?.label || t.review_status}
                    </span>
                  </td>
                  <td>
                    <span className="badge" style={{ background: 'rgba(100,116,139,0.2)', color: '#94a3b8' }}>
                      {t.source_type || 'Manual'}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                        onClick={() => setSelectedTxn(t)}
                      >
                        <Eye size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {data && data.total_pages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Page {data.page} of {data.total_pages} · {data.total} transactions
          </span>
          <div className="flex gap-2">
            <button className="btn btn-ghost" style={{ padding: '6px 12px' }}
              onClick={() => setPage(p => p - 1)} disabled={page === 1}>
              <ChevronLeft size={14} />
            </button>
            <button className="btn btn-ghost" style={{ padding: '6px 12px' }}
              onClick={() => setPage(p => p + 1)} disabled={page === data.total_pages}>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Transaction Detail Modal */}
      {selectedTxn && (
        <TransactionModal
          transaction={selectedTxn}
          categories={categories || []}
          onClose={() => setSelectedTxn(null)}
          onDelete={(id: number) => deleteMutation.mutate(id)}
        />
      )}
    </div>
  )
}

function TransactionModal({ transaction: t, categories, onClose, onDelete }: any) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 560, padding: 28, position: 'relative' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'white', margin: 0 }}>
            Transaction Details
          </h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>

        {/* Amount */}
        <div style={{
          textAlign: 'center', padding: '20px 0 24px',
          background: 'rgba(15,23,42,0.5)', borderRadius: 12, marginBottom: 20,
        }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 8 }}>Amount</div>
          <div style={{
            fontSize: '2rem', fontWeight: 800,
            color: t.is_included_in_spending ? '#f43f5e' : '#94a3b8',
          }}>
            {formatCurrency(t.amount)}
          </div>
          <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 4 }}>
            {t.is_included_in_spending ? 'Counted in spending' : 'Excluded from spending'}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {[
            ['Merchant', t.merchant || t.description || '—'],
            ['Date', formatDate(t.transaction_date)],
            ['Type', txTypeLabels[t.transaction_type]],
            ['Channel', channelLabels[t.payment_channel]],
            ['Category', t.category_name ? `${t.category_icon} ${t.category_name}` : 'Uncategorized'],
            ['Source', t.source_type || 'Manual'],
            ['Account', t.instrument_name || '—'],
            ['Review', REVIEW_STATUS_STYLE[t.review_status]?.label || t.review_status],
          ].map(([label, value]) => (
            <div key={label} style={{ padding: '10px 14px', background: 'rgba(15,23,42,0.4)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 3 }}>{label}</div>
              <div style={{ fontSize: '0.875rem', color: '#e2e8f0', fontWeight: 500 }}>{value}</div>
            </div>
          ))}
        </div>

        {t.external_transaction_id && (
          <div style={{ marginTop: 12, padding: '8px 14px', background: 'rgba(15,23,42,0.4)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 3 }}>Reference ID</div>
            <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontFamily: 'monospace' }}>{t.external_transaction_id}</div>
          </div>
        )}

        <div className="flex gap-3 mt-6">
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onClose}>Close</button>
          <button
            className="btn btn-danger"
            style={{ padding: '10px 16px' }}
            onClick={() => onDelete(t.id)}
          >
            <Trash2 size={14} /> Delete
          </button>
        </div>
      </div>
    </div>
  )
}
