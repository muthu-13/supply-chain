import { useEffect, useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { LoadingSpinner, SectionHeader, EmptyState } from '../../components/shared'
import { customersAPI } from '../../api'
import { Search, Users, UserCheck, UserX, Building2, Mail, Phone, Calendar } from 'lucide-react'
import toast from 'react-hot-toast'
import { formatDate } from '../../utils/helpers'

export default function CustomersPage() {
  const [customers, setCustomers] = useState([])
  const [loading, setLoading]     = useState(true)
  const [search, setSearch]       = useState('')

  const load = () => {
    setLoading(true)
    customersAPI.list({ limit: 200 })
      .then(r => setCustomers(r.data))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [])

  const filtered = customers.filter(c =>
    !search ||
    c.full_name.toLowerCase().includes(search.toLowerCase()) ||
    c.email.toLowerCase().includes(search.toLowerCase()) ||
    c.company?.toLowerCase().includes(search.toLowerCase())
  )

  const toggleActive = async (c) => {
    try {
      if (c.is_active) {
        await customersAPI.deactivate(c.id)
        toast.success('Customer deactivated')
      } else {
        await customersAPI.activate(c.id)
        toast.success('Customer activated')
      }
      load()
    } catch { toast.error('Operation failed') }
  }

  return (
    <AppLayout title="Customers">
      <div className="space-y-5">
        <SectionHeader
          title="Customer Management"
          subtitle={`${customers.length} registered customers`}
        />

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Total', value: customers.length, color: 'text-blue-400' },
            { label: 'Active', value: customers.filter(c => c.is_active).length, color: 'text-emerald-400' },
            { label: 'Inactive', value: customers.filter(c => !c.is_active).length, color: 'text-red-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card p-4 text-center">
              <p className={`text-2xl font-bold ${color}`}>{value}</p>
              <p className="text-xs text-slate-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>

        {/* Search */}
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input className="input pl-10" placeholder="Search name, email, company..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>

        {loading ? (
          <div className="flex justify-center py-16"><LoadingSpinner size="lg" /></div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Users className="w-8 h-8" />} title="No customers found" description="Customers who register will appear here." />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(c => (
              <div key={c.id} className="card-hover p-5 space-y-3">
                {/* Header */}
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-brand-500 to-indigo-600 rounded-xl flex items-center justify-center text-white font-bold flex-shrink-0">
                      {c.full_name[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-100 truncate">{c.full_name}</p>
                      <span className={`text-xs font-medium ${c.is_active ? 'text-emerald-400' : 'text-red-400'}`}>
                        {c.is_active ? '● Active' : '● Inactive'}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleActive(c)}
                    className={`flex-shrink-0 btn text-xs py-1 px-2.5 rounded-lg ${c.is_active ? 'btn-danger' : 'badge-green btn border-emerald-500/30 hover:bg-emerald-600'}`}
                  >
                    {c.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </div>

                <div className="glow-divider" />

                {/* Details */}
                <div className="space-y-1.5 text-sm">
                  <div className="flex items-center gap-2 text-slate-400">
                    <Mail className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate text-xs">{c.email}</span>
                  </div>
                  {c.phone && (
                    <div className="flex items-center gap-2 text-slate-400">
                      <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="text-xs">{c.phone}</span>
                    </div>
                  )}
                  {c.company && (
                    <div className="flex items-center gap-2 text-slate-400">
                      <Building2 className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="text-xs truncate">{c.company}</span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-slate-500">
                    <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="text-xs">Joined {formatDate(c.created_at)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  )
}
