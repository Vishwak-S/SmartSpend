import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { analyticsApi } from '../api'
import {
  LineChart, Line, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, Legend
} from 'recharts'
import { formatCurrency, getMonthName, CHART_COLORS } from '../utils'
import { MonthPicker } from './DashboardPage'
import { Link } from 'react-router-dom'
import { ExternalLink } from 'lucide-react'

const now = new Date()

export default function InsightsPage() {
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)

  const { data: overview } = useQuery({
    queryKey: ['analytics-overview', year, month],
    queryFn: () => analyticsApi.overview({ year, month }),
  })

  const { data: trendData } = useQuery({
    queryKey: ['monthly-trend'],
    queryFn: () => analyticsApi.monthly({ months: 12 }),
  })

  const { data: catData } = useQuery({
    queryKey: ['analytics-categories', year, month],
    queryFn: () => analyticsApi.categories({ year, month }),
  })

  const { data: payData } = useQuery({
    queryKey: ['analytics-payment-modes', year, month],
    queryFn: () => analyticsApi.paymentModes({ year, month }),
  })

  const trend = trendData?.trend?.map((t: any) => ({
    name: `${getMonthName(t.month)} ${t.year}`,
    spending: t.total,
    count: t.count,
  })) || []

  const categories = catData?.categories || []
  const payModes = payData?.payment_modes || []
  const accounts = overview?.account_contributions || []

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>Insights</h1>
          <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>Deep-dive into your spending patterns</p>
        </div>
        <Link to="/export" className="btn btn-ghost" style={{ textDecoration: 'none' }}>
          <ExternalLink size={14} /> Export
        </Link>
      </div>

      <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m) }} />

      {/* Summary row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14, margin: '20px 0' }}>
        <div className="glass-card" style={{ padding: 16, textAlign: 'center' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 6 }}>Total Spending</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#f43f5e' }}>
            {formatCurrency(overview?.current_spending || 0)}
          </div>
        </div>
        <div className="glass-card" style={{ padding: 16, textAlign: 'center' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 6 }}>Transactions</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#06b6d4' }}>
            {overview?.transaction_count || 0}
          </div>
        </div>
        <div className="glass-card" style={{ padding: 16, textAlign: 'center' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: 6 }}>vs Last Month</div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: (overview?.change_pct || 0) > 0 ? '#f43f5e' : '#10b981' }}>
            {(overview?.change_pct || 0) > 0 ? '+' : ''}{overview?.change_pct?.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Spending Trend */}
      <div className="glass-card" style={{ padding: 24, marginBottom: 16 }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', marginBottom: 16 }}>Monthly Spending Trend</h2>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={trend}>
            <defs>
              <linearGradient id="insGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.15)" />
            <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
              tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
            <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
              formatter={(v: any) => [formatCurrency(v), 'Spending']} />
            <Area type="monotone" dataKey="spending" stroke="#6366f1" strokeWidth={2.5} fill="url(#insGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* 2-column charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
        {/* Category Pie */}
        <div className="glass-card" style={{ padding: 24 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', marginBottom: 16 }}>Category Distribution</h2>
          {categories.length > 0 ? (
            <div>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={categories} dataKey="total" nameKey="name"
                    cx="50%" cy="50%" innerRadius={50} outerRadius={85}
                    strokeWidth={2} stroke="#0f172a">
                    {categories.map((c: any, i: number) => <Cell key={i} fill={c.color || CHART_COLORS[i]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                    formatter={(v: any) => [formatCurrency(v)]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
                {categories.slice(0, 6).map((c: any, i: number) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: c.color || CHART_COLORS[i] }} />
                      <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{c.icon} {c.name}</span>
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#e2e8f0' }}>{formatCurrency(c.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#475569' }}>No spending data</div>
          )}
        </div>

        {/* Payment Mode */}
        <div className="glass-card" style={{ padding: 24 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', marginBottom: 16 }}>Spend by Payment Mode</h2>
          {payModes.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={payModes} dataKey="total" nameKey="channel"
                    cx="50%" cy="50%" innerRadius={50} outerRadius={85}
                    strokeWidth={2} stroke="#0f172a">
                    {payModes.map((_: any, i: number) => <Cell key={i} fill={CHART_COLORS[i]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                    formatter={(v: any) => [formatCurrency(v)]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12 }}>
                {payModes.map((m: any, i: number) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: CHART_COLORS[i] }} />
                      <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{m.channel}</span>
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#e2e8f0' }}>{formatCurrency(m.total)}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#475569' }}>No data for this period</div>
          )}
        </div>
      </div>

      {/* Account contributions */}
      {accounts.length > 0 && (
        <div className="glass-card" style={{ padding: 24 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', marginBottom: 16 }}>Account/Card Contributions</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={accounts} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.15)" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
              <YAxis type="category" dataKey="display_name" tick={{ fill: '#cbd5e1', fontSize: 12 }} axisLine={false} tickLine={false} width={130} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                formatter={(v: any) => [formatCurrency(v), 'Spending']} />
              <Bar dataKey="total" radius={[0, 6, 6, 0]}>
                {accounts.map((a: any, i: number) => <Cell key={i} fill={a.color || CHART_COLORS[i]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
