import { useState, useCallback, useRef } from 'react'
import { useMutation } from '@tanstack/react-query'
import {
  Upload, FileText, Sheet, FileSpreadsheet, Lock, AlertCircle,
  CheckCircle, ChevronRight, Info, Loader, Eye, EyeOff
} from 'lucide-react'
import toast from 'react-hot-toast'
import api from '../api/client'

// ── File format definitions ───────────────────────────────────────────────────
const FILE_FORMATS = [
  {
    ext: ['pdf'],
    icon: '📄',
    label: 'PDF Statement',
    desc: 'Bank or credit card statement PDF',
    supportsPassword: true,
    accept: '.pdf',
    color: '#f43f5e',
  },
  {
    ext: ['xlsx', 'xlsm', 'xls'],
    icon: '📊',
    label: 'Excel Statement',
    desc: '.xlsx, .xls — exported from net banking',
    supportsPassword: false,
    accept: '.xlsx,.xls,.xlsm',
    color: '#10b981',
  },
  {
    ext: ['docx', 'doc'],
    icon: '📝',
    label: 'Word Document',
    desc: '.docx — statement in Word format',
    supportsPassword: false,
    accept: '.docx,.doc',
    color: '#3b82f6',
  },
  {
    ext: ['csv'],
    icon: '📋',
    label: 'CSV Export',
    desc: 'Comma-separated transaction export',
    supportsPassword: false,
    accept: '.csv',
    color: '#f59e0b',
    source: 'csv',
  },
  {
    ext: ['pdf'],
    icon: '🟢',
    label: 'Google Pay PDF',
    desc: 'Transaction history PDF from Google Pay — no password needed',
    supportsPassword: false,
    accept: '.pdf',
    color: '#34d399',
    source: 'gpay',
  },
]

const ALL_ACCEPT = '.pdf,.xlsx,.xls,.xlsm,.docx,.doc,.csv'

// ── Upload result display ─────────────────────────────────────────────────────
interface UploadResult {
  import_id: number
  detected_instrument?: {
    bank_name: string
    instrument_type: string
    account_last4: string | null
    masked_number: string | null
    cardholder_name: string | null
    statement_from: string | null
    statement_to: string | null
    credit_limit: string | null
    detection_confidence: number
  }
  stats?: {
    total_parsed: number
    new_saved: number
    duplicates_skipped: number
    excluded_entries: number
  }
  password_required?: boolean
  already_imported?: boolean
  parse_warnings?: string[]
  sample_transactions?: any[]
}

export default function ImportPage() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [needsPassword, setNeedsPassword] = useState(false)
  const [source, setSource] = useState('')
  const [result, setResult] = useState<UploadResult | null>(null)
  const [step, setStep] = useState<'select' | 'configure' | 'result'>('select')

  const getFileExt = (f: File) => f.name.split('.').pop()?.toLowerCase() || ''
  const isPDF = (f: File) => getFileExt(f) === 'pdf'
  const formatForFile = (f: File) => FILE_FORMATS.find(fmt => fmt.ext.includes(getFileExt(f)))

  const uploadMutation = useMutation({
    mutationFn: async ({ file, pwd }: { file: File; pwd: string }) => {
      const formData = new FormData()
      formData.append('file', file)
      if (pwd) formData.append('password', pwd)
      if (source) formData.append('source', source)
      const res = await api.post('/statements/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return res.data as UploadResult
    },
    onSuccess: (data) => {
      if (data.password_required) {
        setNeedsPassword(true)
        toast.error('This PDF is password-protected. Enter the password below.')
        return
      }
      setResult(data)
      setStep('result')
      if (data.already_imported) {
        toast.success('Already imported — transaction deduplication applied')
      } else {
        toast.success(`Imported ${data.stats?.new_saved} new transactions!`)
      }
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.detail || 'Upload failed'
      if (msg.toLowerCase().includes('password') || msg.toLowerCase().includes('incorrect')) {
        setNeedsPassword(true)
        setPassword('')
        toast.error('Incorrect password. Please try again.')
      } else {
        toast.error(msg)
      }
    },
  })

  const handleFile = useCallback((file: File, forcedSource?: string) => {
    setSelectedFile(file)
    setNeedsPassword(false)
    setPassword('')
    setResult(null)
    if (forcedSource !== undefined) setSource(forcedSource)
    setStep('configure')
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file) handleFile(file, '')
  }, [handleFile])

  const handleUpload = () => {
    if (!selectedFile) return
    uploadMutation.mutate({ file: selectedFile, pwd: password })
  }

  const reset = () => {
    setSelectedFile(null)
    setPassword('')
    setNeedsPassword(false)
    setResult(null)
    setStep('select')
  }

  const fmt = selectedFile ? formatForFile(selectedFile) : null

  return (
    <div style={{ maxWidth: 720 }}>
      <div className="mb-6">
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>
          Import Statement
        </h1>
        <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
          Upload bank statements — any format, any bank, automatically detected
        </p>
      </div>

      {/* Auto-detect badge */}
      <div className="glass-card" style={{
        padding: '12px 16px', marginBottom: 20,
        borderLeft: '3px solid #6366f1',
        display: 'flex', alignItems: 'center', gap: 12,
      }}>
        <Info size={16} style={{ color: '#818cf8', flexShrink: 0 }} />
        <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
          <strong style={{ color: '#c7d2fe' }}>Auto-detects:</strong> Bank name, Credit Card vs Savings Account,
          Card/Account number, Statement period, Cardholder name, Categories &amp; Merchants
        </div>
      </div>

      {/* Step indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
        {[{ id: 'select', label: '1. Select File' }, { id: 'configure', label: '2. Configure' }, { id: 'result', label: '3. Result' }].map((s, i) => (
          <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              fontSize: '0.75rem', fontWeight: 600, padding: '4px 12px', borderRadius: 20,
              background: step === s.id ? 'rgba(99,102,241,0.25)' : 'rgba(15,23,42,0.5)',
              color: step === s.id ? '#818cf8' : '#475569',
              border: `1px solid ${step === s.id ? 'rgba(99,102,241,0.4)' : 'transparent'}`,
            }}>
              {s.label}
            </div>
            {i < 2 && <ChevronRight size={14} style={{ color: '#334155' }} />}
          </div>
        ))}
      </div>

      {/* STEP 1: Select file */}
      {step === 'select' && (
        <div>
          {/* Drag & drop zone */}
          <div
            className="glass-card"
            onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            style={{
              padding: '48px 32px', textAlign: 'center', cursor: 'pointer',
              border: `2px dashed ${dragOver ? '#6366f1' : 'rgba(99,102,241,0.25)'}`,
              background: dragOver ? 'rgba(99,102,241,0.08)' : undefined,
              transition: 'all 0.2s',
            }}
          >
            <div style={{
              width: 64, height: 64, borderRadius: 16,
              background: 'linear-gradient(135deg, rgba(99,102,241,0.2), rgba(139,92,246,0.2))',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 16px',
            }}>
              <Upload size={28} style={{ color: '#818cf8' }} />
            </div>
            <div style={{ fontWeight: 700, color: 'white', fontSize: '1rem', marginBottom: 8 }}>
              Drop any bank statement here
            </div>
            <div style={{ color: '#64748b', fontSize: '0.875rem' }}>
              or click to browse
            </div>
            <div style={{
              display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginTop: 16
            }}>
              {FILE_FORMATS.map(f => (
                <span key={f.label} className="badge" style={{
                  background: `${f.color}15`, color: f.color, border: `1px solid ${f.color}30`
                }}>
                  {f.icon} {f.label}
                </span>
              ))}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept={ALL_ACCEPT}
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) handleFile(f)
              e.target.value = ''
            }}
          />

          {/* Format cards */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 16 }}>
            {FILE_FORMATS.map(f => (
              <div
                key={f.label}
                className="glass-card"
                style={{ padding: 14, cursor: 'pointer' }}
                onClick={() => {
                  const el = document.createElement('input')
                  el.type = 'file'
                  el.accept = f.accept
                  el.onchange = (ev) => {
                    const file = (ev.target as HTMLInputElement).files?.[0]
                    if (file) handleFile(file, (f as any).source || '')
                  }
                  el.click()
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: 8,
                    background: `${f.color}15`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '1.2rem',
                  }}>
                    {f.icon}
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, color: 'white', fontSize: '0.85rem' }}>
                      {f.label}
                      {f.supportsPassword && (
                        <Lock size={10} style={{ marginLeft: 6, color: '#f59e0b', display: 'inline' }} />
                      )}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{f.desc}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 2: Configure & Upload */}
      {step === 'configure' && selectedFile && (
        <div className="glass-card" style={{ padding: 28 }}>
          {/* File info */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
            background: 'rgba(15,23,42,0.5)', borderRadius: 10, marginBottom: 20,
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: 10,
              background: `${fmt?.color || '#6366f1'}20`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.4rem', flexShrink: 0,
            }}>
              {fmt?.icon || '📄'}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="truncate" style={{ fontWeight: 600, color: 'white', fontSize: '0.9rem' }}>
                {selectedFile.name}
              </div>
              <div style={{ color: '#64748b', fontSize: '0.75rem', marginTop: 2 }}>
                {(selectedFile.size / 1024).toFixed(1)} KB · {fmt?.label}
              </div>
            </div>
            <button
              className="btn btn-ghost"
              style={{ padding: '6px 10px', fontSize: '0.75rem' }}
              onClick={reset}
            >
              Change
            </button>
          </div>

          {/* Google Pay info banner */}
          {source === 'gpay' && (
            <div style={{
              marginBottom: 16, padding: '10px 14px',
              background: 'rgba(52,211,153,0.1)', borderRadius: 8,
              border: '1px solid rgba(52,211,153,0.3)',
              display: 'flex', alignItems: 'center', gap: 8,
              fontSize: '0.8rem', color: '#6ee7b7',
            }}>
              🟢 <strong style={{ color: '#34d399' }}>Google Pay PDF detected</strong> — No password required. Just upload and we'll parse your transaction history.
            </div>
          )}

          {/* Password field — only for PDFs that are NOT Google Pay */}
          {isPDF(selectedFile) && source !== 'gpay' && (
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Lock size={13} style={{ color: '#f59e0b' }} />
                PDF Password
                <span style={{ color: '#475569', fontWeight: 400 }}>(if encrypted)</span>
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Enter password to unlock PDF"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleUpload()}
                  style={{
                    paddingRight: 44,
                    borderColor: needsPassword ? '#f43f5e' : undefined,
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  style={{
                    position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', cursor: 'pointer', color: '#64748b',
                    display: 'flex', alignItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              {needsPassword && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, color: '#f43f5e', fontSize: '0.78rem' }}>
                  <AlertCircle size={12} /> Incorrect or missing password. Please try again.
                </div>
              )}
              <div style={{ fontSize: '0.72rem', color: '#475569', marginTop: 6 }}>
                💡 Most Indian bank PDFs use Date of Birth (DDMMYYYY) or a combination of name + DOB as password
              </div>
            </div>
          )}

          {/* Optional label */}
          <div style={{ marginBottom: 24 }}>
            <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>
              Label <span style={{ color: '#475569', fontWeight: 400 }}>(optional)</span>
            </label>
            <input
              className="input"
              placeholder="e.g. ICICI CC July, HDFC Savings"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="btn btn-primary"
              style={{ flex: 1, padding: 14 }}
              onClick={handleUpload}
              disabled={uploadMutation.isPending}
            >
              {uploadMutation.isPending
                ? <><Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> Processing...</>
                : <><Upload size={16} /> Upload &amp; Parse Statement</>}
            </button>
            <button className="btn btn-ghost" onClick={reset}>Cancel</button>
          </div>
        </div>
      )}

      {/* STEP 3: Result */}
      {step === 'result' && result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Detected Instrument Card */}
          {result.detected_instrument && (
            <div className="glass-card" style={{
              padding: 24,
              borderLeft: `4px solid ${result.detected_instrument.instrument_type === 'CREDIT_CARD' ? '#f43f5e' : '#10b981'}`,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div style={{
                  width: 48, height: 48, borderRadius: 12,
                  background: result.detected_instrument.instrument_type === 'CREDIT_CARD'
                    ? 'rgba(244,63,94,0.15)' : 'rgba(16,185,129,0.15)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '1.4rem',
                }}>
                  {result.detected_instrument.instrument_type === 'CREDIT_CARD' ? '💳' : '🏦'}
                </div>
                <div>
                  <div style={{ fontWeight: 700, color: 'white', fontSize: '1rem' }}>
                    {result.detected_instrument.bank_name}
                  </div>
                  <div style={{ color: '#64748b', fontSize: '0.8rem' }}>
                    {result.detected_instrument.instrument_type === 'CREDIT_CARD' ? 'Credit Card' : 'Savings Account'}
                    {result.detected_instrument.account_last4 && ` ••${result.detected_instrument.account_last4}`}
                  </div>
                </div>
                <div style={{ marginLeft: 'auto', textAlign: 'right' }}>
                  <div style={{ fontSize: '0.7rem', color: '#475569', marginBottom: 4 }}>Detection confidence</div>
                  <div style={{
                    fontWeight: 700, fontSize: '1.1rem',
                    color: result.detected_instrument.detection_confidence > 0.7 ? '#10b981' : '#f59e0b',
                  }}>
                    {Math.round(result.detected_instrument.detection_confidence * 100)}%
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {[
                  ['Card / Account', result.detected_instrument.masked_number || `••${result.detected_instrument.account_last4}` || '—'],
                  ['Holder Name', result.detected_instrument.cardholder_name || '—'],
                  ['Period From', result.detected_instrument.statement_from || '—'],
                  ['Period To', result.detected_instrument.statement_to || '—'],
                  ...(result.detected_instrument.credit_limit ? [['Credit Limit', `₹${parseFloat(result.detected_instrument.credit_limit).toLocaleString('en-IN')}`]] : []),
                ].map(([k, v]) => (
                  <div key={k} style={{ padding: '10px 12px', background: 'rgba(15,23,42,0.4)', borderRadius: 8 }}>
                    <div style={{ fontSize: '0.7rem', color: '#475569', marginBottom: 3 }}>{k}</div>
                    <div style={{ fontSize: '0.875rem', color: '#e2e8f0', fontWeight: 500 }}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Stats */}
          {result.stats && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              {[
                { label: 'Total Parsed', value: result.stats.total_parsed, color: '#818cf8' },
                { label: 'New Saved', value: result.stats.new_saved, color: '#10b981' },
                { label: 'Duplicates', value: result.stats.duplicates_skipped, color: '#f59e0b' },
                { label: 'Excluded', value: result.stats.excluded_entries, color: '#64748b' },
              ].map(s => (
                <div key={s.label} className="glass-card" style={{ padding: '14px 16px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: s.color }}>{s.value}</div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 4 }}>{s.label}</div>
                </div>
              ))}
            </div>
          )}

          {/* Success notice */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px',
            background: 'rgba(16,185,129,0.1)', borderRadius: 10,
            border: '1px solid rgba(16,185,129,0.2)',
          }}>
            <CheckCircle size={18} style={{ color: '#10b981', flexShrink: 0 }} />
            <div style={{ fontSize: '0.875rem', color: '#a7f3d0' }}>
              {result.already_imported
                ? 'This file was already imported. Transaction deduplication was applied.'
                : `Successfully imported ${result.stats?.new_saved} new transactions. They're now visible in Transactions and Dashboard.`}
            </div>
          </div>

          {/* Warnings */}
          {result.parse_warnings && result.parse_warnings.length > 0 && (
            <div style={{ padding: '12px 16px', background: 'rgba(245,158,11,0.1)', borderRadius: 10, border: '1px solid rgba(245,158,11,0.2)' }}>
              {result.parse_warnings.map((w, i) => (
                <div key={i} style={{ fontSize: '0.78rem', color: '#fcd34d' }}>⚠️ {w}</div>
              ))}
            </div>
          )}

          {/* Sample transactions */}
          {result.sample_transactions && result.sample_transactions.length > 0 && (
            <div className="glass-card" style={{ padding: 20 }}>
              <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: '#94a3b8', marginBottom: 12 }}>
                Sample Transactions
              </h3>
              {result.sample_transactions.map((t: any, i: number) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0',
                  borderBottom: i < result.sample_transactions!.length - 1 ? '1px solid rgba(100,116,139,0.1)' : 'none',
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 8,
                    background: t.is_debit ? 'rgba(244,63,94,0.15)' : 'rgba(16,185,129,0.15)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.75rem', fontWeight: 700,
                    color: t.is_debit ? '#f43f5e' : '#10b981',
                    flexShrink: 0,
                  }}>
                    {t.is_debit ? '↑' : '↓'}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="truncate" style={{ fontWeight: 500, color: '#e2e8f0', fontSize: '0.85rem' }}>{t.merchant}</div>
                    <div style={{ fontSize: '0.72rem', color: '#475569' }}>{t.date} · {t.category}</div>
                  </div>
                  <div style={{
                    fontWeight: 700, fontSize: '0.9rem',
                    color: t.is_debit ? '#f43f5e' : '#10b981',
                    flexShrink: 0,
                  }}>
                    {t.is_debit ? '-' : '+'}₹{t.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-primary" onClick={reset}>Import Another</button>
            <a href="/transactions" className="btn btn-ghost">View Transactions →</a>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
