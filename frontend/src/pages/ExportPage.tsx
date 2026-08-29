import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { instrumentsApi } from '../api'
import { Download, FileText, Loader } from 'lucide-react'
import { MONTH_NAMES } from '../utils'
import api from '../api/client'
import toast from 'react-hot-toast'

const now = new Date()

export default function ExportPage() {
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [instrumentId, setInstrumentId] = useState<string>('')
  const [mode, setMode] = useState<'detailed' | 'summary'>('detailed')
  const [loading, setLoading] = useState(false)

  const { data: instruments } = useQuery({ queryKey: ['instruments'], queryFn: instrumentsApi.list })

  const handleExport = async () => {
    setLoading(true)
    try {
      const params: any = { year, month, mode }
      if (instrumentId) params.instrument_id = instrumentId
      const res = await api.post('/export/csv', {}, { params, responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `smartspend_${year}_${String(month).padStart(2, '0')}.csv`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      toast.success('CSV downloaded!')
    } catch {
      toast.error('Export failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ maxWidth: 600 }}>
      <div className="mb-6">
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>Export Report</h1>
        <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
          Download your transaction data as CSV
        </p>
      </div>

      <div className="glass-card" style={{ padding: 28 }}>
        {/* Mode selector */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 8 }}>Export Mode</label>
          <div style={{ display: 'flex', gap: 10 }}>
            {[{ value: 'detailed', label: 'Detailed', desc: 'Row per transaction' }, { value: 'summary', label: 'Summary', desc: 'Grouped totals' }].map(m => (
              <div
                key={m.value}
                onClick={() => setMode(m.value as any)}
                style={{
                  flex: 1, padding: '14px', borderRadius: 10, cursor: 'pointer',
                  border: `1px solid ${mode === m.value ? '#6366f1' : 'rgba(100,116,139,0.2)'}`,
                  background: mode === m.value ? 'rgba(99,102,241,0.12)' : 'rgba(15,23,42,0.4)',
                }}
              >
                <div style={{ fontWeight: 600, color: mode === m.value ? '#818cf8' : '#e2e8f0', marginBottom: 4, fontSize: '0.875rem' }}>{m.label}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{m.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Date filter */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Year</label>
            <select className="input" value={year} onChange={e => setYear(Number(e.target.value))}>
              {Array.from({ length: 5 }, (_, i) => now.getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Month</label>
            <select className="input" value={month} onChange={e => setMonth(Number(e.target.value))}>
              {MONTH_NAMES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
          </div>
        </div>

        {/* Instrument filter */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Account/Card</label>
          <select className="input" value={instrumentId} onChange={e => setInstrumentId(e.target.value)}>
            <option value="">All Accounts & Cards</option>
            {instruments?.map(i => (
              <option key={i.id} value={i.id}>
                {i.display_name || i.provider_name}{i.last_four_digits ? ` ••${i.last_four_digits}` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Columns preview */}
        <div style={{ marginBottom: 20, padding: '12px 14px', background: 'rgba(15,23,42,0.5)', borderRadius: 8 }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 8 }}>Included columns:</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {['Date','Bank','Instrument','Type','Amount','Merchant','Category','Channel','CC Payment','Transfer','In Spending','Source','Confidence','Reference'].map(col => (
              <span key={col} className="badge" style={{ background: 'rgba(99,102,241,0.12)', color: '#a5b4fc', fontSize: '0.7rem' }}>{col}</span>
            ))}
          </div>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', padding: 14 }}
          onClick={handleExport}
          disabled={loading}
        >
          {loading ? <><Loader size={16} /> Generating...</> : <><Download size={16} /> Download CSV</>}
        </button>
      </div>
    </div>
  )
}
