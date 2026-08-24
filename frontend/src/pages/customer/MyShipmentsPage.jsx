/**
 * CustomerShipments (MyShipmentsPage) — with live progress, ETA, current location.
 * Uses time-based progress simulation — no admin/backend changes needed.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppLayout from '../../components/Layout/AppLayout'
import { EmptyState, SectionHeader, StatusBadge, RiskBadge, LoadingSpinner } from '../../components/shared'
import { shipmentsAPI } from '../../api'
import { Package, Search, SlidersHorizontal, Eye, MapPin, Clock } from 'lucide-react'
import { formatRemainingETA } from '../../utils/helpers'

// ─── Progress helpers (mirrors TrackPage logic) ───────────────────────────

function computeProgress(s) {
  if (!s) return 0
  if (s.status === 'delivered') return 100
  if (s.status === 'cancelled') return 0

  // Admin-set waypoints
  const wps = s.route_waypoints
  if (wps?.length > 0) {
    const done  = wps.filter(w => w.status === 'completed').length
    const total = wps.length - 1
    return total > 0 ? Math.round((done / total) * 100) : 100
  }

  // Time-based
  const start   = new Date(s.shipment_date || s.created_at)
  const estDays = s.estimated_days || 14
  const end     = s.expected_delivery_date
    ? new Date(s.expected_delivery_date)
    : new Date(start.getTime() + estDays * 24 * 60 * 60 * 1000)

  const now     = new Date()
  const elapsed = Math.max(0, now - start)
  const span    = Math.max(1, end - start)
  const raw     = Math.min(99, Math.round((elapsed / span) * 100))

  const isHighRisk = s.risk_level === 'High' || s.risk_level === 'Critical'
  if (isHighRisk && raw > 10) return Math.min(raw, 45)

  return raw
}

function deriveStatus(s, progress) {
  if (!s) return 'pending'
  if (s.status === 'delivered') return 'delivered'
  if (s.status === 'cancelled') return 'cancelled'
  if (s.status === 'delayed')   return 'delayed'

  const isHighRisk = s.risk_level === 'High' || s.risk_level === 'Critical'
  if (isHighRisk && progress > 10 && progress < 100) return 'delayed'

  if (progress >= 100) return 'delivered'
  if (progress >= 40)  return 'in_transit'
  if (progress >= 10)  return 'processing'
  return 'pending'
}

function deriveLocation(s, progress) {
  if (!s) return '—'
  const wps = s.route_waypoints
  if (wps?.length > 0) {
    const cur = wps.find(w => w.status === 'current')
    if (cur) return cur.city
    if (wps.every(w => w.status === 'completed')) return s.destination_city
    return wps[0].city
  }
  if (s.status === 'delivered') return s.destination_city
  if (progress >= 90) return `Near ${s.destination_city}`
  if (progress >= 40) {
    if (s.destination_city === 'Chennai') return 'Near Nellore'
    return `Near ${s.destination_city}`
  }
  return s.origin_city
}

function computeETA(s, progress) {
  if (!s) return { label: '—', cls: 'text-slate-400' }
  if (s.status === 'delivered') return { label: 'Delivered', cls: 'text-emerald-400' }
  if (s.status === 'cancelled') return { label: 'Cancelled', cls: 'text-slate-400' }

  const estDays   = s.estimated_days || 14
  const remainFrac = Math.max(0, 1 - progress / 100)
  const delayDays  = s.predicted_delay_days || 0
  const totalDays  = estDays * remainFrac + delayDays

  if (totalDays < 0.042) return { label: '< 1 hour',                       cls: 'text-emerald-400' }
  if (totalDays < 1)     return { label: `${Math.round(totalDays*24)} hrs`, cls: 'text-amber-400' }
  if (totalDays < 2)     return { label: `${(totalDays*24).toFixed(0)} hrs`,cls: 'text-amber-400' }
  return { label: `${totalDays.toFixed(1)} days`, cls: 'text-slate-200' }
}

// ─── Progress bar cell ────────────────────────────────────────────────────

function ProgressCell({ pct, status }) {
  const color = status === 'delivered' ? 'bg-emerald-500'
    : status === 'delayed'   ? 'bg-amber-500'
    : 'bg-brand-500'
  return (
    <div className="min-w-[80px]">
      <div className="flex justify-between mb-1">
        <span className="text-[10px] font-bold text-slate-300">{pct}%</span>
      </div>
      <div className="h-1.5 bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

// ─── Component ────────────────────────────────────────────────────────────

export default function CustomerShipments() {
  const [shipments, setShipments]       = useState([])
  const [loading, setLoading]           = useState(true)
  const [search, setSearch]             = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  useEffect(() => { loadShipments() }, [])

  const loadShipments = () => {
    setLoading(true)
    shipmentsAPI.list()
      .then(res => setShipments(res.data || []))
      .catch(err => console.error('Error loading customer shipments:', err))
      .finally(() => setLoading(false))
  }

  const filtered = shipments.filter(s => {
    const q = search.toLowerCase()
    const matchSearch =
      s.tracking_number.toLowerCase().includes(q) ||
      s.origin_city.toLowerCase().includes(q) ||
      s.destination_city.toLowerCase().includes(q) ||
      (s.carrier && s.carrier.toLowerCase().includes(q))
    const matchStatus = statusFilter === '' || s.status === statusFilter
    return matchSearch && matchStatus
  })

  return (
    <AppLayout title="My Shipments">
      <div className="space-y-6 animate-slide-up">

        <SectionHeader
          title="My Shipments"
          subtitle="Live tracking: real-time location, progress, and ETA for all your shipments."
          action={
            <Link to="/customer/order" className="btn-primary">Place Shipment</Link>
          }
        />

        {/* Filters */}
        <div className="card p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search by tracking number, city, or carrier..."
              className="input pl-10"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold uppercase whitespace-nowrap">
              <SlidersHorizontal className="w-3.5 h-3.5" /> Filter
            </div>
            <select className="input py-2" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="processing">Processing</option>
              <option value="in_transit">In Transit</option>
              <option value="delayed">Delayed</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <LoadingSpinner size="lg" text="Loading shipments..." />
          </div>
        ) : filtered.length === 0 ? (
          <div className="card p-6">
            <EmptyState
              icon={<Package className="w-8 h-8" />}
              title="No shipments found"
              description="No shipments match your search/filter criteria."
              action={
                search || statusFilter ? (
                  <button onClick={() => { setSearch(''); setStatusFilter('') }} className="btn-secondary mt-2">
                    Clear Filters
                  </button>
                ) : (
                  <Link to="/customer/order" className="btn-secondary mt-2">Create Shipment</Link>
                )
              }
            />
          </div>
        ) : (
          <div className="table-wrapper">
            <div className="overflow-x-auto">
              <table className="table min-w-full">
                <thead>
                  <tr className="border-b border-surface-border text-slate-500 font-semibold text-xs uppercase bg-surface/30">
                    <th className="px-6 py-3 text-left">Tracking #</th>
                    <th className="px-6 py-3 text-left">Route</th>
                    <th className="px-6 py-3 text-left">Current Location</th>
                    <th className="px-6 py-3 text-left">Carrier / Mode</th>
                    <th className="px-6 py-3 text-left">Status</th>
                    <th className="px-6 py-3 text-left">Risk</th>
                    <th className="px-6 py-3 text-left">Progress</th>
                    <th className="px-6 py-3 text-left">ETA</th>
                    <th className="px-6 py-3 text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border">
                  {filtered.map(s => {
                    const progress  = s.progress !== undefined && s.progress !== null ? s.progress : computeProgress(s)
                    const status    = s.status || deriveStatus(s, progress)
                    const location  = s.current_location || deriveLocation(s, progress)
                    const eta       = formatRemainingETA(s.remaining_eta, s.status) || computeETA(s, progress)
                    return (
                      <tr key={s.id} className="hover:bg-surface-hover/30 transition-colors">

                        {/* Tracking # */}
                        <td className="px-6 py-4 font-mono text-xs text-brand-400 font-bold">
                          {s.tracking_number}
                        </td>

                        {/* Route */}
                        <td className="px-6 py-4 text-xs text-slate-300">
                          <div className="font-semibold">{s.origin_city}, {s.origin_country}</div>
                          <div className="text-slate-500">to {s.destination_city}, {s.destination_country}</div>
                        </td>

                        {/* Current Location */}
                        <td className="px-6 py-4 text-xs">
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3 h-3 text-brand-400 flex-shrink-0" />
                            <span className="font-semibold text-slate-200">{location}</span>
                          </div>
                        </td>

                        {/* Carrier / Mode */}
                        <td className="px-6 py-4 text-xs text-slate-300 capitalize">
                          <div>{s.carrier || '—'}</div>
                          <div className="text-slate-500 font-mono text-[10px]">{s.transport_mode}</div>
                        </td>

                        {/* Status — derived live */}
                        <td className="px-6 py-4 text-xs">
                          <StatusBadge status={status} />
                        </td>

                        {/* Risk */}
                        <td className="px-6 py-4 text-xs">
                          <RiskBadge level={s.risk_level} />
                        </td>

                        {/* Progress */}
                        <td className="px-6 py-4 text-xs">
                          <ProgressCell pct={progress} status={status} />
                        </td>

                        {/* ETA */}
                        <td className="px-6 py-4 text-xs">
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3 h-3 text-emerald-400 flex-shrink-0" />
                            <span className={`font-semibold ${eta.cls}`}>{eta.label}</span>
                          </div>
                        </td>

                        {/* Action */}
                        <td className="px-6 py-4 text-center">
                          <Link
                            to={`/customer/track?tracking_number=${s.tracking_number}`}
                            className="btn-secondary py-1.5 px-3 inline-flex items-center gap-1.5 text-xs"
                          >
                            <Eye className="w-3.5 h-3.5" /> Track
                          </Link>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}