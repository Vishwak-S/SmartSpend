import { useState } from 'react'
import { smsApi } from '../api'
import { MessageSquare, Send, CheckCircle, AlertTriangle, RefreshCw, Info } from 'lucide-react'
import { formatCurrency, txTypeLabels, channelLabels } from '../utils'
import toast from 'react-hot-toast'

const SAMPLE_SMS = `HDFC Bank: INR 1,250.00 debited from your a/c XXXXXX1234 to Amazon on 25-08-26. UPI Ref: 123456789012. Avail bal: INR 45,000.00`

export default function PasteSmsPage() {
  const [smsText, setSmsText] = useState('')
  const [sender, setSender] = useState('')
  const [parsedData, setParsedData] = useState<any>(null)
  const [isParsing, setIsParsing] = useState(false)
  const [isImporting, setIsImporting] = useState(false)
  const [importResult, setImportResult] = useState<any>(null)
  const [bulkMode, setBulkMode] = useState(false)
  const [bulkTexts, setBulkTexts] = useState('')

  const handleParse = async () => {
    if (!smsText.trim()) return
    setIsParsing(true)
    try {
      const result = await smsApi.parse({ text: smsText, sender })
      setParsedData(result)
    } catch (err) {
      toast.error('Failed to parse SMS')
    } finally {
      setIsParsing(false)
    }
  }

  const handleImport = async () => {
    if (!smsText.trim()) return
    setIsImporting(true)
    try {
      const result = await smsApi.import({ text: smsText, sender })
      setImportResult(result)
      if (result.success && !result.duplicate) {
        toast.success('Transaction imported!')
        setSmsText('')
        setSender('')
        setParsedData(null)
      } else if (result.duplicate) {
        toast('Duplicate detected — already imported', { icon: 'ℹ️' })
      }
    } catch (err) {
      toast.error('Import failed')
    } finally {
      setIsImporting(false)
    }
  }

  const confidenceColor = (c: number) => c >= 0.9 ? '#10b981' : c >= 0.6 ? '#f59e0b' : '#f43f5e'
  const confidenceLabel = (c: number) => c >= 0.9 ? 'High Confidence' : c >= 0.6 ? 'Medium Confidence' : 'Low Confidence'

  return (
    <div style={{ maxWidth: 900 }}>
      <div className="mb-6">
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>Paste SMS</h1>
        <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
          Paste a bank or UPI transaction SMS to parse and import it
        </p>
      </div>

      {/* Pipeline visualization */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24,
        background: 'rgba(30,41,59,0.6)', padding: '12px 16px', borderRadius: 10,
        border: '1px solid rgba(100,116,139,0.2)', overflowX: 'auto',
      }}>
        {['Paste SMS', 'Normalize', 'Detect Bank', 'Extract Fields', 'Classify', 'Dup Check', 'Review', 'Save'].map((step, i) => (
          <div key={step} style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
            <div style={{
              padding: '4px 10px', borderRadius: 6,
              background: i === 0 ? 'rgba(99,102,241,0.3)' : 'rgba(30,41,59,0.8)',
              color: i === 0 ? '#818cf8' : '#64748b',
              fontSize: '0.75rem', fontWeight: 500,
              border: `1px solid ${i === 0 ? 'rgba(99,102,241,0.4)' : 'rgba(100,116,139,0.2)'}`,
            }}>
              {step}
            </div>
            {i < 7 && <span style={{ color: '#334155', fontSize: '0.8rem' }}>→</span>}
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        {/* Input */}
        <div>
          <div className="glass-card" style={{ padding: 24 }}>
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare size={18} style={{ color: '#818cf8' }} />
              <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', margin: 0 }}>SMS Text</h2>
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                Sender (optional)
              </label>
              <input
                className="input"
                value={sender}
                onChange={e => setSender(e.target.value)}
                placeholder="e.g., HDFCBK, AM-ICICI"
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>
                SMS Message *
              </label>
              <textarea
                className="input"
                style={{ resize: 'vertical', minHeight: 140, fontFamily: 'monospace', fontSize: '0.8rem' }}
                value={smsText}
                onChange={e => { setSmsText(e.target.value); setParsedData(null); setImportResult(null) }}
                placeholder="Paste your bank SMS here..."
              />
            </div>

            {/* Sample SMS button */}
            <button
              className="btn btn-ghost"
              style={{ width: '100%', marginBottom: 12, fontSize: '0.8rem' }}
              onClick={() => setSmsText(SAMPLE_SMS)}
            >
              <Info size={12} /> Load Sample SMS
            </button>

            <div className="flex gap-3">
              <button
                className="btn btn-ghost"
                style={{ flex: 1 }}
                onClick={handleParse}
                disabled={isParsing || !smsText.trim()}
              >
                {isParsing ? <><RefreshCw size={14} className="animate-spin" /> Parsing...</> : 'Preview Parse'}
              </button>
              <button
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={handleImport}
                disabled={isImporting || !smsText.trim()}
              >
                {isImporting ? <><RefreshCw size={14} /> Importing...</> : <><Send size={14} /> Import</>}
              </button>
            </div>
          </div>
        </div>

        {/* Result */}
        <div>
          {/* Import result */}
          {importResult && (
            <div className="glass-card" style={{ padding: 20, marginBottom: 16,
              borderLeft: `3px solid ${importResult.success && !importResult.duplicate ? '#10b981' : importResult.duplicate ? '#6366f1' : '#f59e0b'}` }}>
              <div className="flex items-center gap-2 mb-2">
                {importResult.success && !importResult.duplicate
                  ? <CheckCircle size={16} style={{ color: '#10b981' }} />
                  : <AlertTriangle size={16} style={{ color: '#f59e0b' }} />}
                <span style={{ fontWeight: 600, color: 'white', fontSize: '0.875rem' }}>
                  {importResult.message}
                </span>
              </div>
              {importResult.probable_duplicate && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                  {['Skip', 'Import as New'].map(action => (
                    <button key={action} className="btn btn-ghost" style={{ fontSize: '0.75rem', padding: '6px 12px' }}>
                      {action}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Parsed preview */}
          {parsedData && (
            <div className="glass-card" style={{ padding: 20 }}>
              <div className="flex items-center justify-between mb-4">
                <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'white', margin: 0 }}>Parsed Fields</h3>
                <span style={{
                  padding: '3px 10px', borderRadius: 9999, fontSize: '0.75rem', fontWeight: 600,
                  background: `${confidenceColor(parsedData.confidence)}20`,
                  color: confidenceColor(parsedData.confidence),
                }}>
                  {(parsedData.confidence * 100).toFixed(0)}% — {confidenceLabel(parsedData.confidence)}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  ['Amount', parsedData.amount ? formatCurrency(parsedData.amount) : null],
                  ['Date', parsedData.transaction_date],
                  ['Merchant', parsedData.merchant],
                  ['Merchant (normalized)', parsedData.merchant_normalized],
                  ['Bank/Provider', parsedData.provider_name],
                  ['Account Last 4', parsedData.last_four_digits],
                  ['Transaction Type', parsedData.transaction_type ? txTypeLabels[parsedData.transaction_type] : null],
                  ['Payment Channel', parsedData.payment_channel ? channelLabels[parsedData.payment_channel] : null],
                  ['Payment App', parsedData.payment_app_hint],
                  ['UPI ID', parsedData.upi_id],
                  ['Reference ID', parsedData.reference_id],
                ].map(([label, value]) => value && (
                  <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 10px', background: 'rgba(15,23,42,0.5)', borderRadius: 6 }}>
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>{label}</span>
                    <span style={{ fontSize: '0.8rem', color: '#e2e8f0', fontWeight: 500, maxWidth: 180, textAlign: 'right' }}>{value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!parsedData && !importResult && (
            <div className="glass-card" style={{ padding: 32, textAlign: 'center', color: '#475569' }}>
              <MessageSquare size={40} style={{ opacity: 0.3, marginBottom: 12 }} />
              <p style={{ margin: 0, fontSize: '0.875rem' }}>Paste an SMS and click "Preview Parse" to see extracted fields</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
