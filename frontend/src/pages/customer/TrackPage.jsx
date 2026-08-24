/**
 * TrackPage — Live Shipment Tracking with:
 *   • Leaflet map with ORS polyline route + animated moving truck marker
 *   • Time-based progress simulation (auto advances status)
 *   • AI-risk delay logic (High/Critical risk freezes truck, marks Delayed)
 *   • ETA remaining computed from route duration + AI predicted delay
 *   • Current location from waypoints or time-based interpolation
 *   • Full weather panels, news feed, event timeline
 */
import { useEffect, useState, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import AppLayout from '../../components/Layout/AppLayout'
import { EmptyState, SectionHeader, StatusBadge, RiskBadge, LoadingSpinner, WaypointTimeline } from '../../components/shared'
import { shipmentsAPI, weatherAPI, routesAPI, predictionsAPI, newsAPI } from '../../api'
import {
  Search, MapPin, Compass, Calendar, ShieldAlert, CloudSun,
  AlertTriangle, Wind, Droplets, Eye, Lightbulb,
  RefreshCw, Clock, Route, Newspaper, ExternalLink, TrendingUp
} from 'lucide-react'
import { formatDate, formatRemainingETA } from '../../utils/helpers'
import toast from 'react-hot-toast'

// ─── Leaflet icon fix ──────────────────────────────────────────────────────
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
})

// ─── Map pin makers ────────────────────────────────────────────────────────
function makePinIcon(color, label) {
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 4px 8px rgba(0,0,0,0.5));">
      <div style="width:34px;height:34px;border-radius:50% 50% 50% 0;background:${color};border:3px solid white;
        transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;
        box-shadow:0 0 12px ${color}80;">
        <span style="transform:rotate(45deg);font-size:13px;font-weight:700;color:white;">${label}</span>
      </div>
    </div>`,
    iconSize: [34, 42],
    iconAnchor: [17, 42],
    popupAnchor: [0, -44],
  })
}
const originIcon = makePinIcon('#10b981', 'A')
const destIcon = makePinIcon('#ef4444', 'B')

// ─── Truck icon (animated pulsing) ────────────────────────────────────────
const truckIcon = L.divIcon({
  className: '',
  html: `<div style="
    width:38px;height:38px;
    background:linear-gradient(135deg,#f59e0b,#fbbf24);
    border-radius:50%;border:3px solid white;
    display:flex;align-items:center;justify-content:center;
    font-size:19px;
    box-shadow:0 0 18px rgba(245,158,11,0.8),0 2px 8px rgba(0,0,0,0.4);
    animation:truckPulse 2s ease-in-out infinite;
  ">🚚</div>
  <style>
    @keyframes truckPulse {
      0%,100%{transform:scale(1);box-shadow:0 0 18px rgba(245,158,11,0.8)}
      50%{transform:scale(1.2);box-shadow:0 0 28px rgba(245,158,11,1)}
    }
  </style>`,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
  popupAnchor: [0, -24],
})

// ─── Progress helpers ──────────────────────────────────────────────────────

/**
 * Compute live progress (0-100) for a shipment.
 * Priority: delivered/cancelled → waypoints → time-based simulation.
 * High/Critical AI risk caps progress (truck is halted).
 */
function computeProgress(shipment) {
  if (!shipment) return 0
  if (shipment.status === 'delivered') return 100
  if (shipment.status === 'cancelled') return 0

  // Admin-set waypoints are the most accurate signal
  const wps = shipment.route_waypoints
  if (wps?.length > 0) {
    const done = wps.filter(w => w.status === 'completed').length
    const total = wps.length - 1
    if (total > 0) return Math.round((done / total) * 100)
    // Single waypoint set = delivered
    return 100
  }

  // ── Time-based simulation ──────────────────────────────────────
  const start = new Date(shipment.shipment_date || shipment.created_at)
  const estDays = shipment.estimated_days || 14
  const end = shipment.expected_delivery_date
    ? new Date(shipment.expected_delivery_date)
    : new Date(start.getTime() + estDays * 24 * 60 * 60 * 1000)

  const now = new Date()
  const elapsed = Math.max(0, now - start)
  const span = Math.max(1, end - start)
  const raw = Math.min(99, Math.round((elapsed / span) * 100))

  // High/Critical risk → truck is halted at current position
  const isHighRisk = shipment.risk_level === 'High' || shipment.risk_level === 'Critical'
  if (isHighRisk && raw > 10) return Math.min(raw, 45)

  return raw
}

/**
 * Derive a visual status label based on progress + AI risk.
 * This overrides the DB "pending" status for display purposes.
 */
function deriveStatus(shipment, progress) {
  if (!shipment) return 'pending'
  if (shipment.status === 'delivered') return 'delivered'
  if (shipment.status === 'cancelled') return 'cancelled'
  if (shipment.status === 'delayed') return 'delayed'

  const isHighRisk = shipment.risk_level === 'High' || shipment.risk_level === 'Critical'
  if (isHighRisk && progress > 10 && progress < 100) return 'delayed'

  if (progress >= 100) return 'delivered'
  if (progress >= 40) return 'in_transit'
  if (progress >= 10) return 'processing'
  return 'pending'
}

/**
 * Compute ETA remaining label.
 * Uses route.duration_hours (ORS) or estimated_days as base,
 * then adds AI predicted delay if any.
 */
function computeETA(shipment, progress, route) {
  if (!shipment) return null
  if (shipment.status === 'delivered') return { label: 'Delivered', color: 'text-emerald-400' }
  if (shipment.status === 'cancelled') return { label: 'Cancelled', color: 'text-slate-400' }

  const remainFrac = Math.max(0, 1 - progress / 100)
  const delayDays = shipment.predicted_delay_days || 0

  // ORS duration is most accurate
  if (route?.duration_hours) {
    const totalHours = route.duration_hours * remainFrac + delayDays * 24
    if (totalHours < 1) return { label: '< 1 hour', color: 'text-emerald-400' }
    if (totalHours < 24) return { label: `${Math.round(totalHours)} hrs`, color: 'text-amber-400' }
    return { label: `${(totalHours / 24).toFixed(1)} days`, color: 'text-slate-200' }
  }

  // Fallback: estimated_days
  if (shipment.estimated_days) {
    const totalDays = shipment.estimated_days * remainFrac + delayDays
    if (totalDays < 0.042) return { label: '< 1 hour', color: 'text-emerald-400' }
    if (totalDays < 1) return { label: `${Math.round(totalDays * 24)} hrs`, color: 'text-amber-400' }
    return { label: `${totalDays.toFixed(1)} days`, color: 'text-slate-200' }
  }

  return null
}

/**
 * Derive current location text.
 * Priority: waypoints → origin (for low progress) → destination (delivered).
 */
function deriveLocation(shipment, progress, routePolyline) {
  if (!shipment) return '—'

  // Waypoints available
  const wps = shipment.route_waypoints
  if (wps?.length > 0) {
    const cur = wps.find(w => w.status === 'current')
    if (cur) return cur.city
    // All completed → destination
    if (wps.every(w => w.status === 'completed')) return shipment.destination_city
    return wps[0].city
  }

  // If we have route polyline, we check auto-detected cities
  if (routePolyline && routePolyline.length >= 2) {
    const autoCities = findCitiesAlongRoute(routePolyline, shipment.origin_city, shipment.destination_city)
    if (autoCities.length > 0) {
      let currentCity = null
      let minDiff = Infinity
      for (let i = 0; i < autoCities.length; i++) {
        const cityName = autoCities[i]
        const cityFrac = (i + 1) / (autoCities.length + 1)
        const cityPct = Math.round(cityFrac * 100)
        const diff = Math.abs(progress - cityPct)
        if (diff <= 15 && diff < minDiff) {
          minDiff = diff
          currentCity = cityName
        }
      }
      if (currentCity) {
        return `Near ${currentCity}`
      }
    }
  }

  if (shipment.status === 'delivered') return shipment.destination_city
  if (progress >= 90) return `Near ${shipment.destination_city}`
  if (progress >= 40) {
    if (shipment.destination_city === 'Chennai') return 'Near Nellore'
    return `Near ${shipment.destination_city}`
  }
  return shipment.origin_city
}

/** Interpolate a position along a polyline at fraction 0..1 */
function interpolatePolyline(polyline, fraction) {
  if (!polyline || polyline.length < 2) return null
  if (fraction <= 0) return polyline[0]
  if (fraction >= 1) return polyline[polyline.length - 1]

  let totalLen = 0
  const segs = []
  for (let i = 1; i < polyline.length; i++) {
    const [lat1, lng1] = polyline[i - 1]
    const [lat2, lng2] = polyline[i]
    const d = Math.hypot(lat2 - lat1, lng2 - lng1)
    segs.push(d)
    totalLen += d
  }

  const target = totalLen * fraction
  let traveled = 0
  for (let i = 0; i < segs.length; i++) {
    if (traveled + segs[i] >= target) {
      const t = (target - traveled) / segs[i]
      const [lat1, lng1] = polyline[i]
      const [lat2, lng2] = polyline[i + 1]
      return [lat1 + (lat2 - lat1) * t, lng1 + (lng2 - lng1) * t]
    }
    traveled += segs[i]
  }
  return polyline[polyline.length - 1]
}

// ─── Map helpers ────────────────────────────────────────────────────────────
function MapBoundsController({ origin, destination, polyline }) {
  const map = useMap()
  useEffect(() => {
    if (polyline && polyline.length >= 2) {
      map.fitBounds(L.latLngBounds(polyline), { padding: [50, 50], maxZoom: 13 })
    } else if (origin && destination) {
      map.fitBounds(
        L.latLngBounds([[origin.lat, origin.lng], [destination.lat, destination.lng]]),
        { padding: [60, 60] }
      )
    }
  }, [polyline, origin, destination, map])
  return null
}

// ─── Weather card ───────────────────────────────────────────────────────────
function WeatherCard({ data, label }) {
  if (!data) return (
    <div className="card p-4 animate-pulse h-48">
      <div className="h-4 bg-surface-border rounded w-1/2 mb-3" />
      <div className="h-8 bg-surface-border rounded w-1/3 mb-3" />
      <div className="h-3 bg-surface-border rounded w-full" />
    </div>
  )
  const riskBg = data.risk_score > 0.5 ? 'bg-red-500/10 border-red-500/20'
    : data.risk_score > 0.25 ? 'bg-amber-500/10 border-amber-500/20'
      : 'bg-emerald-500/10 border-emerald-500/20'
  return (
    <div className={`card p-4 border ${riskBg}`}>
      <div className="flex items-center justify-between mb-3">
        <div>
          <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">{label}</span>
          <h4 className="text-sm font-bold text-white">{data.city}, {data.country}</h4>
        </div>
        <div className="text-3xl">{data.icon}</div>
      </div>
      <div className="flex items-baseline gap-1 mb-2">
        <span className="text-3xl font-bold text-white">{data.temperature}°</span>
        <span className="text-sm text-slate-400">C</span>
        <span className="text-xs text-slate-500 ml-2">{data.description}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 mt-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Droplets className="w-3.5 h-3.5 text-blue-400" />
          <span>Humidity: <b className="text-slate-300">{data.humidity}%</b></span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Wind className="w-3.5 h-3.5 text-slate-400" />
          <span>Wind: <b className="text-slate-300">{data.wind_speed} m/s</b></span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <CloudSun className="w-3.5 h-3.5 text-amber-400" />
          <span>Rain: <b className="text-slate-300">{data.rain_probability}%</b></span>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <Eye className="w-3.5 h-3.5 text-slate-400" />
          <span>Visibility: <b className="text-slate-300">{(data.visibility / 1000).toFixed(1)}km</b></span>
        </div>
      </div>
      {data.is_high_risk && (
        <div className="mt-3 flex items-center gap-1.5 text-xs text-red-400 font-semibold">
          <AlertTriangle className="w-3.5 h-3.5" /> High weather disruption risk
        </div>
      )}
    </div>
  )
}

// ─── Status step bar ────────────────────────────────────────────────────────
const STATUS_STEPS = ['pending', 'processing', 'in_transit', 'near_destination', 'delivered']
function StatusProgressBar({ status }) {
  const idx = STATUS_STEPS.indexOf(status)
  const effectiveIdx = status === 'delayed' ? 2 : idx
  return (
    <div className="flex items-center gap-0 w-full">
      {STATUS_STEPS.map((s, i) => {
        const done = i < effectiveIdx
        const current = i === effectiveIdx
        const label = s.replace('_', ' ')
        return (
          <div key={s} className="flex-1 flex flex-col items-center">
            <div className={`w-full h-1 ${i === 0 ? 'rounded-l-full' : ''} ${i === STATUS_STEPS.length - 1 ? 'rounded-r-full' : ''} transition-all duration-700 ${done || current ? 'bg-brand-500' : 'bg-surface-border'}`} />
            <span className={`text-[9px] mt-1.5 font-semibold capitalize ${current ? (status === 'delayed' ? 'text-amber-400' : 'text-brand-400') : done ? 'text-emerald-400' : 'text-slate-600'}`}>
              {current && status === 'delayed' ? 'Delayed' : label}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ─── News urgency config ─────────────────────────────────────────────────────
const URGENCY_CONFIG = {
  critical: { color: 'text-red-400', bg: 'bg-red-500/15', dot: 'bg-red-500', border: 'border-red-500/20' },
  high: { color: 'text-orange-400', bg: 'bg-orange-500/15', dot: 'bg-orange-500', border: 'border-orange-500/20' },
  medium: { color: 'text-yellow-400', bg: 'bg-yellow-500/15', dot: 'bg-yellow-500', border: 'border-yellow-500/20' },
  low: { color: 'text-slate-400', bg: 'bg-slate-700/40', dot: 'bg-slate-500', border: 'border-slate-600/30' },
}

// ─── Major Indian cities database (lat, lng) for auto route city detection ───────────
const MAJOR_CITIES = [
  { name: 'Mumbai', lat: 19.0760, lng: 72.8777 },
  { name: 'Delhi', lat: 28.7041, lng: 77.1025 },
  { name: 'Bangalore', lat: 12.9716, lng: 77.5946 },
  { name: 'Hyderabad', lat: 17.3850, lng: 78.4867 },
  { name: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { name: 'Pune', lat: 18.5204, lng: 73.8567 },
  { name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
  { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { name: 'Surat', lat: 21.1702, lng: 72.8311 },
  { name: 'Nagpur', lat: 21.1458, lng: 79.0882 },
  { name: 'Lucknow', lat: 26.8467, lng: 80.9462 },
  { name: 'Indore', lat: 22.7196, lng: 75.8577 },
  { name: 'Bhopal', lat: 23.2599, lng: 77.4126 },
  { name: 'Vadodara', lat: 22.3072, lng: 73.1812 },
  { name: 'Coimbatore', lat: 11.0168, lng: 76.9558 },
  { name: 'Madurai', lat: 9.9252, lng: 78.1198 },
  { name: 'Nashik', lat: 19.9975, lng: 73.7898 },
  { name: 'Visakhapatnam', lat: 17.6868, lng: 83.2185 },
  { name: 'Agra', lat: 27.1767, lng: 78.0081 },
  { name: 'Varanasi', lat: 25.3176, lng: 82.9739 },
  { name: 'Rajkot', lat: 22.3039, lng: 70.8022 },
  { name: 'Salem', lat: 11.6643, lng: 78.1460 },
  { name: 'Trichy', lat: 10.7905, lng: 78.7047 },
  { name: 'Vellore', lat: 12.9165, lng: 79.1325 },
  { name: 'Mysuru', lat: 12.2958, lng: 76.6394 },
  { name: 'Hubli', lat: 15.3647, lng: 75.1240 },
  { name: 'Mangalore', lat: 12.9141, lng: 74.8560 },
  { name: 'Vijayawada', lat: 16.5062, lng: 80.6480 },
  { name: 'Guntur', lat: 16.3067, lng: 80.4365 },
  { name: 'Aurangabad', lat: 19.8762, lng: 75.3433 },
  { name: 'Amritsar', lat: 31.6340, lng: 74.8723 },
  { name: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  { name: 'Guwahati', lat: 26.1445, lng: 91.7362 },
  { name: 'Jodhpur', lat: 26.2389, lng: 73.0243 },
  { name: 'Raipur', lat: 21.2514, lng: 81.6296 },
  { name: 'Kochi', lat: 9.9312, lng: 76.2673 },
  { name: 'Thiruvananthapuram', lat: 8.5241, lng: 76.9366 },
  { name: 'Nellore', lat: 14.4426, lng: 79.9865 },
  { name: 'Tenkasi', lat: 8.9592, lng: 77.3152 },
  { name: 'Puducherry', lat: 11.9416, lng: 79.8083 },
  { name: 'Thanjavur', lat: 10.7870, lng: 79.1378 },
  { name: 'Tirunelveli', lat: 8.7139, lng: 77.7567 },
  { name: 'Kanniyakumari', lat: 8.0883, lng: 77.5385 },
  { name: 'Goa', lat: 15.2993, lng: 74.1240 },
  { name: 'Shimla', lat: 31.1048, lng: 77.1734 },
  { name: 'Dehradun', lat: 30.3165, lng: 78.0322 },
  { name: 'Patna', lat: 25.5941, lng: 85.1376 },
  { name: 'Ranchi', lat: 23.3441, lng: 85.3096 },
  { name: 'Bhubaneswar', lat: 20.2961, lng: 85.8245 },
  { name: 'Vizag', lat: 17.6868, lng: 83.2185 },
  { name: 'Siliguri', lat: 26.7271, lng: 88.3953 },
  { name: 'Meerut', lat: 28.9845, lng: 77.7064 },
  { name: 'Kanpur', lat: 26.4499, lng: 80.3319 },
  { name: 'Allahabad', lat: 25.4358, lng: 81.8463 },
  { name: 'Jabalpur', lat: 23.1815, lng: 79.9864 },
  { name: 'Ludhiana', lat: 30.9010, lng: 75.8573 },
  { name: 'Ghaziabad', lat: 28.6692, lng: 77.4538 },
  { name: 'Noida', lat: 28.5355, lng: 77.3910 },
  { name: 'Faridabad', lat: 28.4089, lng: 77.3178 },
  { name: 'Gurugram', lat: 28.4595, lng: 77.0266 },
  { name: 'Kolhapur', lat: 16.7050, lng: 74.2433 },
  { name: 'Solapur', lat: 17.6599, lng: 75.9064 },
  { name: 'Belgaum', lat: 15.8497, lng: 74.4977 },
  { name: 'Nellore', lat: 14.4426, lng: 79.9865 },
  { name: 'Tirupati', lat: 13.6288, lng: 79.4192 },
  { name: 'Kurnool', lat: 15.8281, lng: 78.0373 },
  { name: 'Rajahmundry', lat: 17.0005, lng: 81.8040 },
  { name: 'Warangal', lat: 17.9689, lng: 79.5941 },
]

/**
 * Auto-detect major cities along an ORS road polyline.
 * Samples the polyline and finds MAJOR_CITIES within ~50 km of the route.
 * Returns city names sorted by their position along the route.
 */
function findCitiesAlongRoute(polyline, originCity, destCity, maxCount = 5) {
  if (!polyline || polyline.length < 5) return []

  const THRESHOLD = 0.5   // ~55 km in degrees (approximate)
  const origin = (originCity || '').toLowerCase()
  const dest = (destCity || '').toLowerCase()

  const found = []

  for (const city of MAJOR_CITIES) {
    // Skip origin and destination cities
    if (city.name.toLowerCase() === origin) continue
    if (city.name.toLowerCase() === dest) continue
    if (city.name.toLowerCase().includes(origin)) continue
    if (city.name.toLowerCase().includes(dest)) continue

    // Find the closest polyline point to this city
    let minDist = Infinity
    let bestIdx = 0
    for (let i = 0; i < polyline.length; i++) {
      const [lat, lng] = polyline[i]
      const d = Math.hypot(lat - city.lat, lng - city.lng)
      if (d < minDist) { minDist = d; bestIdx = i }
    }

    if (minDist <= THRESHOLD) {
      found.push({ name: city.name, routeIdx: bestIdx, dist: minDist })
    }
  }

  // Sort by position along the route
  found.sort((a, b) => a.routeIdx - b.routeIdx)

  // Deduplicate: skip cities too close in routeIdx to each other
  const minGap = Math.floor(polyline.length * 0.08)
  const result = []
  for (const city of found) {
    if (result.length >= maxCount) break
    const last = result[result.length - 1]
    if (last && (city.routeIdx - last.routeIdx) < minGap) continue
    result.push(city)
  }

  return result.map(c => c.name)
}

/**
 * Build a merged timeline from DB events + live computed data + upcoming steps.
 * routePolyline: ORS polyline [[lat,lng],...] for auto city detection
 */
function buildTimeline(shipment, dbEvents, liveProgress, liveStatus, liveLocation, eta, routePolyline, optimizationData) {
  const steps = []

  // ── Step helpers ───────────────────────────────────────────────────────
  const EVENT_META = {
    order_placed: { icon: '📦', label: 'Order Placed' },
    order_confirmed: { icon: '📋', label: 'Order Confirmed' },
    picked_up: { icon: '📦', label: 'Package Picked Up' },
    route_initialized: { icon: '🗺️', label: 'Route Configured' },
    waypoint_reached: { icon: '📍', label: 'Waypoint Reached' },
    status_update: { icon: '🔄', label: 'Status Updated' },
    delivered: { icon: '✅', label: 'Delivered' },
  }

  // Find key DB events
  const orderEv = dbEvents.find(e => e.event_type === 'order_placed')
  const deliveryEv = dbEvents.find(e => e.event_type === 'delivered')

  // 1️⃣ Order Placed (always show)
  steps.push({
    id: 'order_placed',
    icon: '📦',
    label: 'Order Placed',
    time: orderEv?.timestamp ?? null,
    desc: 'Shipment created and confirmed in the system.',
    state: 'done',
  })

  // 2️⃣ Order Confirmed (~5 min after order)
  if (orderEv) {
    const t = new Date(new Date(orderEv.timestamp).getTime() + 5 * 60 * 1000).toISOString()
    steps.push({
      id: 'confirmed',
      icon: '📋',
      label: 'Order Confirmed',
      time: t,
      desc: 'Carrier accepted the shipment.',
      state: 'done',
    })
  }

  // 3️⃣ Package Picked Up (~1.5 h after order, if progress started)
  if (orderEv && liveProgress >= 5) {
    const t = new Date(new Date(orderEv.timestamp).getTime() + 90 * 60 * 1000).toISOString()
    steps.push({
      id: 'picked_up',
      icon: '📦',
      label: 'Package Picked Up',
      time: t,
      desc: `Package collected from ${shipment.origin_city} warehouse.`,
      state: 'done',
    })
  }

  // 3b️⃣ Intermediate cities:
  //    Priority 1: Admin-set waypoints (most accurate, manually configured)
  //    Priority 2: Auto-detected from ORS polyline (works without admin setup)
  const allWaypoints = shipment.route_waypoints || []
  const adminMiddle = allWaypoints.slice(1, allWaypoints.length - 1)
  const autoCities = adminMiddle.length === 0
    ? findCitiesAlongRoute(routePolyline, shipment.origin_city, shipment.destination_city)
    : []

  // Build intermediate step list
  if (adminMiddle.length > 0) {
    // Admin waypoints — show with accurate status
    adminMiddle.forEach((wp, i) => {
      const isDone = wp.status === 'completed'
      const isCurrent = wp.status === 'current'
      steps.push({
        id: `wp_${i}_${wp.city}`,
        icon: isDone ? '✅' : isCurrent ? '🚚' : '📍',
        label: wp.city,
        time: null,
        desc: isDone ? `Shipment passed through ${wp.city}.`
          : isCurrent ? `Truck is currently at ${wp.city}.`
            : `Upcoming stop: ${wp.city}.`,
        state: isDone ? 'done' : isCurrent ? 'current' : 'upcoming',
      })
    })
  } else if (autoCities.length > 0) {
    // Auto-detected cities from ORS polyline
    autoCities.forEach((cityName, i) => {
      // Determine if truck has passed this city based on progress fraction
      const cityFrac = (i + 1) / (autoCities.length + 1)  // 0..1
      const cityPct = Math.round(cityFrac * 100)
      const isDone = liveProgress >= cityPct + 8
      const isCurrent = !isDone && liveProgress >= cityPct - 8
      steps.push({
        id: `auto_${i}_${cityName}`,
        icon: isDone ? '✅' : isCurrent ? '🚚' : '📍',
        label: cityName,
        time: null,
        desc: isDone ? `Shipment passed through ${cityName}.`
          : isCurrent ? `Truck is near ${cityName}.`
            : `Passing through ${cityName}.`,
        state: isDone ? 'done' : isCurrent ? 'current' : 'upcoming',
      })
    })
  }

  // DB waypoint_reached events (with real timestamps, avoid duplicates)
  dbEvents
    .filter(e => e.event_type === 'waypoint_reached')
    .forEach(e => {
      const alreadyAdded = steps.some(s => s.label === e.location || s.label === `Arrived at ${e.location}`)
      if (!alreadyAdded) {
        steps.push({
          id: `wp_ev_${e.location}`,
          icon: '📍',
          label: `Arrived at ${e.location}`,
          time: e.timestamp,
          desc: e.description,
          state: 'done',
        })
      }
    })

  // 4️⃣ In Transit — LIVE step (current position, ETA, progress)
  const isActive = liveStatus === 'in_transit' || liveStatus === 'processing' || liveStatus === 'delayed'
  if (isActive && liveProgress > 0 && liveProgress < 100) {
    steps.push({
      id: 'in_transit_live',
      icon: '🚚',
      label: 'In Transit',
      time: null,
      desc: null,
      state: liveStatus === 'delayed' ? 'delayed' : 'current',
      isLive: true,
      liveLocation,
      liveProgress,
      eta,
    })
  }

  // 5️⃣ AI Risk Detected
  const isHighRisk = shipment.risk_level === 'High' || shipment.risk_level === 'Critical'
  const routeUpdated = optimizationData && optimizationData.original_route?.id !== optimizationData.selected_route?.id
  
  if ((isHighRisk || routeUpdated) && liveProgress > 0 && liveProgress < 100) {
    if (routeUpdated) {
        steps.push({
          id: 'ai_risk',
          icon: '⚠️',
          label: 'AI Risk Detected',
          time: null,
          desc: optimizationData.original_route?.suggestions?.[0] || `High delay probability detected on original route.`,
          state: 'alert',
        })
        steps.push({
          id: 'route_updated',
          icon: '🛣️',
          label: 'Route Updated',
          time: null,
          desc: optimizationData.reason,
          state: 'alert',
        })
    } else {
        const weatherTriggered = shipment.weather_risk_score > 0.5
        steps.push({
          id: 'ai_risk',
          icon: '⚠️',
          label: shipment.risk_level === 'Critical' ? 'Critical Risk Detected' : 'AI Risk Detected',
          time: null,
          desc: weatherTriggered
            ? `Weather disruption detected near route. ETA increased by ${shipment.predicted_delay_days.toFixed(1)} days.`
            : `High delay probability detected. Predicted delay: ${shipment.predicted_delay_days.toFixed(1)} days.`,
          state: 'alert',
        })
    }
  }

  // 7️⃣ Reached Destination City — upcoming or done
  if (liveStatus === 'delivered') {
    steps.push({
      id: 'reached_dest',
      icon: '📍',
      label: `Reached ${shipment.destination_city}`,
      time: deliveryEv?.timestamp ?? null,
      desc: `Shipment reached ${shipment.destination_city}.`,
      state: 'done',
    })
  } else if (liveStatus !== 'cancelled') {
    steps.push({
      id: 'reached_dest',
      icon: '📍',
      label: `Reaching ${shipment.destination_city}`,
      time: null,
      desc: `Expected arrival at ${shipment.destination_city}.`,
      state: 'upcoming',
    })
  }

  // 8️⃣ Delivered — upcoming or done
  if (liveStatus === 'delivered') {
    steps.push({
      id: 'delivered',
      icon: '✅',
      label: 'Delivered',
      time: deliveryEv?.timestamp ?? null,
      desc: 'Package delivered successfully.',
      state: 'done',
    })
  } else if (liveStatus !== 'cancelled') {
    steps.push({
      id: 'delivered',
      icon: '✅',
      label: 'Delivered',
      time: null,
      desc: 'Package will be delivered to the recipient.',
      state: 'upcoming',
    })
  }

  return steps
}

/** Single step in the journey timeline */
function TimelineStep({ step, isLast, shipment }) {
  const STATE = {
    done: { dot: 'bg-emerald-500 border-emerald-400', line: 'bg-emerald-500/40', text: 'text-emerald-400', ring: 'ring-emerald-500/30' },
    current: { dot: 'bg-brand-500 border-brand-400', line: 'bg-brand-500/40', text: 'text-brand-300', ring: 'ring-brand-500/40' },
    delayed: { dot: 'bg-amber-500 border-amber-400', line: 'bg-amber-500/40', text: 'text-amber-400', ring: 'ring-amber-500/40' },
    alert: { dot: 'bg-orange-500 border-orange-400', line: 'bg-orange-500/40', text: 'text-orange-400', ring: 'ring-orange-500/30' },
    upcoming: { dot: 'bg-slate-600 border-slate-500', line: 'bg-slate-700', text: 'text-slate-500', ring: 'ring-slate-600/20' },
  }
  const s = STATE[step.state] || STATE.upcoming

  return (
    <div className="flex gap-4">
      {/* Left: dot + vertical line */}
      <div className="flex flex-col items-center">
        <div className={`flex-shrink-0 w-9 h-9 rounded-full border-2 ${s.dot} ring-4 ${s.ring}
          flex items-center justify-center text-lg
          ${step.state === 'current' ? 'animate-pulse' : ''}`}>
          <span className="text-base leading-none">{step.icon}</span>
        </div>
        {!isLast && (
          <div className={`w-0.5 flex-1 mt-1 min-h-[28px] rounded-full ${s.line}`} />
        )}
      </div>

      {/* Right: content */}
      <div className={`pb-6 flex-1 min-w-0 ${isLast ? '' : ''}`}>
        {/* Header row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
          <h4 className={`text-sm font-bold ${step.state === 'upcoming' ? 'text-slate-500' : 'text-slate-100'
            }`}>
            {step.label}
            {step.state === 'current' && (
              <span className="ml-2 inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider
                bg-brand-500/20 text-brand-300 border border-brand-500/30 rounded-full px-2 py-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-brand-400 animate-pulse" /> LIVE
              </span>
            )}
            {step.state === 'delayed' && (
              <span className="ml-2 inline-flex items-center gap-1 text-[9px] font-semibold uppercase tracking-wider
                bg-amber-500/20 text-amber-400 border border-amber-500/30 rounded-full px-2 py-0.5">
                ⚠ DELAYED
              </span>
            )}
          </h4>
          {step.time && (
            <span className="text-[10px] text-slate-500 font-mono flex-shrink-0">
              🕒 {new Date(step.time).toLocaleString('en-IN', {
                month: 'short', day: 'numeric', year: 'numeric',
                hour: '2-digit', minute: '2-digit'
              })}
            </span>
          )}
          {step.state === 'upcoming' && !step.time && (
            <span className="text-[10px] text-slate-600 font-mono">Upcoming</span>
          )}
        </div>

        {/* Description */}
        {step.desc && (
          <p className={`text-xs leading-relaxed ${step.state === 'alert' ? 'text-orange-300' :
            step.state === 'upcoming' ? 'text-slate-600' : 'text-slate-400'
            }`}>
            {step.desc}
          </p>
        )}

        {/* LIVE data cards — only for in_transit_live step */}
        {step.isLive && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {/* Current Location */}
            <div className="flex flex-col gap-0.5 p-2.5 rounded-xl bg-brand-500/10 border border-brand-500/20">
              <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold">📍 Current Location</span>
              <p className="text-xs font-bold text-white leading-tight">{step.liveLocation}</p>
            </div>
            {/* Destination */}
            <div className="flex flex-col gap-0.5 p-2.5 rounded-xl bg-slate-700/50 border border-slate-600/30">
              <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold">🎯 Destination</span>
              <p className="text-xs font-bold text-white leading-tight">{shipment.destination_city}</p>
            </div>
            {/* ETA */}
            <div className="flex flex-col gap-0.5 p-2.5 rounded-xl bg-slate-700/50 border border-slate-600/30">
              <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold">🕒 ETA</span>
              <p className={`text-xs font-bold leading-tight ${step.eta?.color ?? 'text-slate-300'}`}>
                {step.eta?.label ?? '—'}
              </p>
            </div>
            {/* Progress */}
            <div className="flex flex-col gap-0.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
              <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold">🚚 Progress</span>
              <p className="text-xs font-bold text-white leading-tight">{step.liveProgress}%</p>
            </div>
          </div>
        )}

        {/* Progress bar for live step */}
        {step.isLive && (
          <div className="mt-2">
            <div className="h-1.5 rounded-full bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-all duration-700"
                style={{ width: `${step.liveProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
export default function TrackPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const trackingParam = searchParams.get('tracking_number') || ''
  const idParam = searchParams.get('id') || ''

  const [searchQuery, setSearchQuery] = useState(trackingParam)
  const [shipment, setShipment] = useState(null)
  const [events, setEvents] = useState([])
  const [weather, setWeather] = useState(null)
  const [route, setRoute] = useState(null)
  const [news, setNews] = useState([])
  const [loading, setLoading] = useState(false)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [routeLoading, setRouteLoading] = useState(false)
  const [newsLoading, setNewsLoading] = useState(false)
  const [predRunning, setPredRunning] = useState(false)
  const [latestPred, setLatestPred] = useState(null)
  const [error, setError] = useState('')
  const [optimizationData, setOptimizationData] = useState(null)
  const [activeMapRoute, setActiveMapRoute] = useState('selected')
  const [showAlternatives, setShowAlternatives] = useState(false)

  // ── Derived live values ──────────────────────────────────────────────────
  const liveProgress = useMemo(() => {
    return shipment?.progress !== undefined && shipment?.progress !== null ? shipment.progress : computeProgress(shipment)
  }, [shipment])
  const liveStatus = useMemo(() => {
    return shipment?.status || deriveStatus(shipment, liveProgress)
  }, [shipment, liveProgress])
  const liveLocation = useMemo(() => {
    return shipment?.current_location || deriveLocation(shipment, liveProgress, route?.polyline)
  }, [shipment, liveProgress, route])
  const eta = useMemo(() => {
    return formatRemainingETA(shipment?.remaining_eta, shipment?.status) || computeETA(shipment, liveProgress, route)
  }, [shipment, liveProgress, route])
  const isActiveRoute = useMemo(() => {
    return route && shipment?.selected_route &&
      route.distance_km === shipment.selected_route.distance_km &&
      route.duration_hours === shipment.selected_route.duration_hours
  }, [route, shipment])
  const availableRoutes = useMemo(() => {
    if (!optimizationData) return []
    const routesList = []
    
    // 1. AI Recommended (selected_route)
    if (optimizationData.selected_route) {
      routesList.push({
        key: 'selected',
        label: 'AI Recommended Route',
        route: optimizationData.selected_route,
        isAI: true
      })
    }
    // 2. Original (original_route) - if different from selected_route
    if (optimizationData.original_route) {
      const isSame = optimizationData.selected_route && 
                     optimizationData.original_route.distance_km === optimizationData.selected_route.distance_km &&
                     optimizationData.original_route.duration_hours === optimizationData.selected_route.duration_hours
      if (!isSame) {
        routesList.push({
          key: 'original',
          label: 'Original Route',
          route: optimizationData.original_route,
          isAI: false
        })
      }
    }
    
    // 3. Alternatives (alternative_routes)
    if (optimizationData.alternative_routes) {
      optimizationData.alternative_routes.forEach((alt, idx) => {
        routesList.push({
          key: `alt_${idx}`,
          label: `Alternative Route ${idx + 1}`,
          route: alt,
          isAI: false,
          altIndex: idx
        })
      })
    }
    
    return routesList
  }, [optimizationData, showAlternatives])

  // Auto-refresh shipment status silently
  useEffect(() => {
    if (!shipment?.tracking_number) return;
    const interval = setInterval(() => {
      shipmentsAPI.track(shipment.tracking_number)
        .then(res => {
          setShipment(prev => ({ ...prev, ...res.data }));
        })
        .catch(() => { });
    }, 30000);
    return () => clearInterval(interval);
  }, [shipment?.tracking_number]);

  // Truck position on polyline
  const truckPos = useMemo(() => {
    if (shipment?.current_lat !== undefined && shipment?.current_lat !== null &&
        shipment?.current_lng !== undefined && shipment?.current_lng !== null) {
      return [shipment.current_lat, shipment.current_lng]
    }
    if (!route?.polyline?.length || liveProgress < 0) return null
    return interpolatePolyline(route.polyline, liveProgress / 100)
  }, [route, liveProgress, shipment])

  // Remaining distance
  const remDistance = useMemo(() => {
    if (!route?.distance_km) return null
    const rem = route.distance_km * (1 - liveProgress / 100)
    return `${rem.toFixed(0)} km`
  }, [route, liveProgress])

  // ── Load by tracking_number param ────────────────────────────────────────
  useEffect(() => { if (trackingParam) handleSearch(trackingParam) }, [trackingParam])

  // ── Load by ?id= param (from PlaceOrderPage) ─────────────────────────────
  useEffect(() => {
    if (idParam && !trackingParam) loadById(idParam)
  }, [idParam])

  const loadById = async (id) => {
    setLoading(true); setError(''); setShipment(null); setEvents([])
    setWeather(null); setRoute(null); setLatestPred(null); setNews([])
    setShowAlternatives(false)
    try {
      const [shipRes, eventRes] = await Promise.all([
        shipmentsAPI.get(id),
        shipmentsAPI.events(id).catch(() => ({ data: [] })),
      ])
      const s = shipRes.data
      setShipment(s)
      setSearchQuery(s.tracking_number)
      setEvents(eventRes.data || [])
      fetchWeatherAndRoute(s)
      fetchNews(s.destination_city)
      predictionsAPI.byShipment(s.id).then(r => {
        if (r.data?.length) setLatestPred(r.data[0])
      }).catch(() => { })
    } catch (err) {
      setError(err.response?.data?.detail || 'Shipment not found or access denied.')
    } finally {
      setLoading(false)
    }
  }

  const handleSearch = async (trackingNum) => {
    if (!trackingNum.trim()) return
    setLoading(true); setError(''); setShipment(null); setEvents([])
    setWeather(null); setRoute(null); setLatestPred(null); setNews([])
    setShowAlternatives(false)
    try {
      const [shipRes, eventRes] = await Promise.all([
        shipmentsAPI.track(trackingNum.trim()),
        shipmentsAPI.track(trackingNum.trim())
          .then(r => shipmentsAPI.events(r.data.id))
          .catch(() => ({ data: [] })),
      ])
      const s = shipRes.data
      setShipment(s)
      setEvents(eventRes.data || [])
      fetchWeatherAndRoute(s)
      fetchNews(s.destination_city)
      predictionsAPI.byShipment(s.id).then(r => {
        if (r.data?.length) setLatestPred(r.data[0])
      }).catch(() => { })
    } catch (err) {
      setError(err.response?.data?.detail || 'Tracking number not found or access denied.')
    } finally {
      setLoading(false)
    }
  }

  const fetchNews = async (city) => {
    if (!city) return
    setNewsLoading(true)
    try {
      const r = await newsAPI.city(city, 6)
      setNews(r.data.articles || [])
    } catch { }
    finally { setNewsLoading(false) }
  }

  const fetchWeatherAndRoute = async (s) => {
    setWeatherLoading(true)
    try {
      const [wRes, rRes] = await Promise.all([
        weatherAPI.shipment(s.origin_city, s.origin_country, s.destination_city, s.destination_country).catch(() => ({ data: null })),
        routesAPI.optimize({
          shipment_id: s.id,
          origin_lat: s.origin_lat,
          origin_lng: s.origin_lng,
          dest_lat: s.destination_lat,
          dest_lng: s.destination_lng,
          origin_city: s.origin_city,
          origin_country: s.origin_country,
          dest_city: s.destination_city,
          dest_country: s.destination_country,
        }).catch(() => ({ data: null }))
      ])
      if (wRes.data) setWeather(wRes.data)
      if (rRes.data) {
        setOptimizationData(rRes.data)
        setRoute(rRes.data.selected_route)
        setActiveMapRoute('selected')
      } else {
        const fallback = await routesAPI.byCity(s.origin_city, s.destination_city).catch(() => ({ data: null }))
        if (fallback.data) setRoute(fallback.data)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setWeatherLoading(false)
    }
  }

  const handleRouteSwitch = (mode, idx = 0) => {
    setActiveMapRoute(mode === 'alternative' ? `alt_${idx}` : mode)
    if (!optimizationData) return
    if (mode === 'original') setRoute(optimizationData.original_route)
    else if (mode === 'selected') setRoute(optimizationData.selected_route)
    else if (mode === 'alternative') setRoute(optimizationData.alternative_routes[idx])
  }

  const handleApplyRoute = async (routeKey) => {
    if (!shipment) return
    try {
      const response = await shipmentsAPI.selectRoute(shipment.id, routeKey)
      if (response.data) {
        setShipment(response.data)
        toast.success("Successfully switched route!")
        if (routeKey === 'selected') setRoute(response.data.recommended_route || response.data.selected_route)
        else if (routeKey === 'original') setRoute(response.data.original_route)
        else if (routeKey.startsWith('alt_')) {
          const idx = parseInt(routeKey.split('_')[1])
          setRoute(response.data.alternative_routes[idx])
        }
        setActiveMapRoute(routeKey)
      }
    } catch (err) {
      console.error(err)
      toast.error("Failed to switch route")
    }
  }

  const handleRunPrediction = async () => {
    if (!shipment) return
    setPredRunning(true)
    try {
      const r = await predictionsAPI.run(shipment.id)
      setLatestPred(r.data)
      toast.success('AI prediction updated!')
    } catch {
      toast.error('Failed to run prediction')
    } finally {
      setPredRunning(false)
    }
  }

  const onSubmit = (e) => { e.preventDefault(); setSearchParams({ tracking_number: searchQuery }) }
  const getModeIcon = (mode) => ({ air: '✈️', sea: '🚢', road: '🚛', rail: '🚂' }[mode] || '📦')
  const hasCoords = shipment?.origin_lat && shipment?.destination_lat

  // Progress bar color
  const progressColor = liveStatus === 'delayed' ? 'from-amber-500 to-orange-400'
    : liveStatus === 'delivered' ? 'from-emerald-500 to-green-400'
      : 'from-brand-500 to-emerald-400'

  return (
    <AppLayout title="Track Shipment">
      <div className="space-y-6 animate-slide-up max-w-7xl mx-auto">
        <SectionHeader
          title="Live Shipment Tracking"
          subtitle="Real-time location, AI disruption risk, weather intelligence, and ORS route optimization."
        />

        {/* Search Bar */}
        <form onSubmit={onSubmit} className="card p-4 flex gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
            <input
              type="text"
              placeholder="Enter tracking number (e.g. SC-2026-XXXXXXXX)..."
              className="input pl-10"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary px-6" disabled={loading}>
            {loading ? <LoadingSpinner size="sm" /> : <><Search className="w-4 h-4" /> Track</>}
          </button>
        </form>

        {loading && (
          <div className="flex h-64 items-center justify-center">
            <LoadingSpinner size="lg" text="Fetching shipment data..." />
          </div>
        )}

        {error && (
          <div className="card p-6 border-red-500/20 bg-red-500/5 text-center flex flex-col items-center">
            <AlertTriangle className="w-8 h-8 text-red-500 mb-2" />
            <h4 className="text-sm font-semibold text-slate-200">{error}</h4>
            <p className="text-xs text-slate-500 mt-1">Check your tracking number and try again.</p>
          </div>
        )}

        {!loading && !error && !shipment && (
          <div className="card p-6">
            <EmptyState
              icon={<Compass className="w-8 h-8 text-slate-400" />}
              title="No active tracking session"
              description="Enter a valid tracking number above, or choose Track from your shipments list."
            />
          </div>
        )}

        {!loading && !error && shipment && (
          <div className="space-y-6">

            {/* ── Status Card ────────────────────────────────────────── */}
            <div className="card p-5 space-y-4">

              {/* Row 1: Tracking # + badges */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] text-slate-500 font-mono uppercase font-semibold">Tracking ID</span>
                  <h2 className="text-lg font-mono text-brand-400 font-bold">{shipment.tracking_number}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={liveStatus} />
                  <RiskBadge level={shipment.risk_level} />
                  <span className="text-sm">{getModeIcon(shipment.transport_mode)}</span>
                </div>
              </div>

              {/* Status step progress */}
              <StatusProgressBar status={liveStatus} />

              {/* ── 4-KPI grid: Location / Progress / ETA / Distance ── */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {/* Current Location */}
                <div className="flex flex-col gap-1 p-3 rounded-xl bg-brand-500/10 border border-brand-500/20">
                  <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5" /> Current Location
                  </span>
                  <p className="text-sm font-bold text-white leading-tight">{liveLocation}</p>
                </div>

                {/* Progress % */}
                <div className="flex flex-col gap-1 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                  <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold">🚚 Progress</span>
                  <p className={`text-sm font-bold ${liveStatus === 'delayed' ? 'text-amber-400' :
                    liveProgress === 100 ? 'text-emerald-400' : 'text-white'
                    }`}>{liveProgress}%</p>
                </div>

                {/* ETA Remaining */}
                <div className="flex flex-col gap-1 p-3 rounded-xl bg-slate-700/40 border border-slate-600/30">
                  <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold flex items-center gap-1">
                    <Clock className="w-2.5 h-2.5" /> ETA Remaining
                  </span>
                  <p className={`text-sm font-bold ${eta?.color ?? 'text-slate-300'}`}>
                    {eta?.label ?? '—'}
                  </p>
                  {liveStatus === 'delayed' && (
                    <span className="text-[9px] text-amber-400 font-semibold">+{shipment.predicted_delay_days.toFixed(1)}d delay</span>
                  )}
                </div>

                {/* Remaining Distance */}
                <div className="flex flex-col gap-1 p-3 rounded-xl bg-slate-700/40 border border-slate-600/30">
                  <span className="text-[9px] text-slate-500 uppercase tracking-wider font-semibold flex items-center gap-1">
                    <TrendingUp className="w-2.5 h-2.5" /> Remaining Dist.
                  </span>
                  <p className="text-sm font-bold text-slate-200">
                    {routeLoading ? '...' : (remDistance ?? '—')}
                  </p>
                </div>
              </div>

              {/* Progress bar (origin → destination) */}
              <div>
                <div className="flex justify-between mb-1.5">
                  <span className="text-[10px] text-slate-500">{shipment.origin_city}</span>
                  <span className="text-[10px] text-slate-500">{shipment.destination_city}</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-700 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${progressColor} transition-all duration-700`}
                    style={{ width: `${liveProgress}%` }}
                  />
                </div>
              </div>

              {/* Waypoint step indicators */}
              {shipment.route_waypoints?.length > 0 && (
                <div className="flex items-center gap-1 overflow-x-auto pb-1">
                  {shipment.route_waypoints.map((wp, i) => {
                    const isDone = wp.status === 'completed'
                    const isCurrent = wp.status === 'current'
                    return (
                      <div key={i} className="flex items-center gap-1 flex-shrink-0">
                        <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-semibold border ${isDone ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400' :
                          isCurrent ? 'bg-brand-500/20 border-brand-500/40 text-brand-300' :
                            'bg-slate-700/40 border-slate-600/30 text-slate-500'
                          }`}>
                          <span>{isDone ? '✓' : isCurrent ? '🚚' : '○'}</span>
                          <span>{wp.city}</span>
                        </div>
                        {i < shipment.route_waypoints.length - 1 && (
                          <span className="text-slate-600 text-xs">→</span>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Carrier info row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1 border-t border-surface-border">
                <div>
                  <span className="text-xs text-slate-500">Carrier</span>
                  <p className="text-sm font-semibold text-slate-200">{shipment.carrier || '—'}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Transport</span>
                  <p className="text-sm font-semibold text-slate-200 capitalize">{shipment.transport_mode}</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Weight / Volume</span>
                  <p className="text-sm font-semibold text-slate-200">{shipment.weight_kg} kg / {shipment.volume_cbm ?? '—'} CBM</p>
                </div>
                <div>
                  <span className="text-xs text-slate-500">Est. Transit</span>
                  <p className="text-sm font-semibold text-slate-200">{shipment.estimated_days ?? '—'} days</p>
                </div>
              </div>
            </div>

            {/* ── Main 3-column grid ─────────────────────────────────── */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

              {/* LEFT: Map + Weather + Timeline */}
              <div className="xl:col-span-2 space-y-6">

                {/* Route Map */}
                <div className="card overflow-hidden" style={{ boxShadow: '0 8px 32px rgba(59,130,246,0.15)' }}>
                  {/* Header */}
                  <div className="px-5 py-3.5 border-b border-surface-border flex flex-col md:flex-row md:items-center justify-between gap-4 bg-slate-800/70">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Route className="w-4 h-4 text-brand-400" />
                      Route Map
                      {routeLoading && (
                        <span className="text-[10px] text-slate-500 font-normal flex items-center gap-1">
                          <LoadingSpinner size="sm" /> Calculating route…
                        </span>
                      )}
                    </h3>
                    
                    {/* Route Switcher Tabs */}
                    {availableRoutes.length > 1 && (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 bg-surface-border/20 p-1 border border-surface-border/50 rounded-lg">
                          {availableRoutes.map(item => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => {
                                if (item.key === 'selected') handleRouteSwitch('selected')
                                else if (item.key === 'original') handleRouteSwitch('original')
                                else if (item.key.startsWith('alt_')) handleRouteSwitch('alternative', item.altIndex)
                              }}
                              className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                                activeMapRoute === item.key
                                  ? item.isAI
                                    ? 'bg-brand-500 text-white shadow-glow'
                                    : 'bg-slate-700 text-slate-200 border border-slate-600'
                                  : 'text-slate-400 hover:text-slate-200'
                              }`}
                            >
                              {item.isAI ? '🛡️ ' : ''}{item.label}
                            </button>
                          ))}
                        </div>
                        
                        {!isActiveRoute && (
                          <button
                            type="button"
                            onClick={() => handleApplyRoute(activeMapRoute)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-white shadow-glow transition-all"
                          >
                            Apply Route
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {hasCoords ? (
                    <div style={{ height: '520px', position: 'relative' }}>
                      {/* Route info pills */}
                      {route && (
                        <div style={{
                          position: 'absolute', bottom: 16, left: '50%',
                          transform: 'translateX(-50%)',
                          zIndex: 1000, display: 'flex', gap: '10px',
                          pointerEvents: 'none',
                        }}>
                          <div style={{
                            background: 'rgba(15,23,42,0.92)', backdropFilter: 'blur(12px)',
                            border: '1px solid rgba(59,130,246,0.35)', borderRadius: '999px',
                            padding: '7px 16px', display: 'flex', alignItems: 'center', gap: '6px',
                            boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
                          }}>
                            <span style={{ fontSize: '14px' }}>🕐</span>
                            <span style={{ color: '#fff', fontWeight: 700, fontSize: '14px' }}>
                              {route.duration_hours} hr
                            </span>
                          </div>
                          <div style={{
                            background: 'rgba(15,23,42,0.92)', backdropFilter: 'blur(12px)',
                            border: '1px solid rgba(59,130,246,0.35)', borderRadius: '999px',
                            padding: '7px 16px', display: 'flex', alignItems: 'center', gap: '6px',
                            boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
                          }}>
                            <span style={{ fontSize: '14px' }}>📍</span>
                            <span style={{ color: '#fff', fontWeight: 700, fontSize: '14px' }}>
                              {route.distance_km} km
                            </span>
                          </div>
                        </div>
                      )}

                      <MapContainer
                        center={[shipment.origin_lat, shipment.origin_lng]}
                        zoom={5}
                        style={{ height: '100%', width: '100%' }}
                        zoomControl={true}
                        className="z-0"
                      >
                        <TileLayer
                          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>'
                          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                        />

                        <MapBoundsController
                          origin={{ lat: shipment.origin_lat, lng: shipment.origin_lng }}
                          destination={{ lat: shipment.destination_lat, lng: shipment.destination_lng }}
                          polyline={route?.polyline}
                        />

                        {/* ── Active & Inactive routes visualization ── */}
                        {availableRoutes.map(item => {
                          const isActive = activeMapRoute === item.key
                          const isRoad = item.route.route_type === 'road'
                          
                          if (!item.route.polyline || item.route.polyline.length < 2) return null
                          
                          // Determine colors, weights, opacities based on spec
                          let color = '#3b82f6'
                          let weight = isActive ? 7 : 3
                          let opacity = isActive ? 1.0 : 0.4
                          
                          if (item.key === 'selected') {
                            color = '#3b82f6' // AI Recommended (Blue)
                          } else if (item.key === 'original') {
                            color = '#f97316' // Original (Orange)
                          } else {
                            color = '#8b5cf6' // Alternatives (Purple/Grey)
                          }
                          
                          return (
                            <div key={item.key}>
                              {isActive && isRoad && (
                                <Polyline positions={item.route.polyline} pathOptions={{
                                  color: '#ffffff', weight: weight + 6, opacity: 0.3,
                                  lineCap: 'round', lineJoin: 'round',
                                }} />
                              )}
                              <Polyline 
                                positions={item.route.polyline} 
                                eventHandlers={{
                                  click: () => {
                                    if (item.key === 'selected') handleRouteSwitch('selected')
                                    else if (item.key === 'original') handleRouteSwitch('original')
                                    else if (item.key.startsWith('alt_')) handleRouteSwitch('alternative', item.altIndex)
                                  }
                                }}
                                pathOptions={{
                                  color: color,
                                  weight: weight,
                                  opacity: opacity,
                                  lineCap: 'round', lineJoin: 'round',
                                  dashArray: isRoad ? undefined : '10 8'
                                }} 
                              />
                            </div>
                          )
                        })}

                        {/* Fallback when no multiple routes are available */}
                        {availableRoutes.length === 0 && route?.polyline?.length >= 2 && (
                          <>
                            <Polyline positions={route.polyline} pathOptions={{
                              color: '#1a73e8', weight: 7, opacity: 1.0,
                              lineCap: 'round', lineJoin: 'round',
                            }} />
                          </>
                        )}

                        {/* Origin marker — GREEN (A) */}
                        <Marker position={[shipment.origin_lat, shipment.origin_lng]} icon={originIcon}>
                          <Popup>
                            <div style={{ minWidth: 160 }}>
                              <p style={{ fontWeight: 700, marginBottom: 4 }}>🟢 Origin</p>
                              <p style={{ color: '#555', fontSize: 12 }}>{shipment.origin_city}, {shipment.origin_country}</p>
                              {route?.route_type === 'road' && (
                                <p style={{ color: '#1a73e8', fontSize: 11, marginTop: 4 }}>
                                  🛎 {route.distance_km} km • {route.duration_hours} hr drive
                                </p>
                              )}
                            </div>
                          </Popup>
                        </Marker>

                        {/* Destination marker — RED (B) */}
                        <Marker position={[shipment.destination_lat, shipment.destination_lng]} icon={destIcon}>
                          <Popup>
                            <div style={{ minWidth: 160 }}>
                              <p style={{ fontWeight: 700, marginBottom: 4 }}>🔴 Destination</p>
                              <p style={{ color: '#555', fontSize: 12 }}>{shipment.destination_city}, {shipment.destination_country}</p>
                            </div>
                          </Popup>
                        </Marker>

                        {/* Truck marker */}
                        {truckPos && (
                          <Marker position={truckPos} icon={truckIcon}>
                            <Popup>
                              <div style={{ minWidth: 200 }}>
                                <p style={{ fontWeight: 700, marginBottom: 8, fontSize: '14px', borderBottom: '1px solid #eee', paddingBottom: '4px' }}>
                                  🚚 Current Location
                                </p>
                                <div style={{ color: '#555', fontSize: 12, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>Progress:</span>
                                    <span style={{ fontWeight: 600 }}>{liveProgress.toFixed(1)}%</span>
                                  </div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>ETA:</span>
                                    <span style={{ fontWeight: 600 }}>{eta || 'Calculating...'}</span>
                                  </div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>Speed:</span>
                                    <span style={{ fontWeight: 600 }}>{shipment.transport_mode === 'sea' ? '46 km/h' : '65 km/h'}</span>
                                  </div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <span>Updated:</span>
                                    <span style={{ fontWeight: 600 }}>Just now</span>
                                  </div>
                                </div>
                                {liveStatus === 'delayed' && (
                                  <p style={{ color: '#eab308', fontSize: 12, marginTop: 8, fontWeight: 600 }}>⚠️ Halted due to risk</p>
                                )}
                              </div>
                            </Popup>
                          </Marker>
                        )}
                      </MapContainer>
                    </div>
                  ) : (
                    <div className="h-48 flex items-center justify-center text-slate-500 text-sm">
                      <MapPin className="w-5 h-5 mr-2" /> Coordinates not available for this shipment
                    </div>
                  )}
                </div>

                {/* ── Route Details Panel ── */}
                {route && (
                  <div className="card p-5 space-y-4 border border-surface-border">
                    <div className="flex items-center justify-between border-b border-surface-border pb-3">
                      <div>
                        <span className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Selected Route</span>
                        <h4 className="text-base font-bold text-white">
                          {activeMapRoute === 'selected' ? 'AI Recommended Route' :
                           activeMapRoute === 'original' ? 'Original (Fastest) Route' :
                           `Alternative Route ${activeMapRoute.split('_')[1] ? parseInt(activeMapRoute.split('_')[1]) + 1 : 1}`}
                        </h4>
                      </div>
                      
                      {activeMapRoute === 'selected' && (
                        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-xs font-bold text-emerald-400">
                          ✓ AI Recommended
                        </div>
                      )}
                    </div>
                    
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-4 text-xs">
                      <div>
                        <span className="text-slate-500 block">Distance</span>
                        <p className="text-sm font-bold text-slate-200">{route.distance_km} km</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">ETA</span>
                        <p className="text-sm font-bold text-slate-200">{route.duration_hours} hrs</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Traffic Level</span>
                        <p className={`text-sm font-bold ${
                          route.traffic_level === 'High' ? 'text-red-400' :
                          route.traffic_level === 'Medium' ? 'text-amber-400' : 'text-emerald-400'
                        }`}>{route.traffic_level || 'Low'}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Traffic Delay</span>
                        <p className="text-sm font-bold text-slate-200">{route.traffic_delay || 0} mins</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Accidents</span>
                        <p className="text-sm font-bold text-slate-200">{route.accident_count || 0}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Weather Impact</span>
                        <p className={`text-sm font-bold ${
                          route.weather_score > 0.6 ? 'text-red-400' :
                          route.weather_score > 0.3 ? 'text-amber-400' : 'text-emerald-400'
                        }`}>
                          {route.weather_score > 0.6 ? 'High' : route.weather_score > 0.3 ? 'Moderate' : 'Low'}
                        </p>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs pt-3 border-t border-surface-border/50">
                      <div>
                        <span className="text-slate-500 block">News Severity</span>
                        <p className={`text-sm font-bold ${
                          route.news_severity >= 2 ? 'text-red-400' :
                          route.news_severity >= 1 ? 'text-amber-400' : 'text-emerald-400'
                        }`}>{route.news_severity >= 2 ? 'High (Accidents)' : route.news_severity >= 1 ? 'Moderate' : 'Low'}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Risk Score</span>
                        <p className="text-sm font-bold text-slate-200">{route.risk_score?.toFixed(0) || 0}/100</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Delay Probability</span>
                        <p className="text-sm font-bold text-slate-200">{((route.delay_probability || 0) * 100).toFixed(0)}%</p>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Risk Level</span>
                        <p className="text-sm font-bold text-slate-200">{route.risk_level || 'Low'}</p>
                      </div>
                    </div>

                    {activeMapRoute === 'selected' && (
                      <div className="p-3.5 bg-emerald-500/5 border border-emerald-500/20 rounded-xl space-y-2">
                        <span className="text-xs font-bold text-emerald-400">AI Recommendation Reason:</span>
                        <ul className="list-disc pl-4 text-[11px] text-slate-400 space-y-1">
                          {optimizationData?.recommendation?.reason && optimizationData.recommendation.reason.length > 0 ? (
                            optimizationData.recommendation.reason.map((res, i) => (
                              <li key={i}>✓ {res}</li>
                            ))
                          ) : (
                            <>
                              <li>✓ Lower traffic congestion compared to original routes</li>
                              <li>✓ Better localized weather parameters along transit points</li>
                              <li>✓ Minimized active disruption and accident incidents</li>
                              <li>✓ Lower overall delay probability and risk metrics</li>
                            </>
                          )}
                        </ul>
                      </div>
                    )}

                    {optimizationData?.alternative_routes && optimizationData.alternative_routes.length > 0 && (
                      <div className="pt-2 flex justify-start">
                        {!showAlternatives ? (
                          <button
                            type="button"
                            onClick={() => setShowAlternatives(true)}
                            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-700 border border-slate-600/50 rounded-lg transition-all"
                          >
                            🛣 View Alternative Routes
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setShowAlternatives(false)
                              handleRouteSwitch('selected')
                            }}
                            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-700 border border-slate-600/50 rounded-lg transition-all"
                          >
                            Hide Alternative Routes
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* ── Route Comparison Panel ── */}
                {optimizationData && showAlternatives && availableRoutes.length > 1 && (
                  <div className="card p-5 space-y-4 border border-surface-border">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      📊 Route Comparison Matrix
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-surface-border text-slate-500">
                            <th className="py-2.5">Route</th>
                            <th className="py-2.5">Distance</th>
                            <th className="py-2.5">ETA</th>
                            <th className="py-2.5">Traffic</th>
                            <th className="py-2.5">Weather</th>
                            <th className="py-2.5">Risk Score</th>
                            <th className="py-2.5">Delay Probability</th>
                            <th className="py-2.5">Recommendation</th>
                            <th className="py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-surface-border/50">
                          {availableRoutes.map(item => {
                            const isRecommended = item.key === 'selected'
                            const isCurrentActive = shipment?.selected_route && 
                              item.route.distance_km === shipment.selected_route.distance_km &&
                              item.route.duration_hours === shipment.selected_route.duration_hours
                            return (
                              <tr
                                key={item.key}
                                className={`transition-colors ${
                                  isRecommended
                                    ? 'bg-emerald-500/5 text-emerald-300 font-semibold'
                                    : 'text-slate-300 hover:bg-surface-hover/30'
                                }`}
                              >
                                <td className="py-3 flex items-center gap-1.5">
                                  {isRecommended && <span className="text-emerald-400">★</span>}
                                  {item.label}
                                </td>
                                <td className="py-3">{item.route.distance_km} km</td>
                                <td className="py-3">{item.route.duration_hours} hrs</td>
                                <td className="py-3">{item.route.traffic_level || 'Low'}</td>
                                <td className="py-3">
                                  {item.route.weather_score > 0.6 ? 'High' : item.route.weather_score > 0.3 ? 'Moderate' : 'Low'}
                                </td>
                                <td className="py-3">{item.route.risk_score?.toFixed(0)}/100</td>
                                <td className="py-3">{((item.route.delay_probability || 0) * 100).toFixed(0)}%</td>
                                <td className="py-3">
                                  {isRecommended ? (
                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                      ✓ AI Recommended
                                    </span>
                                  ) : ''}
                                </td>
                                <td className="py-3 text-right">
                                  {isCurrentActive ? (
                                    <span className="inline-flex items-center px-2 py-1 rounded text-[10px] font-bold bg-brand-500/20 text-brand-300 border border-brand-500/30">
                                      Active Route
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleApplyRoute(item.key)}
                                      className="px-2.5 py-1 rounded text-[10px] font-bold bg-slate-700 hover:bg-slate-600 text-white border border-slate-600 transition-all"
                                    >
                                      Apply Route
                                    </button>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}




                {/* Weather Panels */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                    <CloudSun className="w-4 h-4 text-amber-400" /> Weather Intelligence
                    {weatherLoading && <LoadingSpinner size="sm" />}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <WeatherCard data={weather?.origin} label="Origin Weather" />
                    <WeatherCard data={weather?.destination} label="Destination Weather" />
                  </div>
                </div>

                {/* ── Smart Journey Timeline ─────────────────────────── */}
                <div className="card p-6">
                  <h3 className="text-sm font-semibold text-slate-200 mb-6 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-brand-400" />
                    Shipment Journey
                    <span className="text-[9px] font-semibold uppercase tracking-wider bg-brand-500/15 text-brand-400 border border-brand-500/25 rounded-full px-2 py-0.5">
                      {liveProgress}% Complete
                    </span>
                  </h3>

                  {/* Timeline steps — route?.polyline passed for auto city detection */}
                  <div className="space-y-0">
                    {buildTimeline(shipment, events, liveProgress, liveStatus, liveLocation, eta, route?.polyline, optimizationData)
                      .map((step, i, arr) => (
                        <TimelineStep
                          key={step.id}
                          step={step}
                          isLast={i === arr.length - 1}
                          shipment={shipment}
                        />
                      ))
                    }
                  </div>
                </div>
              </div>

              {/* RIGHT: AI Risk + News + Waypoints + Details */}
              <div className="space-y-5">

                {/* AI Risk Score Card */}
                <div className="card p-5 space-y-5 border-l-4 border-l-brand-500">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-5 h-5 text-brand-500" />
                      <h3 className="text-base font-bold text-white">AI Risk Analysis</h3>
                    </div>
                    <button
                      onClick={handleRunPrediction}
                      disabled={predRunning}
                      className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${predRunning ? 'animate-spin' : ''}`} />
                      {predRunning ? 'Running...' : 'Re-run AI'}
                    </button>
                  </div>

                  <div className="flex flex-col items-center text-center p-4 rounded-2xl bg-surface/50 border border-surface-border">
                    <span className="text-[10px] text-slate-500 font-semibold tracking-wider uppercase">Risk Score</span>
                    <div className="text-5xl font-extrabold text-white mt-1">
                      {(route?.risk_score ?? shipment.risk_score).toFixed(0)}
                      <span className="text-sm text-slate-500 font-normal">/100</span>
                    </div>
                    <div className="mt-2"><RiskBadge level={route?.risk_level ?? shipment.risk_level} /></div>
                  </div>

                  <div className="space-y-3">
                    {[
                      { label: 'Delay Probability', value: (route?.delay_probability ?? shipment.delay_probability) * 100, color: '#3b82f6' },
                      { label: 'Weather Risk', value: shipment.weather_risk_score * 100, color: '#f59e0b' },
                    ].map(m => (
                      <div key={m.label}>
                        <div className="flex justify-between text-xs text-slate-500 mb-1">
                          <span>{m.label}</span>
                          <span className="font-semibold text-slate-300">{m.value.toFixed(0)}%</span>
                        </div>
                        <div className="h-1.5 bg-surface rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${m.value}%`, backgroundColor: m.color }} />
                        </div>
                      </div>
                    ))}

                    <div className="glow-divider" />

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-surface/50 rounded-xl border border-surface-border text-center">
                        <Calendar className="w-4 h-4 text-brand-400 mx-auto mb-1" />
                        <span className="text-[9px] text-slate-500 block">Predicted Delay</span>
                        <p className="text-sm font-bold text-slate-200">{(route?.predicted_delay_days ?? shipment.predicted_delay_days).toFixed(1)} days</p>
                      </div>
                      <div className="p-3 bg-surface/50 rounded-xl border border-surface-border text-center">
                        <CloudSun className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                        <span className="text-[9px] text-slate-500 block">Weather Status</span>
                        <p className="text-sm font-bold text-slate-200">
                          {shipment.weather_risk_score > 0.6 ? 'High Risk' : shipment.weather_risk_score > 0.3 ? 'Moderate' : 'Clear'}
                        </p>
                      </div>
                    </div>

                    {/* Delay reason banner if high risk */}
                    {((route?.risk_level ?? shipment.risk_level) === 'High' || (route?.risk_level ?? shipment.risk_level) === 'Critical') && (
                      <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/25">
                        <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-amber-300">Truck Halted — High Risk</p>
                          <p className="text-[10px] text-amber-500 mt-0.5">
                            AI detected significant delay risk on this route. Truck progress is paused.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Preventive Actions */}
                {latestPred?.suggestions?.length > 0 && (
                  <div className="card p-5 space-y-3">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Lightbulb className="w-4 h-4 text-amber-400" /> Preventive Actions
                    </h3>
                    <div className="space-y-2">
                      {latestPred.suggestions.map((s, i) => (
                        <div key={i} className="text-xs text-slate-300 bg-surface/40 border border-surface-border rounded-xl px-3 py-2.5 leading-relaxed">
                          {s}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Destination News */}
                <div className="card p-5 space-y-4">
                  <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                    <Newspaper className="w-4 h-4 text-amber-400" />
                    {shipment.destination_city} Disruption News
                  </h3>
                  {newsLoading && (
                    <div className="space-y-3">
                      {[1, 2, 3].map(i => (
                        <div key={i} className="animate-pulse space-y-1.5">
                          <div className="h-3 bg-slate-700/60 rounded w-3/4" />
                          <div className="h-2.5 bg-slate-700/40 rounded w-full" />
                        </div>
                      ))}
                    </div>
                  )}
                  {!newsLoading && news.length === 0 && (
                    <p className="text-xs text-slate-500 text-center py-3">No disruption news found for this route.</p>
                  )}
                  {!newsLoading && news.length > 0 && (
                    <div className="space-y-3">
                      {news.map((article, i) => {
                        const uc = URGENCY_CONFIG[article.urgency] || URGENCY_CONFIG.low
                        return (
                          <div key={i} className={`rounded-xl p-3 border ${uc.bg} ${uc.border}`}>
                            <div className="flex items-start gap-2">
                              <span className={`mt-1 w-2 h-2 rounded-full flex-shrink-0 ${uc.dot}`} />
                              <div className="flex-1 min-w-0">
                                <p className="text-xs font-semibold text-slate-200 leading-snug line-clamp-2">{article.title}</p>
                                {article.description && (
                                  <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">{article.description}</p>
                                )}
                                <div className="flex items-center justify-between mt-1.5">
                                  <span className={`text-[9px] font-semibold uppercase tracking-wider ${uc.color}`}>{article.urgency}</span>
                                  {article.url && (
                                    <a href={article.url} target="_blank" rel="noreferrer"
                                      className="text-[9px] text-slate-500 hover:text-slate-300 flex items-center gap-0.5 transition-colors">
                                      Read <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                {/* Waypoint Journey Timeline */}
                {shipment.route_waypoints?.length > 0 && (
                  <div className="card p-5">
                    <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                      <span>🗺️</span> Journey Timeline
                    </h3>
                    <WaypointTimeline waypoints={shipment.route_waypoints} />
                  </div>
                )}

                {/* Shipment Details */}
                <div className="card p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-300">Shipment Details</h3>
                  <div className="space-y-2 text-xs">
                    {[
                      { label: 'Origin', value: `${shipment.origin_city}, ${shipment.origin_country}` },
                      { label: 'Destination', value: `${shipment.destination_city}, ${shipment.destination_country}` },
                      { label: 'Cargo Type', value: shipment.cargo_type },
                      { label: 'Created', value: formatDate(shipment.created_at) },
                      ...(shipment.shipped_at ? [{ label: 'Shipped', value: formatDate(shipment.shipped_at) }] : []),
                      ...(shipment.estimated_arrival ? [{ label: 'ETA', value: formatDate(shipment.estimated_arrival) }] : []),
                      ...(shipment.delivered_at ? [{ label: 'Delivered', value: formatDate(shipment.delivered_at) }] : []),
                    ].map(r => (
                      <div key={r.label} className="flex justify-between gap-2">
                        <span className="text-slate-500 shrink-0">{r.label}</span>
                        <span className="text-slate-300 text-right">{r.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}