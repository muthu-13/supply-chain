import { useEffect, useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { LoadingSpinner, StatusBadge, RiskBadge, RiskScoreBar, Modal, SectionHeader, WaypointTimeline } from '../../components/shared'
import { shipmentsAPI, predictionsAPI } from '../../api'
import { Search, Edit2, Trash2, RefreshCw, MapPin, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'
import { formatDate, formatPct } from '../../utils/helpers'

const STATUSES = ['pending','processing','in_transit','delayed','delivered','cancelled']
const MODES    = ['sea','air','road','rail']

const emptyForm = { status: '', carrier: '', transport_mode: 'sea', estimated_days: '' }

export default function AdminShipmentsPage() {
  const [shipments, setShipments] = useState([])
  const [loading, setLoading]     = useState(true)
  const [search, setSearch]       = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [showEdit, setShowEdit]     = useState(null)   // shipment object
  const [showDelete, setShowDelete] = useState(null)   // shipment id
  const [form, setForm]             = useState(emptyForm)
  const [saving, setSaving]         = useState(false)
  const [runPred, setRunPred]        = useState(null)  // shipment id being predicted

  // Waypoint state
  const [showWaypoints, setShowWaypoints]   = useState(null)  // shipment object
  const [waypointInput, setWaypointInput]   = useState('')    // textarea value
  const [savingWp, setSavingWp]             = useState(false)
  const [advancingId, setAdvancingId]       = useState(null)  // shipment id being advanced

  const load = () => {
    setLoading(true)
    shipmentsAPI.list({ limit: 100, ...(statusFilter ? { status: statusFilter } : {}) })
      .then(r => setShipments(r.data))
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [statusFilter])

  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  const filtered = shipments.filter(s =>
    !search || s.tracking_number.toLowerCase().includes(search.toLowerCase()) ||
    s.customer?.full_name?.toLowerCase().includes(search.toLowerCase()) ||
    s.origin_city.toLowerCase().includes(search.toLowerCase()) ||
    s.destination_city.toLowerCase().includes(search.toLowerCase())
  )

  const openEdit = (s) => {
    setShowEdit(s)
    setForm({ status: s.status, carrier: s.carrier || '', transport_mode: s.transport_mode, estimated_days: s.estimated_days || '' })
  }

  const openWaypoints = (s) => {
    setShowWaypoints(s)
    // Pre-fill textarea from existing waypoints
    if (s.route_waypoints?.length) {
      setWaypointInput(s.route_waypoints.map(w => w.city).join('\n'))
    } else {
      setWaypointInput(`${s.origin_city}\n${s.destination_city}`)
    }
  }



  const handleUpdate = async e => {
    e.preventDefault(); setSaving(true)
    try {
      const payload = { ...form, estimated_days: form.estimated_days ? parseInt(form.estimated_days) : null }
      await shipmentsAPI.update(showEdit.id, payload)
      toast.success('Shipment updated')
      setShowEdit(null); load()
    } catch(err) { toast.error(err.response?.data?.detail || 'Failed') }
    finally { setSaving(false) }
  }

  const handleDelete = async () => {
    try {
      await shipmentsAPI.delete(showDelete)
      toast.success('Shipment deleted')
      setShowDelete(null); load()
    } catch { toast.error('Delete failed') }
  }

  const handleRunPrediction = async (shipmentId) => {
    setRunPred(shipmentId)
    try {
      await predictionsAPI.run(shipmentId)
      toast.success('AI prediction updated!')
      load()
    } catch { toast.error('Prediction failed') }
    finally { setRunPred(null) }
  }

  /** Parse textarea → array of city strings */
  const parseWaypointInput = (text) =>
    text.split('\n').map(l => l.trim()).filter(Boolean)

  const handleSetWaypoints = async () => {
    const cities = parseWaypointInput(waypointInput)
    if (cities.length < 2) {
      toast.error('Enter at least 2 cities (one per line)')
      return
    }
    setSavingWp(true)
    try {
      const waypoints = cities.map(city => ({ city }))
      const res = await shipmentsAPI.setWaypoints(showWaypoints.id, waypoints)
      toast.success(`Route set! ${cities.length} stops configured.`)
      setShowWaypoints(null)
      // Update local state so we can see it immediately
      setShipments(prev => prev.map(s => s.id === res.data.id ? res.data : s))
    } catch(err) {
      toast.error(err.response?.data?.detail || 'Failed to set waypoints')
    } finally { setSavingWp(false) }
  }

  const handleAdvance = async (shipmentId) => {
    setAdvancingId(shipmentId)
    try {
      const res = await shipmentsAPI.advanceWaypoint(shipmentId)
      const updated = res.data
      const current = updated.route_waypoints?.find(w => w.status === 'current')
      if (current) {
        toast.success(`🚚 Truck advanced to ${current.city}!`)
      } else {
        toast.success('📦 Shipment marked as Delivered!')
      }
      setShipments(prev => prev.map(s => s.id === updated.id ? updated : s))
    } catch(err) {
      toast.error(err.response?.data?.detail || 'Failed to advance')
    } finally { setAdvancingId(null) }
  }

  return (
    <AppLayout title="Shipments">
      <div className="space-y-5">
        <SectionHeader
          title="Manage Shipments"
          subtitle={`${shipments.length} total shipments`}
          action={
            <button onClick={load} className="btn-secondary"><RefreshCw className="w-4 h-4" />Refresh</button>
          }
        />

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <div className="relative flex-1 min-w-48">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input className="input pl-10" placeholder="Search tracking, customer, city..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <select className="input w-44" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            {STATUSES.map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}
          </select>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex justify-center py-16"><LoadingSpinner size="lg" /></div>
        ) : (
          <div className="table-wrapper">
            <table className="table">
              <thead>
                <tr>
                  <th>Tracking #</th><th>Customer</th><th>Route</th><th>Mode</th>
                  <th>Status</th><th>Current Stop</th><th>Progress</th>
                  <th>Risk Score</th><th>Risk</th><th>Delay Prob</th>
                  <th>Created</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={12} className="text-center py-8 text-slate-500">No shipments found</td></tr>
                ) : filtered.map(s => {
                  const waypoints  = s.route_waypoints || []
                  const current    = waypoints.find(w => w.status === 'current')
                  const done       = waypoints.filter(w => w.status === 'completed').length
                  const total      = waypoints.length - 1
                  const pct        = waypoints.length > 0 && total > 0 ? Math.round((done / total) * 100) : null
                  const isDelivered = waypoints.length > 0 && waypoints.every(w => w.status === 'completed')

                  return (
                    <tr key={s.id}>
                      <td className="font-mono text-brand-400 text-xs">{s.tracking_number}</td>
                      <td className="text-xs">{s.customer?.full_name || '—'}</td>
                      <td className="text-xs">{s.origin_city} → {s.destination_city}</td>
                      <td><span className="badge badge-blue capitalize">{s.transport_mode}</span></td>
                      <td><StatusBadge status={s.status} /></td>

                      {/* Current stop */}
                      <td className="text-xs">
                        {current
                          ? <span className="flex items-center gap-1 text-brand-300 font-semibold">
                              <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" />
                              {current.city}
                            </span>
                          : isDelivered
                            ? <span className="text-emerald-400 font-semibold">Delivered ✅</span>
                            : <span className="text-slate-500">—</span>
                        }
                      </td>

                      {/* Progress bar */}
                      <td className="min-w-[100px]">
                        {pct !== null ? (
                          <div>
                            <div className="flex justify-between text-[10px] mb-0.5">
                              <span className="text-slate-500">{done}/{total} stops</span>
                              <span className="text-emerald-400 font-bold">{pct}%</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-all duration-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        ) : <span className="text-slate-600 text-xs">No route</span>}
                      </td>

                      <td className="min-w-32"><RiskScoreBar score={s.risk_score} /></td>
                      <td><RiskBadge level={s.risk_level} /></td>
                      <td className="text-xs">{formatPct(s.delay_probability)}</td>
                      <td className="text-xs text-slate-500">{formatDate(s.created_at)}</td>
                      <td>
                        <div className="flex flex-col gap-1.5 min-w-[130px]">

                          {/* 🗺️ Set Route */}
                          <button
                            onClick={() => openWaypoints(s)}
                            title="Set simulated route waypoints"
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold
                              bg-emerald-500/10 border border-emerald-500/20 text-emerald-400
                              hover:bg-emerald-500/20 transition-colors w-full"
                          >
                            <MapPin className="w-3 h-3 flex-shrink-0" />
                            <span>Set Route</span>
                          </button>

                          {/* 🚚 Advance truck */}
                          {waypoints.length > 0 && !isDelivered && (
                            <button
                              onClick={() => handleAdvance(s.id)}
                              disabled={advancingId === s.id}
                              title="Advance truck to next stop"
                              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-semibold
                                bg-brand-500/10 border border-brand-500/20 text-brand-300
                                hover:bg-brand-500/20 transition-colors disabled:opacity-50 w-full"
                            >
                              {advancingId === s.id
                                ? <LoadingSpinner size="sm" />
                                : <ChevronRight className="w-3 h-3 flex-shrink-0" />
                              }
                              <span>{advancingId === s.id ? 'Moving...' : '▶ Advance'}</span>
                            </button>
                          )}

                          {/* Row: Edit + Delete */}
                          <div className="flex gap-1">
                            <button
                              onClick={() => openEdit(s)}
                              title="Edit shipment"
                              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold
                                bg-slate-700/50 border border-slate-600/40 text-slate-300
                                hover:bg-slate-600/60 transition-colors flex-1"
                            >
                              <Edit2 className="w-3 h-3 flex-shrink-0" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => setShowDelete(s.id)}
                              title="Delete shipment"
                              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold
                                bg-red-500/10 border border-red-500/20 text-red-400
                                hover:bg-red-500/20 transition-colors flex-1"
                            >
                              <Trash2 className="w-3 h-3 flex-shrink-0" />
                              <span>Delete</span>
                            </button>
                          </div>

                        </div>
                      </td>

                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ── Set Waypoints Modal ─────────────────────────────────── */}
        <Modal open={!!showWaypoints} onClose={() => setShowWaypoints(null)} title="🗺️ Set Simulated Route">
          {showWaypoints && (
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/20 text-xs text-slate-300">
                <p className="font-semibold text-brand-300 mb-1">Shipment: {showWaypoints.tracking_number}</p>
                <p>Enter one city per line. The <b>first city</b> becomes the current location.
                   Use <b>▶ Advance</b> in the table to move the truck forward.</p>
              </div>

              <div>
                <label className="input-label">Route Cities (one per line)</label>
                <textarea
                  className="input resize-none font-mono text-sm"
                  rows={8}
                  value={waypointInput}
                  onChange={e => setWaypointInput(e.target.value)}
                  placeholder={`Chennai\nVellore\nBengaluru\nHubli\nPune\nMumbai`}
                />
              </div>

              {/* Live preview */}
              {parseWaypointInput(waypointInput).length >= 2 && (
                <div className="p-4 rounded-xl border border-slate-700 bg-slate-800/50">
                  <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-3">Preview</p>
                  <WaypointTimeline
                    waypoints={parseWaypointInput(waypointInput).map((city, i) => ({
                      city,
                      status: i === 0 ? 'current' : 'upcoming'
                    }))}
                    compact
                  />
                </div>
              )}

              <div className="flex gap-3 justify-end pt-2">
                <button onClick={() => setShowWaypoints(null)} className="btn-secondary">Cancel</button>
                <button
                  onClick={handleSetWaypoints}
                  disabled={savingWp || parseWaypointInput(waypointInput).length < 2}
                  className="btn-primary"
                >
                  {savingWp ? 'Saving...' : '✅ Set Route'}
                </button>
              </div>
            </div>
          )}
        </Modal>



        {/* Edit Modal */}
        <Modal open={!!showEdit} onClose={() => setShowEdit(null)} title="Update Shipment">
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><label className="input-label">Status</label>
                <select className="input" value={form.status} onChange={e => set('status', e.target.value)}>
                  {STATUSES.map(s => <option key={s} value={s}>{s.replace('_',' ')}</option>)}
                </select>
              </div>
              <div><label className="input-label">Carrier</label><input className="input" value={form.carrier} onChange={e => set('carrier', e.target.value)} /></div>
              <div><label className="input-label">Transport Mode</label>
                <select className="input" value={form.transport_mode} onChange={e => set('transport_mode', e.target.value)}>
                  {MODES.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div><label className="input-label">Est. Days</label><input type="number" className="input" value={form.estimated_days} onChange={e => set('estimated_days', e.target.value)} /></div>
            </div>
            <div className="flex gap-3 justify-end pt-2">
              <button type="button" onClick={() => setShowEdit(null)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        </Modal>

        {/* Delete Confirm */}
        <Modal open={!!showDelete} onClose={() => setShowDelete(null)} title="Delete Shipment">
          <p className="text-slate-300 mb-6">Are you sure you want to delete this shipment? This action cannot be undone.</p>
          <div className="flex gap-3 justify-end">
            <button onClick={() => setShowDelete(null)} className="btn-secondary">Cancel</button>
            <button onClick={handleDelete} className="btn-danger">Delete</button>
          </div>
        </Modal>
      </div>
    </AppLayout>
  )
}
