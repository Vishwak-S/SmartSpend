import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { reviewApi } from '../api'
import { AlertCircle, Check, X, ArrowRight, Loader } from 'lucide-react'
import { formatCurrency, formatDate, txTypeLabels } from '../utils'
import toast from 'react-hot-toast'

const REASON_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  unknown_account: { label: 'Unknown Account', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
  low_confidence_parse: { label: 'Low Parse Confidence', color: '#f43f5e', bg: 'rgba(244,63,94,0.15)' },
  low_confidence_class: { label: 'Low Classification Confidence', color: '#ec4899', bg: 'rgba(236,72,153,0.15)' },
  possible_duplicate: { label: 'Possible Duplicate', color: '#f59e0b', bg: 'rgba(245,158,11,0.15)' },
  possible_cc_payment: { label: 'Possible CC Payment', color: '#8b5cf6', bg: 'rgba(139,92,246,0.15)' },
  possible_transfer: { label: 'Possible Transfer', color: '#06b6d4', bg: 'rgba(6,182,212,0.15)' },
  unrecognized: { label: 'Unrecognized', color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' },
}

export default function ReviewQueuePage() {
  const qc = useQueryClient()
  const { data: items, isLoading } = useQuery({
    queryKey: ['review-queue'],
    queryFn: reviewApi.list,
  })

  const resolveMutation = useMutation({
    mutationFn: ({ id, resolution, updates }: { id: number; resolution: string; updates?: any }) =>
      reviewApi.resolve(id, { resolution, transaction_updates: updates }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['review-queue'] })
      qc.invalidateQueries({ queryKey: ['analytics-overview'] })
      toast.success('Resolved!')
    },
  })

  const pendingCount = items?.length || 0

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>Review Queue</h1>
          <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
            {pendingCount} item{pendingCount !== 1 ? 's' : ''} pending review
          </p>
        </div>
        <div style={{
          padding: '6px 14px', borderRadius: 9999,
          background: pendingCount > 0 ? 'rgba(245,158,11,0.15)' : 'rgba(16,185,129,0.15)',
          color: pendingCount > 0 ? '#f59e0b' : '#10b981',
          fontWeight: 600, fontSize: '0.875rem',
        }}>
          {pendingCount > 0 ? `${pendingCount} Pending` : 'All Clear ✓'}
        </div>
      </div>

      {isLoading ? (
        <div style={{ textAlign: 'center', padding: '48px', color: '#475569' }}>
          <Loader size={32} style={{ marginBottom: 12, opacity: 0.5 }} />
          <p>Loading review queue...</p>
        </div>
      ) : items?.length === 0 ? (
        <div className="glass-card" style={{ padding: '48px', textAlign: 'center' }}>
          <Check size={48} style={{ color: '#10b981', marginBottom: 16 }} />
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'white', marginBottom: 8 }}>All caught up!</h2>
          <p style={{ color: '#64748b', fontSize: '0.875rem' }}>No transactions need your attention right now.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {items?.map(item => {
            const reasonStyle = REASON_LABELS[item.review_reason] || { label: item.review_reason, color: '#94a3b8', bg: 'rgba(148,163,184,0.15)' }
            const txn = item.transaction
            return (
              <div key={item.id} className="glass-card" style={{ padding: 20, borderLeft: `3px solid ${reasonStyle.color}` }}>
                <div className="flex items-start justify-between gap-4">
                  <div style={{ flex: 1 }}>
                    {/* Reason badge */}
                    <div className="flex items-center gap-3 mb-3">
                      <AlertCircle size={16} style={{ color: reasonStyle.color }} />
                      <span className="badge" style={{ background: reasonStyle.bg, color: reasonStyle.color }}>
                        {reasonStyle.label}
                      </span>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDate(item.created_at)}</span>
                    </div>

                    {/* Transaction info */}
                    {txn && (
                      <div style={{ display: 'flex', gap: 12, marginBottom: 12 }}>
                        <div style={{ flex: 1, padding: '10px 14px', background: 'rgba(15,23,42,0.5)', borderRadius: 8 }}>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 3 }}>Merchant</div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#e2e8f0' }}>{txn.merchant || '—'}</div>
                        </div>
                        <div style={{ padding: '10px 14px', background: 'rgba(15,23,42,0.5)', borderRadius: 8 }}>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 3 }}>Amount</div>
                          <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#f43f5e' }}>{formatCurrency(txn.amount)}</div>
                        </div>
                        <div style={{ padding: '10px 14px', background: 'rgba(15,23,42,0.5)', borderRadius: 8 }}>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 3 }}>Date</div>
                          <div style={{ fontSize: '0.9rem', color: '#e2e8f0' }}>{txn.transaction_date ? formatDate(txn.transaction_date) : '—'}</div>
                        </div>
                        <div style={{ padding: '10px 14px', background: 'rgba(15,23,42,0.5)', borderRadius: 8 }}>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 3 }}>Type</div>
                          <div style={{ fontSize: '0.9rem', color: '#e2e8f0' }}>{txTypeLabels[txn.transaction_type] || txn.transaction_type}</div>
                        </div>
                      </div>
                    )}

                    {item.review_detail && (
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8', padding: '6px 10px', background: 'rgba(15,23,42,0.4)', borderRadius: 6 }}>
                        {item.review_detail}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 160 }}>
                    {item.review_reason === 'possible_cc_payment' && (
                      <button
                        className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '6px 12px', justifyContent: 'flex-start' }}
                        onClick={() => resolveMutation.mutate({
                          id: item.id, resolution: 'marked_cc_payment',
                          updates: { is_credit_card_payment: true, transaction_type: 'CREDIT_CARD_PAYMENT', is_included_in_spending: false }
                        })}
                      >
                        <Check size={12} /> Mark as CC Payment
                      </button>
                    )}
                    {item.review_reason === 'possible_transfer' && (
                      <button
                        className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '6px 12px', justifyContent: 'flex-start' }}
                        onClick={() => resolveMutation.mutate({
                          id: item.id, resolution: 'marked_transfer',
                          updates: { is_internal_transfer: true, transaction_type: 'INTERNAL_TRANSFER', is_included_in_spending: false }
                        })}
                      >
                        <ArrowRight size={12} /> Mark as Transfer
                      </button>
                    )}
                    <button
                      className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '6px 12px', justifyContent: 'flex-start', color: '#10b981' }}
                      onClick={() => resolveMutation.mutate({ id: item.id, resolution: 'approved' })}
                    >
                      <Check size={12} /> Approve
                    </button>
                    <button
                      className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '6px 12px', justifyContent: 'flex-start', color: '#64748b' }}
                      onClick={() => resolveMutation.mutate({ id: item.id, resolution: 'skipped' })}
                    >
                      <X size={12} /> Skip
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
