import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { instrumentsApi, analyticsApi } from '../api'
import { CreditCard, Wallet, Plus, Edit2, X, Check, TrendingUp, BarChart2 } from 'lucide-react'
import { formatCurrency } from '../utils'
import type { FinancialInstrument } from '../types'
import toast from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { MonthPicker } from './DashboardPage'

const INSTRUMENT_TYPES = [
  { value: 'SAVINGS_ACCOUNT', label: 'Savings Account', icon: '🏦' },
  { value: 'CURRENT_ACCOUNT', label: 'Current Account', icon: '💼' },
  { value: 'CREDIT_CARD', label: 'Credit Card', icon: '💳' },
  { value: 'UNKNOWN', label: 'Unknown / Unclassified', icon: '❓' },
]

const COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#ec4899', '#84cc16']
const now = new Date()

export default function AccountsPage() {
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [showAdd, setShowAdd] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const qc = useQueryClient()

  const { data: instruments, isLoading } = useQuery({
    queryKey: ['instruments'],
    queryFn: instrumentsApi.list,
  })

  const { data: accountSpend } = useQuery({
    queryKey: ['account-spend', year, month],
    queryFn: () => analyticsApi.accounts({ year, month }),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => instrumentsApi.update(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['instruments'] })
      qc.invalidateQueries({ queryKey: ['account-spend'] })
      qc.invalidateQueries({ queryKey: ['analytics-overview'] })
      toast.success('Account updated!')
      setEditingId(null)
    },
  })

  const createMutation = useMutation({
    mutationFn: instrumentsApi.create,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['instruments'] })
      toast.success('Account added!')
      setShowAdd(false)
    },
  })

  const spendMap: Record<number, { total: number; count: number }> = {}
  accountSpend?.accounts?.forEach((a: any) => {
    spendMap[a.id] = { total: a.total, count: a.count }
  })

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>
            Accounts & Cards
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
            Manage your financial instruments
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={14} /> Add Account
        </button>
      </div>

      <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m) }} />

      {/* Unclassified warning */}
      {instruments?.some(i => i.instrument_type === 'UNKNOWN') && (
        <div style={{
          margin: '16px 0', padding: '12px 16px',
          background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.3)',
          borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <span style={{ color: '#f59e0b', fontSize: '0.875rem' }}>
            ⚠️ You have unclassified accounts. Classify them to include their transactions in spending calculations.
          </span>
        </div>
      )}

      {/* Cards grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16, marginTop: 20 }}>
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="glass-card" style={{ padding: 20 }}>
              <div className="skeleton" style={{ height: 20, width: '50%', marginBottom: 12 }} />
              <div className="skeleton" style={{ height: 32, width: '70%', marginBottom: 8 }} />
              <div className="skeleton" style={{ height: 16, width: '40%' }} />
            </div>
          ))
        ) : (
          instruments?.map(instrument => (
            <InstrumentCard
              key={instrument.id}
              instrument={instrument}
              spend={spendMap[instrument.id]}
              year={year}
              month={month}
              onEdit={() => setEditingId(instrument.id)}
              onClassify={(type: string) => updateMutation.mutate({ id: instrument.id, data: { instrument_type: type } })}
            />
          ))
        )}
      </div>

      {/* Add Modal */}
      {showAdd && (
        <AddInstrumentModal
          onClose={() => setShowAdd(false)}
          onAdd={(data: any) => createMutation.mutate(data)}
          loading={createMutation.isPending}
        />
      )}

      {/* Edit Modal */}
      {editingId && instruments && (
        <EditInstrumentModal
          instrument={instruments.find(i => i.id === editingId)}
          onClose={() => setEditingId(null)}
          onUpdate={(data: any) => updateMutation.mutate({ id: editingId, data })}
          loading={updateMutation.isPending}
        />
      )}
    </div>
  )
}

function EditInstrumentModal({ instrument, onClose, onUpdate, loading }: any) {
  const [form, setForm] = useState({
    provider_name: instrument.provider_name || '',
    instrument_type: instrument.instrument_type || 'UNKNOWN',
    display_name: instrument.display_name || '',
    last_four_digits: instrument.last_four_digits || '',
    color_tag: instrument.color_tag || '#6366f1',
  })

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 440, padding: 28 }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'white', margin: 0 }}>Edit Account/Card</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Bank/Provider *</label>
            <input className="input" value={form.provider_name} onChange={e => setForm({ ...form, provider_name: e.target.value })} />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Type *</label>
            <select className="input" value={form.instrument_type} onChange={e => setForm({ ...form, instrument_type: e.target.value })}>
              {INSTRUMENT_TYPES.map(t => (
                <option key={t.value} value={t.value}>{t.icon} {t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Display Name</label>
            <input className="input" value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })} />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Color</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {COLORS.map(c => (
                <button key={c} onClick={() => setForm({ ...form, color_tag: c })}
                  style={{
                    width: 28, height: 28, borderRadius: '50%', background: c,
                    border: form.color_tag === c ? '3px solid white' : '2px solid transparent',
                    cursor: 'pointer',
                  }} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" style={{ flex: 1 }}
            disabled={loading || !form.provider_name}
            onClick={() => onUpdate(form)}>
            {loading ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>
    </div>
  )
}

function InstrumentCard({ instrument: inst, spend, year, month, onEdit, onClassify }: any) {
  const [showClassify, setShowClassify] = useState(false)
  const isUnknown = inst.instrument_type === 'UNKNOWN'
  const isCreditCard = inst.instrument_type === 'CREDIT_CARD'

  return (
    <div className="glass-card" style={{
      padding: 20,
      borderLeft: `3px solid ${inst.color_tag || '#6366f1'}`,
      transition: 'transform 0.2s',
    }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-3">
          <div style={{
            width: 40, height: 40, borderRadius: 10,
            background: `${inst.color_tag || '#6366f1'}20`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.1rem',
          }}>
            {isCreditCard ? '💳' : isUnknown ? '❓' : '🏦'}
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'white', fontSize: '0.9rem' }}>
              {inst.display_name || inst.provider_name}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
              {inst.provider_name}
              {inst.last_four_digits && <span style={{ marginLeft: 4 }}>••• {inst.last_four_digits}</span>}
            </div>
          </div>
        </div>
        <div className="flex gap-1">
          <button className="btn btn-ghost" style={{ padding: '4px 8px' }} onClick={onEdit}>
            <Edit2 size={12} />
          </button>
        </div>
      </div>

      {/* Type badge */}
      <div className="flex items-center gap-2 mb-4">
        <span className="badge" style={{
          background: isUnknown ? 'rgba(245,158,11,0.15)' : isCreditCard ? 'rgba(244,63,94,0.15)' : 'rgba(16,185,129,0.15)',
          color: isUnknown ? '#f59e0b' : isCreditCard ? '#f43f5e' : '#10b981',
        }}>
          {INSTRUMENT_TYPES.find(t => t.value === inst.instrument_type)?.label}
        </span>
        {isUnknown && (
          <button
            className="badge"
            style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8', cursor: 'pointer', border: 'none' }}
            onClick={() => setShowClassify(true)}
          >
            Classify →
          </button>
        )}
      </div>

      {/* Spending */}
      <div style={{ display: 'flex', gap: 12 }}>
        <div style={{ flex: 1, padding: '10px', background: 'rgba(15,23,42,0.5)', borderRadius: 8 }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 4 }}>This Month</div>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: isUnknown ? '#64748b' : '#e2e8f0' }}>
            {isUnknown ? '—' : formatCurrency(spend?.total || 0)}
          </div>
        </div>
        <div style={{ flex: 1, padding: '10px', background: 'rgba(15,23,42,0.5)', borderRadius: 8 }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 4 }}>Transactions</div>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: '#e2e8f0' }}>{spend?.count || 0}</div>
        </div>
      </div>

      {/* View Details link */}
      <Link
        to={`/accounts/${inst.id}?year=${year}&month=${month}`}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          marginTop: 12, padding: '8px', borderRadius: 8,
          background: 'rgba(99,102,241,0.1)', color: '#818cf8',
          textDecoration: 'none', fontSize: '0.8rem', fontWeight: 500,
          border: '1px solid rgba(99,102,241,0.2)',
          transition: 'all 0.2s',
        }}
      >
        <BarChart2 size={12} /> View Analytics
      </Link>

      {/* Classify dropdown */}
      {showClassify && (
        <div style={{
          position: 'absolute', background: '#1e293b',
          border: '1px solid rgba(99,102,241,0.3)', borderRadius: 10,
          padding: 8, zIndex: 100, marginTop: 8, minWidth: 200,
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
        }}>
          {['SAVINGS_ACCOUNT', 'CREDIT_CARD'].map(type => (
            <button
              key={type}
              onClick={() => { onClassify(type); setShowClassify(false) }}
              style={{
                width: '100%', textAlign: 'left', padding: '8px 12px',
                background: 'none', border: 'none', color: '#e2e8f0',
                cursor: 'pointer', borderRadius: 6, fontSize: '0.875rem',
              }}
              onMouseEnter={e => (e.currentTarget.style.background = 'rgba(99,102,241,0.15)')}
              onMouseLeave={e => (e.currentTarget.style.background = 'none')}
            >
              {type === 'SAVINGS_ACCOUNT' ? '🏦 Savings Account' : '💳 Credit Card'}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function AddInstrumentModal({ onClose, onAdd, loading }: any) {
  const [form, setForm] = useState({
    provider_name: '', instrument_type: 'SAVINGS_ACCOUNT',
    display_name: '', last_four_digits: '', color_tag: '#6366f1',
  })

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="glass-card" style={{ width: '100%', maxWidth: 440, padding: 28 }}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'white', margin: 0 }}>Add Account/Card</h2>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Bank/Provider *</label>
            <input className="input" value={form.provider_name} onChange={e => setForm({ ...form, provider_name: e.target.value })} placeholder="e.g., HDFC Bank" />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Type *</label>
            <select className="input" value={form.instrument_type} onChange={e => setForm({ ...form, instrument_type: e.target.value })}>
              {INSTRUMENT_TYPES.filter(t => t.value !== 'UNKNOWN').map(t => (
                <option key={t.value} value={t.value}>{t.icon} {t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Display Name</label>
            <input className="input" value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })} placeholder="e.g., HDFC Savings" />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Last 4 Digits</label>
            <input className="input" value={form.last_four_digits} onChange={e => setForm({ ...form, last_four_digits: e.target.value })} placeholder="1234" maxLength={4} />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Color</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {COLORS.map(c => (
                <button key={c} onClick={() => setForm({ ...form, color_tag: c })}
                  style={{
                    width: 28, height: 28, borderRadius: '50%', background: c,
                    border: form.color_tag === c ? '3px solid white' : '2px solid transparent',
                    cursor: 'pointer',
                  }} />
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-3 mt-6">
          <button className="btn btn-ghost" style={{ flex: 1 }} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" style={{ flex: 1 }}
            disabled={loading || !form.provider_name}
            onClick={() => onAdd(form)}>
            {loading ? 'Adding...' : 'Add Account'}
          </button>
        </div>
      </div>
    </div>
  )
}
