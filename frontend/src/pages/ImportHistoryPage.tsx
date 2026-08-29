import { useQuery } from '@tanstack/react-query'
import { importsApi } from '../api'
import { History, CheckCircle, AlertTriangle, Clock, XCircle } from 'lucide-react'
import { formatDate } from '../utils'

const STATUS_STYLES: Record<string, any> = {
  COMPLETED: { icon: <CheckCircle size={14} />, color: '#10b981', bg: 'rgba(16,185,129,0.15)', label: 'Completed' },
  PROCESSING: { icon: <Clock size={14} />, color: '#f59e0b', bg: 'rgba(245,158,11,0.15)', label: 'Processing' },
  PARTIAL: { icon: <AlertTriangle size={14} />, color: '#f59e0b', bg: 'rgba(245,158,11,0.15)', label: 'Partial' },
  FAILED: { icon: <XCircle size={14} />, color: '#f43f5e', bg: 'rgba(244,63,94,0.15)', label: 'Failed' },
}

export default function ImportHistoryPage() {
  const { data: imports, isLoading } = useQuery({
    queryKey: ['import-history'],
    queryFn: importsApi.list,
  })

  return (
    <div>
      <div className="mb-6">
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>Import History</h1>
        <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
          Track all your statement and SMS imports
        </p>
      </div>

      {isLoading ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="glass-card" style={{ padding: 20 }}>
              <div className="skeleton" style={{ height: 20, width: '40%', marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 16, width: '70%' }} />
            </div>
          ))}
        </div>
      ) : imports?.length === 0 ? (
        <div className="glass-card" style={{ padding: '48px', textAlign: 'center' }}>
          <History size={48} style={{ color: '#334155', marginBottom: 16 }} />
          <h2 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#64748b', margin: 0 }}>No imports yet</h2>
          <p style={{ color: '#475569', fontSize: '0.875rem', marginTop: 8 }}>
            Import a PDF or CSV statement to get started.
          </p>
        </div>
      ) : (
        <div className="table-container glass-card">
          <table>
            <thead>
              <tr>
                <th>File</th>
                <th>Source</th>
                <th>Type</th>
                <th>Status</th>
                <th style={{ textAlign: 'center' }}>Total</th>
                <th style={{ textAlign: 'center' }}>New</th>
                <th style={{ textAlign: 'center' }}>Dups</th>
                <th style={{ textAlign: 'center' }}>Enriched</th>
                <th style={{ textAlign: 'center' }}>Review</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {imports?.map(record => {
                const s = STATUS_STYLES[record.status] || STATUS_STYLES.FAILED
                return (
                  <tr key={record.id}>
                    <td>
                      <div style={{ maxWidth: 200 }} className="truncate">
                        <span style={{ fontWeight: 500, color: '#e2e8f0', fontSize: '0.875rem' }}>
                          {record.filename}
                        </span>
                      </div>
                    </td>
                    <td style={{ color: '#94a3b8', fontSize: '0.8rem' }}>{record.source || '—'}</td>
                    <td>
                      <span className="badge" style={{ background: 'rgba(99,102,241,0.15)', color: '#818cf8' }}>
                        {record.source_type}
                      </span>
                    </td>
                    <td>
                      <span className="badge" style={{ background: s.bg, color: s.color, display: 'flex', alignItems: 'center', gap: 4, width: 'fit-content' }}>
                        {s.icon} {s.label}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center', color: '#818cf8', fontWeight: 600 }}>{record.total_count}</td>
                    <td style={{ textAlign: 'center', color: '#10b981', fontWeight: 600 }}>{record.new_count}</td>
                    <td style={{ textAlign: 'center', color: '#f59e0b', fontWeight: 600 }}>{record.duplicate_count}</td>
                    <td style={{ textAlign: 'center', color: '#06b6d4', fontWeight: 600 }}>{record.enriched_count}</td>
                    <td style={{ textAlign: 'center', color: '#f43f5e', fontWeight: 600 }}>{record.review_count}</td>
                    <td style={{ color: '#64748b', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                      {formatDate(record.imported_at)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
