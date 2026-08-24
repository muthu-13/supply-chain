/**
 * ProfilePage — Editable user profile for the customer.
 * Supports: full_name, phone, company updates via PATCH /api/auth/update-profile
 */
import { useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { SectionHeader, LoadingSpinner } from '../../components/shared'
import { useAuth } from '../../context/AuthContext'
import { authAPI } from '../../api'
import { User, Mail, Phone, Building2, Shield, Edit2, Check, X, Calendar } from 'lucide-react'
import { formatDate } from '../../utils/helpers'
import toast from 'react-hot-toast'

export default function ProfilePage() {
  const { user, setUser } = useAuth()
  const [editing, setEditing]   = useState(false)
  const [saving, setSaving]     = useState(false)
  const [form, setForm] = useState({
    full_name: user?.full_name || '',
    phone:     user?.phone     || '',
    company:   user?.company   || '',
  })

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const r = await authAPI.updateProfile(form)
      // Update stored user in context (if setUser is available)
      if (setUser) setUser(r.data)
      else {
        // Fallback: update localStorage token data
        const stored = localStorage.getItem('user')
        if (stored) {
          const u = JSON.parse(stored)
          localStorage.setItem('user', JSON.stringify({ ...u, ...r.data }))
        }
      }
      toast.success('Profile updated successfully!')
      setEditing(false)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    setForm({ full_name: user?.full_name || '', phone: user?.phone || '', company: user?.company || '' })
    setEditing(false)
  }

  const roleColors = {
    admin:    'badge bg-purple-500/20 text-purple-400 ring-1 ring-purple-500/30',
    customer: 'badge bg-brand-500/20 text-brand-400 ring-1 ring-brand-500/30',
  }

  const initials = (user?.full_name || 'U').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()

  return (
    <AppLayout title="My Profile">
      <div className="space-y-6 animate-slide-up max-w-2xl mx-auto">
        <SectionHeader
          title="My Profile"
          subtitle="View and manage your account details."
          action={
            !editing && (
              <button onClick={() => setEditing(true)} className="btn-secondary">
                <Edit2 className="w-4 h-4" /> Edit Profile
              </button>
            )
          }
        />

        {/* Avatar + Role Card */}
        <div className="card p-6 flex items-center gap-5">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-500/40 to-indigo-500/40 border border-brand-500/30 flex items-center justify-center text-2xl font-bold text-white flex-shrink-0">
            {initials}
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">{user?.full_name}</h2>
            <p className="text-sm text-slate-400">{user?.email}</p>
            <div className="flex items-center gap-2 mt-2">
              <span className={roleColors[user?.role] || roleColors.customer}>
                <Shield className="w-3 h-3" /> {user?.role}
              </span>
              <span className={`badge ${user?.is_active ? 'badge-green' : 'badge-red'}`}>
                {user?.is_active ? '● Active' : '○ Inactive'}
              </span>
            </div>
          </div>
        </div>

        {/* Profile Details / Edit Form */}
        <div className="card p-6">
          {!editing ? (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Account Details</h3>
              {[
                { icon: <User className="w-4 h-4 text-brand-400" />,     label: 'Full Name',   value: user?.full_name },
                { icon: <Mail className="w-4 h-4 text-slate-400" />,     label: 'Email',       value: user?.email, note: 'Cannot be changed' },
                { icon: <Phone className="w-4 h-4 text-brand-400" />,    label: 'Phone',       value: user?.phone || '—' },
                { icon: <Building2 className="w-4 h-4 text-brand-400" />,label: 'Company',     value: user?.company || '—' },
                { icon: <Calendar className="w-4 h-4 text-slate-400" />, label: 'Member Since', value: formatDate(user?.created_at) },
              ].map(field => (
                <div key={field.label} className="flex items-start gap-3 py-3 border-b border-surface-border last:border-0">
                  <div className="mt-0.5">{field.icon}</div>
                  <div className="flex-1">
                    <span className="text-xs text-slate-500 uppercase tracking-wider font-medium">{field.label}</span>
                    <p className="text-sm font-medium text-slate-200 mt-0.5">{field.value}</p>
                    {field.note && <p className="text-[10px] text-slate-500 mt-0.5">{field.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <form onSubmit={handleSave} className="space-y-5">
              <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Edit Profile</h3>

              <div>
                <label className="input-label">Full Name</label>
                <input
                  type="text" required className="input"
                  placeholder="Your full name"
                  value={form.full_name}
                  onChange={e => setForm({ ...form, full_name: e.target.value })}
                />
              </div>

              <div>
                <label className="input-label">Email Address</label>
                <input type="email" className="input opacity-50 cursor-not-allowed" value={user?.email} disabled />
                <p className="text-xs text-slate-500 mt-1">Email cannot be changed for security reasons.</p>
              </div>

              <div>
                <label className="input-label">Phone Number</label>
                <input
                  type="tel" className="input"
                  placeholder="+1 234 567 8900"
                  value={form.phone}
                  onChange={e => setForm({ ...form, phone: e.target.value })}
                />
              </div>

              <div>
                <label className="input-label">Company / Organization</label>
                <input
                  type="text" className="input"
                  placeholder="Your company name"
                  value={form.company}
                  onChange={e => setForm({ ...form, company: e.target.value })}
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={handleCancel} className="btn-secondary flex-1" disabled={saving}>
                  <X className="w-4 h-4" /> Cancel
                </button>
                <button type="submit" className="btn-primary flex-1" disabled={saving}>
                  {saving ? <LoadingSpinner size="sm" /> : <><Check className="w-4 h-4" /> Save Changes</>}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Security Card */}
        <div className="card p-6">
          <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider mb-4">Security</h3>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-200">Password</p>
              <p className="text-xs text-slate-500 mt-0.5">Last changed at account creation</p>
            </div>
            <button className="btn-secondary text-xs" disabled title="Contact admin to change password">
              Change Password
            </button>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
