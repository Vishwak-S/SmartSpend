import { useAuth } from '../hooks/useAuth'
import { useNavigate } from 'react-router-dom'
import { Settings, User, Shield, Trash2, LogOut } from 'lucide-react'
import toast from 'react-hot-toast'

export default function SettingsPage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
    toast.success('Logged out')
  }

  return (
    <div style={{ maxWidth: 640 }}>
      <div className="mb-6">
        <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>Settings</h1>
        <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>Manage your account and preferences</p>
      </div>

      {/* Profile */}
      <div className="glass-card" style={{ padding: 24, marginBottom: 16 }}>
        <div className="flex items-center gap-3 mb-4">
          <User size={18} style={{ color: '#818cf8' }} />
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', margin: 0 }}>Profile</h2>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '16px', background: 'rgba(15,23,42,0.5)', borderRadius: 10 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 14,
            background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '1.5rem', fontWeight: 800, color: 'white',
          }}>
            {user?.full_name?.[0]?.toUpperCase()}
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'white', fontSize: '1rem' }}>{user?.full_name}</div>
            <div style={{ color: '#64748b', fontSize: '0.875rem' }}>{user?.email}</div>
          </div>
        </div>
      </div>

      {/* Security */}
      <div className="glass-card" style={{ padding: 24, marginBottom: 16 }}>
        <div className="flex items-center gap-3 mb-4">
          <Shield size={18} style={{ color: '#10b981' }} />
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', margin: 0 }}>Security & Privacy</h2>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[
            '✅ Account numbers are masked — only last 4 digits stored',
            '✅ No bank passwords ever stored',
            '✅ Data never uploaded to external AI services',
            '✅ All transactions scoped to your account only',
            '✅ JWT-based session with automatic expiry',
          ].map(item => (
            <div key={item} style={{ fontSize: '0.875rem', color: '#94a3b8', padding: '8px 12px', background: 'rgba(15,23,42,0.4)', borderRadius: 8 }}>
              {item}
            </div>
          ))}
        </div>
      </div>

      {/* App info */}
      <div className="glass-card" style={{ padding: 24, marginBottom: 16 }}>
        <div className="flex items-center gap-3 mb-4">
          <Settings size={18} style={{ color: '#818cf8' }} />
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'white', margin: 0 }}>App Info</h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          {[
            ['App', 'SmartSpend'],
            ['Version', '1.0.0'],
            ['Stack', 'React + FastAPI + PostgreSQL'],
            ['Architecture', 'API-driven, Privacy-conscious'],
          ].map(([k, v]) => (
            <div key={k} style={{ padding: '10px 12px', background: 'rgba(15,23,42,0.4)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 3 }}>{k}</div>
              <div style={{ fontSize: '0.85rem', color: '#e2e8f0', fontWeight: 500 }}>{v}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Danger zone */}
      <div className="glass-card" style={{ padding: 24, borderColor: 'rgba(244,63,94,0.2)' }}>
        <h2 style={{ fontSize: '1rem', fontWeight: 700, color: '#f43f5e', margin: '0 0 16px' }}>Danger Zone</h2>
        <div style={{ display: 'flex', gap: 12 }}>
          <button className="btn btn-danger" onClick={handleLogout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </div>
    </div>
  )
}
