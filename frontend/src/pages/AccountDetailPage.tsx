import { useState } from 'react'
import { useParams, useSearchParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { analyticsApi, transactionsApi } from '../api'
import { ArrowLeft, TrendingUp, Hash, ArrowUpRight } from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar
} from 'recharts'
import { formatCurrency, getMonthName, CHART_COLORS } from '../utils'
import { MonthPicker } from './DashboardPage'
import { formatDate, txTypeLabels, channelLabels } from '../utils'

const now = new Date()

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const [year, setYear] = useState(Number(searchParams.get('year')) || now.getFullYear())
  const [month, setMonth] = useState(Number(searchParams.get('month')) || now.getMonth() + 1)

  const { data, isLoading } = useQuery({
    queryKey: ['account-detail', id, year, month],
    queryFn: () => analyticsApi.accountDetail(Number(id), { year, month }),
    enabled: !!id,
  })

  const { data: txns } = useQuery({
    queryKey: ['transactions-account', id, year, month],
    queryFn: () => transactionsApi.list({ instrument_id: id, year, month, per_page: 10 }),
    enabled: !!id,
  })

  const trend = data?.monthly_trend?.map((t: any) => ({
    name: `${getMonthName(t.month)} ${t.year}`,
    spending: t.total,
  })) || []

  const inst = data?.instrument

  return (
    <div>
      {/* Back */}
      <Link to="/accounts" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#818cf8', textDecoration: 'none', fontSize: '0.875rem', marginBottom: 20 }}>
        <ArrowLeft size={14} /> Back to Accounts
      </Link>

      {/* Header */}
      {isLoading ? (
        <div className="skeleton" style={{ height: 40, width: 300, marginBottom: 24 }} />
      ) : inst && (
        <div className="flex items-center gap-4 mb-6">
          <div style={{
            width: 52, height: 52, borderRadius: 14,
            background: `${inst.color}20`, display: 'flex', alignItems: 'center',
            justifyContent: 'center', fontSize: '1.5rem',
            border: `2px solid ${inst.color}40`,
          }}>
            {inst.instrument_type === 'CREDIT_CARD' ? '💳' : '🏦'}
          </div>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'white', margin: 0 }}>
              {inst.display_name || inst.provider_name}
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 2 }}>
              {inst.provider_name}
              {inst.last_four_digits && ` · ••• ${inst.last_four_digits}`}
              {' · '}{inst.instrument_type === 'CREDIT_CARD' ? 'Credit Card' : 'Savings Account'}
            </p>
          </div>
        </div>
      )}

      <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m) }} />

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 14, margin: '20px 0' }}>
        {[
          { label: 'Total Spending', value: formatCurrency(data?.total_spending || 0), color: '#f43f5e' },
          { label: 'Transactions', value: String(data?.stats?.count || 0), color: '#06b6d4' },
          { label: 'Average', value: formatCurrency(data?.stats?.average || 0), color: '#818cf8' },
          { label: 'Highest', value: formatCurrency(data?.stats?.maximum || 0), color: '#f59e0b' },
        ].map(stat => (
          <div key={stat.label} className="glass-card" style={{ padding: 16 }}>
            <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 6 }}>{stat.label}</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: stat.color }}>{stat.value}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* Trend */}
        <div className="glass-card" style={{ padding: 20 }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'white', marginBottom: 16 }}>Monthly Trend</h3>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={trend}>
              <defs>
                <linearGradient id="aGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={inst?.color || '#6366f1'} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={inst?.color || '#6366f1'} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.15)" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                formatter={(v: any) => [formatCurrency(v), 'Spending']} />
              <Area type="monotone" dataKey="spending" stroke={inst?.color || '#6366f1'} strokeWidth={2} fill="url(#aGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Categories */}
        <div className="glass-card" style={{ padding: 20 }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'white', marginBottom: 16 }}>Categories</h3>
          {data?.categories?.length > 0 ? (
            <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
              <ResponsiveContainer width={120} height={120}>
                <PieChart>
                  <Pie data={data.categories} dataKey="total" cx="50%" cy="50%"
                    innerRadius={30} outerRadius={55} strokeWidth={2} stroke="#0f172a">
                    {data.categories.map((c: any, i: number) => <Cell key={i} fill={c.color || CHART_COLORS[i]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8 }}
                    formatter={(v: any) => [formatCurrency(v)]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {data.categories.slice(0, 5).map((c: any, i: number) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div style={{ width: 6, height: 6, borderRadius: '50%', background: c.color || CHART_COLORS[i] }} />
                      <span style={{ fontSize: '0.75rem', color: '#cbd5e1' }}>{c.icon} {c.name}</span>
                    </div>
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#e2e8f0' }}>{formatCurrency(c.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '32px 0', color: '#475569', fontSize: '0.875rem' }}>No data for this period</div>
          )}
        </div>
      </div>

      {/* Payment modes */}
      {data?.payment_modes?.length > 0 && (
        <div className="glass-card" style={{ padding: 20, marginBottom: 16 }}>
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'white', marginBottom: 16 }}>Payment Modes</h3>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={data.payment_modes}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.15)" />
              <XAxis dataKey="channel" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                formatter={(v: any) => [formatCurrency(v), 'Spending']} />
              <Bar dataKey="total" radius={[4, 4, 0, 0]}>
                {data.payment_modes.map((_: any, i: number) => <Cell key={i} fill={CHART_COLORS[i]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Recent transactions */}
      <div className="glass-card" style={{ padding: 20 }}>
        <div className="flex items-center justify-between mb-4">
          <h3 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'white', margin: 0 }}>Recent Transactions</h3>
          <Link to={`/transactions?instrument_id=${id}&year=${year}&month=${month}`}
            style={{ fontSize: '0.75rem', color: '#818cf8', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 4 }}>
            View all <ArrowUpRight size={12} />
          </Link>
        </div>
        {txns?.items?.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: '#475569', fontSize: '0.875rem' }}>No transactions for this period</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {txns?.items?.map((t: any) => (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 12px', background: 'rgba(15,23,42,0.4)', borderRadius: 8 }}>
                <div>
                  <div style={{ fontWeight: 500, color: '#e2e8f0', fontSize: '0.875rem' }}>{t.merchant || t.description || '—'}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{formatDate(t.transaction_date)} · {channelLabels[t.payment_channel]}</div>
                </div>
                <div style={{ fontWeight: 700, color: t.is_included_in_spending ? '#f43f5e' : '#94a3b8' }}>
                  {formatCurrency(t.amount)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
