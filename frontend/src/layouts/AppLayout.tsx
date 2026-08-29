import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, CreditCard, ListOrdered, PieChart, UploadCloud,
  MessageSquare, History, AlertCircle, Download, Tag, Settings, LogOut,
  Wallet, TrendingUp, Menu, X, ChevronRight
} from 'lucide-react'
import { useState } from 'react'
import { useAuth } from '../hooks/useAuth'

const NAV = [
  { to: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/transactions', icon: ListOrdered, label: 'Transactions' },
  { to: '/accounts', icon: CreditCard, label: 'Accounts & Cards' },
  { to: '/insights', icon: TrendingUp, label: 'Insights' },
  { to: '/categories', icon: Tag, label: 'Categories' },
  { divider: true },
  { to: '/paste-sms', icon: MessageSquare, label: 'Paste SMS' },
  { to: '/import', icon: UploadCloud, label: 'Import Statement' },
  { to: '/import-history', icon: History, label: 'Import History' },
  { to: '/review-queue', icon: AlertCircle, label: 'Review Queue' },
  { to: '/export', icon: Download, label: 'Export Report' },
  { divider: true },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#0f172a' }}>
      {/* Sidebar */}
      <aside
        className={`flex flex-col transition-all duration-300 ease-in-out shrink-0`}
        style={{
          width: sidebarOpen ? '256px' : '64px',
          background: 'rgba(15, 23, 42, 0.98)',
          borderRight: '1px solid rgba(99, 102, 241, 0.12)',
          backdropFilter: 'blur(20px)',
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 p-4 pb-6">
          <div
            className="flex items-center justify-center rounded-xl shrink-0"
            style={{
              width: 36, height: 36,
              background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
              boxShadow: '0 4px 12px rgba(99, 102, 241, 0.4)',
            }}
          >
            <Wallet size={18} color="white" />
          </div>
          {sidebarOpen && (
            <div>
              <div className="font-bold text-white" style={{ fontSize: '1rem', lineHeight: 1.2 }}>
                Smart<span style={{ color: '#818cf8' }}>Spend</span>
              </div>
              <div style={{ fontSize: '0.65rem', color: '#64748b' }}>Finance Analytics</div>
            </div>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="ml-auto"
            style={{ color: '#64748b', padding: 4, borderRadius: 6, border: 'none', background: 'none', cursor: 'pointer' }}
          >
            {sidebarOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto px-2 pb-4" style={{ gap: '2px', display: 'flex', flexDirection: 'column' }}>
          {NAV.map((item, i) => {
            if ('divider' in item) {
              return sidebarOpen ? (
                <div key={i} style={{ height: 1, background: 'rgba(100, 116, 139, 0.15)', margin: '8px 8px' }} />
              ) : <div key={i} style={{ height: 8 }} />
            }
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                title={!sidebarOpen ? item.label : undefined}
                style={!sidebarOpen ? { justifyContent: 'center', padding: '10px' } : {}}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                {sidebarOpen && <span style={{ flex: 1 }}>{item.label}</span>}
              </NavLink>
            )
          })}
        </nav>

        {/* User */}
        <div
          className="p-3 mx-2 mb-3 rounded-xl"
          style={{ background: 'rgba(30, 41, 59, 0.6)', border: '1px solid rgba(100, 116, 139, 0.15)' }}
        >
          {sidebarOpen ? (
            <div className="flex items-center gap-2">
              <div
                className="flex items-center justify-center rounded-full text-white font-bold shrink-0"
                style={{ width: 32, height: 32, background: 'linear-gradient(135deg, #6366f1, #8b5cf6)', fontSize: '0.75rem' }}
              >
                {user?.full_name?.[0]?.toUpperCase() || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="truncate" style={{ fontSize: '0.8rem', fontWeight: 600, color: '#e2e8f0' }}>{user?.full_name}</div>
                <div style={{ fontSize: '0.65rem', color: '#64748b' }} className="truncate">{user?.email}</div>
              </div>
              <button onClick={handleLogout} style={{ color: '#64748b', background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}>
                <LogOut size={14} />
              </button>
            </div>
          ) : (
            <button
              onClick={handleLogout}
              title="Logout"
              style={{ width: '100%', display: 'flex', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: 4 }}
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto" style={{ minWidth: 0 }}>
        <div className="p-6 fade-in">
          {children}
        </div>
      </main>
    </div>
  )
}
