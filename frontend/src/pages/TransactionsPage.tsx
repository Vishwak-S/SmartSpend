import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { transactionsApi, categoriesApi, instrumentsApi } from '../api'
import api from '../api/client'
import {
  Search, Filter, ChevronLeft, ChevronRight, Eye, Edit2, Trash2,
  Plus, Download, X, Check, Users
} from 'lucide-react'
import { formatCurrency, formatDate, txTypeColors, txTypeLabels, channelLabels } from '../utils'
import type { Transaction } from '../types'
import toast from 'react-hot-toast'

const REVIEW_STATUS_STYLE: Record<string, any> = {
  PENDING: { background: 'rgba(245,158,11,0.15)', color: '#f59e0b', label: 'Review' },
  REVIEWED: { background: 'rgba(16,185,129,0.15)', color: '#10b981', label: 'Reviewed' },
  AUTO_ACCEPTED: { background: 'rgba(99,102,241,0.15)', color: '#818cf8', label: 'Auto' },
}

const RELATIONSHIP_OPTIONS = [
  { value: 'Wife',    icon: '👩', label: 'Wife' },
  { value: 'Husband', icon: '👨', label: 'Husband' },
  { value: 'Son',     icon: '👦', label: 'Son' },
  { value: 'Daughter',icon: '👧', label: 'Daughter' },
  { value: 'Father',  icon: '👴', label: 'Father' },
  { value: 'Mother',  icon: '👵', label: 'Mother' },
  { value: 'Brother', icon: '👦‍👦', label: 'Brother' },
  { value: 'Sister',  icon: '👧‍👧', label: 'Sister' },
  { value: 'Friend',  icon: '🤝', label: 'Friend' },
  { value: 'Other',   icon: '👤', label: 'Other' },
]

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
  const [filterFamily, setFilterFamily] = useState<string>('')
  const [familyPickerTxn, setFamilyPickerTxn] = useState<any | null>(null)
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
    is_family: filterFamily === '' ? undefined : filterFamily === 'true',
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

  const familyMutation = useMutation({
    mutationFn: async ({ transaction_id, is_family }: { transaction_id: number; is_family: boolean }) => {
      const res = await api.post('/family/classify', { transaction_id, is_family })
      return res.data
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['transactions'] })
      toast.success(data.is_family
        ? `Marked as family 👨‍👩‍👧 — ${data.pattern_learned} will be auto-tagged in future imports`
        : 'Removed family tag')
    },
    onError: () => toast.error('Failed to classify'),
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
          <select className="input" style={{ width: 'auto', flex: 1, minWidth: 140 }}
            value={filterFamily}
            onChange={e => { setFilterFamily(e.target.value); setPage(1) }}>
            <option value="">All Transactions</option>
            <option value="true">👨‍👩‍👧 Family Only</option>
            <option value="false">Non-Family Only</option>
          </select>
          <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => {
            setFilterYear(undefined); setFilterMonth(undefined); setFilterCategory(undefined);
            setFilterType(''); setFilterChannel(''); setFilterIncluded(''); setFilterFamily(''); setPage(1);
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
              <th>Family</th>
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
                    {(t as any).is_family && (
                      <span style={{ fontSize: '0.65rem', background: 'rgba(139,92,246,0.2)', color: '#a78bfa', padding: '1px 6px', borderRadius: 10, marginTop: 2, display: 'inline-block' }}>
                        👨‍👩‍👧 {(t as any).family_label || 'Family'}
                      </span>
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
                  <td onClick={e => e.stopPropagation()}>
                    <button
                      title={(t as any).is_family ? `${(t as any).family_label || 'Family'} — click to change` : 'Tag as family member'}
                      onClick={() => setFamilyPickerTxn(t)}
                      style={{
                        background: (t as any).is_family ? 'rgba(139,92,246,0.2)' : 'rgba(255,255,255,0.05)',
                        border: `1px solid ${(t as any).is_family ? 'rgba(139,92,246,0.4)' : 'rgba(255,255,255,0.08)'}`,
                        color: (t as any).is_family ? '#a78bfa' : '#475569',
                        borderRadius: 6, padding: '3px 8px', cursor: 'pointer', fontSize: '0.75rem',
                        transition: 'all 0.15s', whiteSpace: 'nowrap',
                      }}
                    >
                      <Users size={11} style={{ display: 'inline', marginRight: 3 }} />
                      {(t as any).is_family ? ((t as any).family_label || 'Family') : 'Tag'}
                    </button>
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

      {/* Family Picker Modal */}
      {familyPickerTxn && (
        <FamilyPickerModal
          transaction={familyPickerTxn}
          onClose={() => setFamilyPickerTxn(null)}
          onSave={(rel: string) => {
            if (rel === 'NONE') {
              familyMutation.mutate({ transaction_id: familyPickerTxn.id, is_family: false })
            } else {
              // The API takes is_family=true and relationship=rel
              api.post('/family/classify', {
                transaction_id: familyPickerTxn.id,
                is_family: true,
                relationship: rel
              }).then(() => {
                qc.invalidateQueries({ queryKey: ['transactions'] })
                toast.success(`Marked as family 👨‍👩‍👧 — ${rel} will be auto-tagged in future imports`)
              }).catch(() => toast.error('Failed to classify'))
            }
            setFamilyPickerTxn(null)
          }}
        />
      )}
    </div>
  )
}

function FamilyPickerModal({ transaction: t, onClose, onSave }: any) {
  const [selectedRel, setSelectedRel] = useState(t.is_family ? (t.family_label || 'Other') : '')
  
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 400, padding: 24, position: 'relative' }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'white', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={18} style={{ color: '#a78bfa' }} />
            Family Classification
          </h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>
        
        <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: 16 }}>
          Who is <strong style={{ color: '#e2e8f0' }}>{t.merchant_normalized || t.merchant}</strong>? 
          Future transactions with this account will be automatically classified.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 20 }}>
          {RELATIONSHIP_OPTIONS.map(rel => (
            <button
              key={rel.value}
              onClick={() => setSelectedRel(rel.value)}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '10px',
                background: selectedRel === rel.value ? 'rgba(139,92,246,0.2)' : 'rgba(15,23,42,0.4)',
                border: `1px solid ${selectedRel === rel.value ? '#a78bfa' : 'rgba(255,255,255,0.05)'}`,
                color: selectedRel === rel.value ? '#c4b5fd' : '#cbd5e1',
                borderRadius: 8, cursor: 'pointer', textAlign: 'left',
                transition: 'all 0.15s'
              }}
            >
              <span style={{ fontSize: '1.2rem' }}>{rel.icon}</span>
              <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>{rel.label}</span>
            </button>
          ))}
        </div>

        <div className="flex gap-3">
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => onSave('NONE')}>
            Remove Tag
          </button>
          <button
            className="btn btn-primary"
            style={{ flex: 1, opacity: selectedRel ? 1 : 0.5 }}
            disabled={!selectedRel}
            onClick={() => onSave(selectedRel)}
          >
            Save
          </button>
        </div>
      </div>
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
