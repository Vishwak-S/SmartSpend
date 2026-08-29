import { useQuery } from '@tanstack/react-query'
import { analyticsApi } from '../api'
import { useState } from 'react'
import {
  TrendingUp, TrendingDown, CreditCard, AlertCircle,
  BarChart3, Activity, RefreshCw, ArrowRight
} from 'lucide-react'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, Legend
} from 'recharts'
import { formatCurrency, getMonthName, CHART_COLORS, MONTH_NAMES } from '../utils'
import { Link } from 'react-router-dom'

const currentDate = new Date()

export default function DashboardPage() {
  const [year, setYear] = useState(currentDate.getFullYear())
  const [month, setMonth] = useState(currentDate.getMonth() + 1)

  const { data: overview, isLoading, refetch } = useQuery({
    queryKey: ['analytics-overview', year, month],
    queryFn: () => analyticsApi.overview({ year, month }),
    staleTime: 30_000,
  })

  const { data: trendData } = useQuery({
    queryKey: ['monthly-trend'],
    queryFn: () => analyticsApi.monthly({ months: 12 }),
    staleTime: 60_000,
  })

  const trend = trendData?.trend?.map(t => ({
    name: `${getMonthName(t.month)} ${t.year}`,
    spending: t.total,
    count: t.count,
  })) || []

  const isUp = (overview?.change_pct ?? 0) > 0

  return (
    <div style={{ maxWidth: 1400 }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>
            Dashboard
          </h1>
          <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>
            Financial overview and spending analytics
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => refetch()} className="btn btn-ghost" style={{ padding: '8px 12px' }}>
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {/* Month Picker */}
      <MonthPicker year={year} month={month} onChange={(y, m) => { setYear(y); setMonth(m) }} />

      {/* Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, margin: '24px 0' }}>
        <StatCard
          title="This Month Spending"
          value={isLoading ? null : formatCurrency(overview?.current_spending ?? 0)}
          icon={<BarChart3 size={20} />}
          color="#6366f1"
          loading={isLoading}
          sub={
            overview && (
              <span style={{ color: isUp ? '#f43f5e' : '#10b981', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8rem' }}>
                {isUp ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                {Math.abs(overview.change_pct)}% vs last month
              </span>
            )
          }
        />
        <StatCard
          title="Transactions"
          value={isLoading ? null : String(overview?.transaction_count ?? 0)}
          icon={<Activity size={20} />}
          color="#06b6d4"
          loading={isLoading}
        />
        <StatCard
          title="Needs Review"
          value={isLoading ? null : String(overview?.review_count ?? 0)}
          icon={<AlertCircle size={20} />}
          color="#f59e0b"
          loading={isLoading}
          link="/review-queue"
        />
        <StatCard
          title="Unclassified Accounts"
          value={isLoading ? null : String(overview?.unclassified_count ?? 0)}
          icon={<CreditCard size={20} />}
          color="#f43f5e"
          loading={isLoading}
          link="/accounts"
        />
      </div>

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, marginBottom: 20 }}>
        {/* Spending Trend */}
        <div className="glass-card" style={{ padding: 24 }}>
          <div className="flex items-center justify-between mb-6">
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', margin: 0 }}>Spending Trend</h2>
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Last 12 months</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={trend}>
              <defs>
                <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.15)" />
              <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                formatter={(v: any) => [formatCurrency(v), 'Spending']}
              />
              <Area type="monotone" dataKey="spending" stroke="#6366f1" strokeWidth={2} fill="url(#spendGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Category Distribution */}
        <div className="glass-card" style={{ padding: 24 }}>
          <div className="flex items-center justify-between mb-6">
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', margin: 0 }}>Top Categories</h2>
            <Link to="/insights" style={{ fontSize: '0.75rem', color: '#818cf8', display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}>
              View all <ArrowRight size={12} />
            </Link>
          </div>
          {overview?.top_categories && overview.top_categories.length > 0 ? (
            <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
              <ResponsiveContainer width={160} height={160}>
                <PieChart>
                  <Pie
                    data={overview.top_categories}
                    dataKey="total"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={70}
                    strokeWidth={2}
                    stroke="#0f172a"
                  >
                    {overview.top_categories.map((cat, i) => (
                      <Cell key={i} fill={cat.color || CHART_COLORS[i]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                    formatter={(v: any) => [formatCurrency(v)]}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {overview.top_categories.map((cat, i) => (
                  <div key={i} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: cat.color || CHART_COLORS[i] }} />
                      <span style={{ fontSize: '0.8rem', color: '#cbd5e1' }}>{cat.icon} {cat.name}</span>
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#e2e8f0' }}>
                      {formatCurrency(cat.total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <EmptyState text="No spending data yet" />
          )}
        </div>
      </div>

      {/* Account Contributions */}
      {overview?.account_contributions && overview.account_contributions.length > 0 && (
        <div className="glass-card" style={{ padding: 24, marginBottom: 20 }}>
          <div className="flex items-center justify-between mb-6">
            <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', margin: 0 }}>Account & Card Contributions</h2>
            <Link to="/accounts" style={{ fontSize: '0.75rem', color: '#818cf8', display: 'flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}>
              Manage <ArrowRight size={12} />
            </Link>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={overview.account_contributions} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.15)" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`} />
              <YAxis type="category" dataKey="display_name" tick={{ fill: '#cbd5e1', fontSize: 12 }} axisLine={false} tickLine={false} width={120} />
              <Tooltip
                contentStyle={{ background: '#1e293b', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: '#e2e8f0' }}
                formatter={(v: any) => [formatCurrency(v), 'Spending']}
              />
              <Bar dataKey="total" radius={[0, 6, 6, 0]}>
                {overview.account_contributions.map((acc, i) => (
                  <Cell key={i} fill={acc.color || CHART_COLORS[i]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function StatCard({ title, value, icon, color, loading, sub, link }: any) {
  const content = (
    <div className="glass-card" style={{ padding: 20, transition: 'transform 0.2s', cursor: link ? 'pointer' : 'default' }}>
      <div className="flex items-center justify-between mb-3">
        <div style={{
          width: 36, height: 36, borderRadius: 10,
          background: `${color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', color,
        }}>
          {icon}
        </div>
        {link && <ArrowRight size={14} style={{ color: '#64748b' }} />}
      </div>
      {loading ? (
        <div className="skeleton" style={{ height: 28, width: '60%', marginBottom: 8 }} />
      ) : (
        <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'white', letterSpacing: '-0.02em' }}>
          {value}
        </div>
      )}
      <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>{title}</div>
      {sub && <div style={{ marginTop: 6 }}>{sub}</div>}
    </div>
  )
  return link ? <Link to={link} style={{ textDecoration: 'none' }}>{content}</Link> : content
}

function EmptyState({ text }: { text: string }) {
  return (
    <div style={{ textAlign: 'center', padding: '32px 0', color: '#475569' }}>
      <BarChart3 size={32} style={{ marginBottom: 8, opacity: 0.4 }} />
      <p style={{ margin: 0, fontSize: '0.875rem' }}>{text}</p>
    </div>
  )
}

export function MonthPicker({ year, month, onChange }: {
  year: number; month: number; onChange: (y: number, m: number) => void
}) {
  const now = new Date()
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 12,
      background: 'rgba(30,41,59,0.6)', borderRadius: 12, padding: '8px 12px',
      border: '1px solid rgba(100,116,139,0.2)', overflowX: 'auto',
    }}>
      <select
        value={year}
        onChange={e => onChange(Number(e.target.value), month)}
        style={{
          background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(100,116,139,0.3)',
          borderRadius: 8, color: '#e2e8f0', fontSize: '0.8rem', padding: '4px 8px', cursor: 'pointer',
        }}
      >
        {Array.from({ length: 5 }, (_, i) => now.getFullYear() - i).map(y => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
      <div style={{ display: 'flex', gap: 4 }}>
        {MONTH_NAMES.map((m, i) => (
          <button
            key={m}
            onClick={() => onChange(year, i + 1)}
            style={{
              padding: '4px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
              fontSize: '0.8rem', fontWeight: 500, transition: 'all 0.15s',
              background: month === i + 1 ? 'linear-gradient(135deg, #6366f1, #4f46e5)' : 'none',
              color: month === i + 1 ? 'white' : '#94a3b8',
              boxShadow: month === i + 1 ? '0 2px 8px rgba(99,102,241,0.3)' : 'none',
            }}
          >
            {m}
          </button>
        ))}
      </div>
    </div>
  )
}
