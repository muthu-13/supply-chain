import { useState, useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import AppLayout from '../../components/Layout/AppLayout'
import { routesAPI } from '../../api'
import {
  MapPin, Navigation, Clock, Ruler, Search, AlertCircle,
  ArrowRight, Loader2, Route, Zap
} from 'lucide-react'
import toast from 'react-hot-toast'

// ── Fix Leaflet default marker icon paths broken by Vite ──────────────────────
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:       'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:     'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

// Custom colored SVG markers
function makeIcon(color, label) {
  return L.divIcon({
    className: '',
    html: `
      <div style="
        position:relative;
        display:flex;
        flex-direction:column;
        align-items:center;
        filter: drop-shadow(0 4px 8px rgba(0,0,0,0.5));
      ">
        <div style="
          width:36px; height:36px; border-radius:50% 50% 50% 0;
          background:${color}; border:3px solid white;
          transform:rotate(-45deg);
          display:flex; align-items:center; justify-content:center;
          box-shadow: 0 0 12px ${color}80;
        ">
          <span style="transform:rotate(45deg); font-size:14px; font-weight:700; color:white;">${label}</span>
        </div>
      </div>`,
    iconSize:   [36, 44],
    iconAnchor: [18, 44],
    popupAnchor:[0, -44],
  })
}

const greenIcon = makeIcon('#10b981', 'A')
const redIcon   = makeIcon('#ef4444', 'B')

// ── Map bounds fitter component ────────────────────────────────────────────────
function FitBounds({ bounds }) {
  const map = useMap()
  useEffect(() => {
    if (bounds && bounds.length >= 2) {
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 })
    }
  }, [bounds, map])
  return null
}

// ── Stat info card ─────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, color, sub }) {
  return (
    <div className="flex-1 rounded-2xl bg-slate-800/60 border border-slate-700/50 p-5 flex items-center gap-4
                    hover:border-brand-500/30 hover:bg-slate-800/80 transition-all duration-300">
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0`}
           style={{ background: `${color}22`, border: `1px solid ${color}44` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">{label}</p>
        <p className="text-xl font-bold text-white mt-0.5 truncate">{value}</p>
        {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
      </div>
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────────
export default function RoutePlannerPage() {
  const [source,      setSource]      = useState('')
  const [destination, setDestination] = useState('')
  const [profile,     setProfile]     = useState('driving-car')
  const [loading,     setLoading]     = useState(false)
  const [error,       setError]       = useState(null)
  const [routeData,   setRouteData]   = useState(null)

  const handleSearch = async (e) => {
    e.preventDefault()
    if (!source.trim() || !destination.trim()) {
      toast.error('Please enter both source and destination cities.')
      return
    }
    setLoading(true)
    setError(null)
    setRouteData(null)

    try {
      const res = await routesAPI.byCity(source.trim(), destination.trim(), profile)
      setRouteData(res.data)
      toast.success('Route calculated successfully!')
    } catch (err) {
      const msg = err?.response?.data?.detail || 'Failed to calculate route. Please try again.'
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  // Compute Leaflet bounds from coordinates
  const mapBounds = routeData?.coordinates?.length >= 2
    ? routeData.coordinates
    : null

  const defaultCenter = [20, 0]

  return (
    <AppLayout title="Route Planner">
      <div className="space-y-6 pb-8">

        {/* ── Header ── */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-brand-500 to-indigo-600
                          flex items-center justify-center shadow-glow flex-shrink-0">
            <Route className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">Route Planner</h1>
            <p className="text-sm text-slate-400">
              Real-time driving routes powered by OpenRouteService &amp; OpenStreetMap
            </p>
          </div>
        </div>

        {/* ── Input Panel ── */}
        <form onSubmit={handleSearch}
              className="card p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">

            {/* Source */}
            <div>
              <label className="input-label flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" />
                Source City
              </label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-400 pointer-events-none" />
                <input
                  id="route-source-input"
                  type="text"
                  value={source}
                  onChange={e => setSource(e.target.value)}
                  placeholder="e.g. Mumbai"
                  className="input pl-10"
                  disabled={loading}
                />
              </div>
            </div>

            {/* Destination */}
            <div>
              <label className="input-label flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-400 inline-block" />
                Destination City
              </label>
              <div className="relative">
                <Navigation className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-red-400 pointer-events-none" />
                <input
                  id="route-destination-input"
                  type="text"
                  value={destination}
                  onChange={e => setDestination(e.target.value)}
                  placeholder="e.g. Delhi"
                  className="input pl-10"
                  disabled={loading}
                />
              </div>
            </div>

            {/* Profile + Submit */}
            <div className="flex flex-col gap-1.5">
              <label className="input-label">Transport Mode</label>
              <div className="flex gap-2">
                <select
                  id="route-profile-select"
                  value={profile}
                  onChange={e => setProfile(e.target.value)}
                  className="input flex-1"
                  disabled={loading}
                >
                  <option value="driving-car">🚗 Driving (Car)</option>
                  <option value="driving-hgv">🚚 Driving (HGV)</option>
                  <option value="cycling-regular">🚲 Cycling</option>
                  <option value="foot-walking">🚶 Walking</option>
                </select>
                <button
                  id="route-search-btn"
                  type="submit"
                  disabled={loading}
                  className="btn-primary px-5 flex-shrink-0"
                >
                  {loading
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : <Search className="w-4 h-4" />
                  }
                  {loading ? 'Routing…' : 'Find Route'}
                </button>
              </div>
            </div>
          </div>
        </form>

        {/* ── Error Banner ── */}
        {error && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-400">
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-sm">Route Error</p>
              <p className="text-sm mt-0.5 text-red-300">{error}</p>
            </div>
          </div>
        )}

        {/* ── Loading skeleton ── */}
        {loading && !routeData && (
          <div className="card overflow-hidden">
            <div className="h-[480px] bg-slate-800/50 flex flex-col items-center justify-center gap-4 animate-pulse">
              <div className="w-16 h-16 rounded-full bg-brand-500/20 flex items-center justify-center">
                <Route className="w-8 h-8 text-brand-400 animate-pulse" />
              </div>
              <div className="text-center">
                <p className="text-slate-300 font-medium">Geocoding cities &amp; calculating route…</p>
                <p className="text-slate-500 text-sm mt-1">This may take a few seconds</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Map ── */}
        {routeData && (
          <>
            <div className="card overflow-hidden shadow-glow">
              {/* Map header strip */}
              <div className="px-5 py-3.5 border-b border-slate-700/50 flex items-center gap-3 bg-slate-800/60">
                <Zap className="w-4 h-4 text-brand-400" />
                <span className="text-sm font-semibold text-slate-200">Live Route Map</span>
                <div className="ml-auto flex items-center gap-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" />
                    {source}
                  </span>
                  <ArrowRight className="w-3 h-3" />
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-full bg-red-400 inline-block" />
                    {destination}
                  </span>
                </div>
              </div>

              <MapContainer
                center={defaultCenter}
                zoom={5}
                style={{ height: '480px', width: '100%' }}
                id="route-map"
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {/* Source marker (green) */}
                {routeData.source_coords && (
                  <Marker
                    position={routeData.source_coords}
                    icon={greenIcon}
                  />
                )}

                {/* Destination marker (red) */}
                {routeData.dest_coords && (
                  <Marker
                    position={routeData.dest_coords}
                    icon={redIcon}
                  />
                )}

                {/* Route polyline (blue) */}
                {routeData.coordinates?.length >= 2 && (
                  <Polyline
                    positions={routeData.coordinates}
                    pathOptions={{
                      color: '#3b82f6',
                      weight: 5,
                      opacity: 0.9,
                      lineCap: 'round',
                      lineJoin: 'round',
                    }}
                  />
                )}

                {/* Auto-fit bounds */}
                {mapBounds && <FitBounds bounds={mapBounds} />}
              </MapContainer>
            </div>

            {/* ── Route Info Cards ── */}
            <div id="route-info-panel" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                icon={MapPin}
                label="Source"
                value={source}
                color="#10b981"
                sub="Starting point"
              />
              <StatCard
                icon={Navigation}
                label="Destination"
                value={destination}
                color="#ef4444"
                sub="End point"
              />
              <StatCard
                icon={Ruler}
                label="Distance"
                value={routeData.distance}
                color="#3b82f6"
                sub={`${routeData.coordinates?.length ?? 0} waypoints`}
              />
              <StatCard
                icon={Clock}
                label="Estimated Time"
                value={routeData.duration}
                color="#a855f7"
                sub="Approximate ETA"
              />
            </div>
          </>
        )}

        {/* ── Empty state ── */}
        {!loading && !routeData && !error && (
          <div className="card p-10 flex flex-col items-center justify-center gap-4 text-center min-h-[300px]">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-brand-500/20 to-indigo-600/20
                            border border-brand-500/20 flex items-center justify-center">
              <Route className="w-10 h-10 text-brand-400" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-slate-200">Plan Your Route</h3>
              <p className="text-slate-400 text-sm mt-1 max-w-sm">
                Enter a source and destination city above to see the driving route on
                an interactive OpenStreetMap, along with distance and travel time.
              </p>
            </div>
            <div className="flex gap-2 flex-wrap justify-center mt-2">
              {[['Mumbai','Delhi'],['Chennai','Bangalore'],['London','Paris'],['New York','Los Angeles']].map(([a,b]) => (
                <button
                  key={`${a}-${b}`}
                  onClick={() => { setSource(a); setDestination(b) }}
                  className="px-3 py-1.5 rounded-full text-xs border border-slate-700 text-slate-400
                             hover:border-brand-500/50 hover:text-brand-400 transition-all duration-200"
                >
                  {a} → {b}
                </button>
              ))}
            </div>
          </div>
        )}

      </div>
    </AppLayout>
  )
}
