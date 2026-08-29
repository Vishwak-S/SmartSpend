import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { categoriesApi } from '../api'
import { Plus, Edit2, X, Check, Eye, EyeOff } from 'lucide-react'
import toast from 'react-hot-toast'

const COLORS = ['#6366f1','#8b5cf6','#06b6d4','#10b981','#f59e0b','#f43f5e','#ec4899','#84cc16','#0ea5e9','#a855f7','#64748b','#78716c']
const ICONS = ['🍔','🛒','🛍️','👗','📱','✈️','⛽','🚗','🎬','📄','💡','🏠','📚','🏥','📺','🍽️','💅','🛡️','📈','💵','↔️','📦','💰','🎮','🏋️','🌐']

export default function CategoriesPage() {
  const [showAdd, setShowAdd] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState({ name: '', icon: '📦', color: '#6366f1' })
  const qc = useQueryClient()

  const { data: categories, isLoading } = useQuery({
    queryKey: ['categories'],
    queryFn: categoriesApi.list,
  })

  const createMutation = useMutation({
    mutationFn: categoriesApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['categories'] }); setShowAdd(false); toast.success('Category added!') },
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => categoriesApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['categories'] }); setEditingId(null); toast.success('Updated!') },
  })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'white', margin: 0 }}>Categories</h1>
          <p style={{ color: '#64748b', fontSize: '0.875rem', marginTop: 4 }}>Manage spending categories</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowAdd(true)}>
          <Plus size={14} /> New Category
        </button>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="glass-card" style={{ padding: 20, marginBottom: 20 }}>
          <div className="flex items-center justify-between mb-4">
            <h3 style={{ color: 'white', fontWeight: 700, margin: 0 }}>New Category</h3>
            <button onClick={() => setShowAdd(false)} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer' }}><X size={16} /></button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 12, alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Name</label>
              <input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Category name" />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', color: '#94a3b8', display: 'block', marginBottom: 6 }}>Icon</label>
              <select className="input" value={form.icon} onChange={e => setForm({ ...form, icon: e.target.value })} style={{ width: 80 }}>
                {ICONS.map(i => <option key={i} value={i}>{i}</option>)}
              </select>
            </div>
            <button className="btn btn-primary" onClick={() => createMutation.mutate(form)} disabled={!form.name}>
              <Check size={14} /> Add
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {COLORS.map(c => (
              <button key={c} onClick={() => setForm({ ...form, color: c })}
                style={{ width: 24, height: 24, borderRadius: '50%', background: c, border: form.color === c ? '3px solid white' : '2px solid transparent', cursor: 'pointer' }} />
            ))}
          </div>
        </div>
      )}

      {/* Categories grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
        {isLoading ? (
          Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="glass-card" style={{ padding: 16 }}>
              <div className="skeleton" style={{ height: 40, width: 40, borderRadius: 10, marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 16, width: '60%' }} />
            </div>
          ))
        ) : (
          categories?.map(cat => (
            <div key={cat.id} className="glass-card" style={{
              padding: 16,
              opacity: cat.is_active ? 1 : 0.5,
              borderLeft: `3px solid ${cat.color}`,
            }}>
              {editingId === cat.id ? (
                <EditCategoryForm
                  cat={cat}
                  onSave={(data: any) => updateMutation.mutate({ id: cat.id, data })}
                  onCancel={() => setEditingId(null)}
                />
              ) : (
                <>
                  <div className="flex items-center justify-between mb-3">
                    <div style={{
                      width: 40, height: 40, borderRadius: 10, background: `${cat.color}20`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.2rem',
                    }}>
                      {cat.icon}
                    </div>
                    <div className="flex gap-1">
                      <button className="btn btn-ghost" style={{ padding: '4px 8px' }} onClick={() => setEditingId(cat.id)}>
                        <Edit2 size={12} />
                      </button>
                      <button
                        className="btn btn-ghost"
                        style={{ padding: '4px 8px', color: cat.is_active ? '#64748b' : '#10b981' }}
                        onClick={() => updateMutation.mutate({ id: cat.id, data: { is_active: !cat.is_active } })}
                        title={cat.is_active ? 'Deactivate' : 'Activate'}
                      >
                        {cat.is_active ? <EyeOff size={12} /> : <Eye size={12} />}
                      </button>
                    </div>
                  </div>
                  <div style={{ fontWeight: 600, color: 'white', fontSize: '0.9rem' }}>{cat.name}</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 4 }}>
                    {cat.transaction_count} transactions
                    {cat.is_default && <span style={{ marginLeft: 6, color: '#6366f1' }}>· Default</span>}
                  </div>
                </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}

function EditCategoryForm({ cat, onSave, onCancel }: any) {
  const [name, setName] = useState(cat.name)
  const [icon, setIcon] = useState(cat.icon)
  return (
    <div>
      <input className="input" value={name} onChange={e => setName(e.target.value)} style={{ marginBottom: 8 }} />
      <select className="input" value={icon} onChange={e => setIcon(e.target.value)} style={{ marginBottom: 8 }}>
        {['🍔','🛒','🛍️','👗','📱','✈️','⛽','🚗','🎬','📄','💡','🏠','📚','🏥','📺','🍽️','💅','🛡️','📈','💵','↔️','📦'].map(i => <option key={i} value={i}>{i}</option>)}
      </select>
      <div className="flex gap-2">
        <button className="btn btn-primary" style={{ flex: 1, padding: '6px' }} onClick={() => onSave({ name, icon })}><Check size={12} /></button>
        <button className="btn btn-ghost" style={{ flex: 1, padding: '6px' }} onClick={onCancel}><X size={12} /></button>
      </div>
    </div>
  )
}
