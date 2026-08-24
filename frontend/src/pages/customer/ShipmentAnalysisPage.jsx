/**
 * ShipmentAnalysisPage — Full analysis view shown immediately after creating a shipment.
 *
 * Loads in parallel:
 *   1. Shipment data from DB (already saved with AI risk)
 *   2. Route info  → GET /api/routes/info   (distance, ETA)
 *   3. Weather     → GET /api/weather/shipment (origin + destination)
 *   4. City news   → GET /api/news/city?city=<destination> (traffic/accidents/floods)
 */
import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import AppLayout from '../../components/Layout/AppLayout'
import {
  MapPin, Clock, Thermometer, Wind, Droplets, Newspaper,
  AlertTriangle, CheckCircle2, TrendingUp, Package,
  Truck, ChevronRight, RefreshCw, ArrowRight, ShieldAlert,
  CloudRain, Zap, Navigation2, Info
} from 'lucide-react'
import { shipmentsAPI, weatherAPI, routesAPI, newsAPI, predictionsAPI } from '../../api'
import toast from 'react-hot-toast'

/* ─── helpers ───────────────────────────────────────────────────────────── */

const RISK_CONFIG = {
  Low:      { color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', bar: 'bg-emerald-500', icon: CheckCircle2 },
  Medium:   { color: 'text-yellow-400',  bg: 'bg-yellow-500/10',  border: 'border-yellow-500/30',  bar: 'bg-yellow-500',  icon: AlertTriangle },
  High:     { color: 'text-orange-400',  bg: 'bg-orange-500/10',  border: 'border-orange-500/30',  bar: 'bg-orange-500',  icon: AlertTriangle },
  Critical: { color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-red-500/30',     bar: 'bg-red-500',     icon: ShieldAlert },
}

const URGENCY_CONFIG = {
  critical: { color: 'text-red-400',    bg: 'bg-red-500/15',    dot: 'bg-red-500' },
  high:     { color: 'text-orange-400', bg: 'bg-orange-500/15', dot: 'bg-orange-500' },
  medium:   { color: 'text-yellow-400', bg: 'bg-yellow-500/15', dot: 'bg-yellow-500' },
  low:      { color: 'text-slate-400',  bg: 'bg-slate-700/40',  dot: 'bg-slate-500' },
}

function SkeletonCard() {
  return (
    <div className="card p-6 space-y-4 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-slate-700/60" />
        <div className="w-32 h-4 rounded bg-slate-700/60" />
      </div>
      <div className="space-y-2">
        <div className="w-full h-3 rounded bg-slate-700/40" />
        <div className="w-3/4 h-3 rounded bg-slate-700/40" />
        <div className="w-1/2 h-3 rounded bg-slate-700/40" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="h-16 rounded-xl bg-slate-700/40" />
        <div className="h-16 rounded-xl bg-slate-700/40" />
      </div>
    </div>
  )
}

function CardHeader({ icon: Icon, title, color = 'text-brand-400' }) {
  const bgClass = color
    .replace('text-', 'bg-')
    .replace('-400', '-500/15')
  return (
    <div className="flex items-center gap-3 mb-5">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${bgClass} border border-white/10`}>
        <Icon className={`w-5 h-5 ${color}`} />
      </div>
      <h3 className="font-semibold text-slate-200 text-sm tracking-wide uppercase">{title}</h3>
    </div>
  )
}

/* ─── Route Card ────────────────────────────────────────────────────────── */
function RouteCard({ shipment, routeData }) {
  const { distance_km, duration_hours } = routeData || {}
  return (
    <div className="card p-6 flex flex-col gap-4 h-full">
      <CardHeader icon={Navigation2} title="Route Info" color="text-blue-400" />

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-blue-500/10 border border-blue-500/20 p-4 text-center">
          <div className="text-2xl font-bold text-blue-300">{distance_km?.toLocaleString() ?? '—'}</div>
          <div className="text-xs text-slate-400 mt-1 font-medium">Kilometers</div>
        </div>
        <div className="rounded-xl bg-indigo-500/10 border border-indigo-500/20 p-4 text-center">
          <div className="text-2xl font-bold text-indigo-300">
            {duration_hours ? `${duration_hours}h` : '—'}
          </div>
          <div className="text-xs text-slate-400 mt-1 font-medium">ETA</div>
        </div>
      </div>

      {/* Route path visual */}
      <div className="flex items-stretch gap-3 mt-1">
        <div className="flex flex-col items-center py-1">
          <div className="w-2.5 h-2.5 rounded-full bg-blue-400 ring-2 ring-blue-400/30" />
          <div className="w-px flex-1 bg-gradient-to-b from-blue-400/60 to-emerald-400/60 my-1" />
          <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-400/30" />
        </div>
        <div className="flex flex-col justify-between flex-1 gap-2">
          <div className="bg-blue-500/8 border border-blue-500/15 rounded-lg px-3 py-2">
            <div className="text-[10px] text-slate-500 uppercase font-medium">Source</div>
            <div className="text-sm font-semibold text-slate-200">{shipment.origin_city}</div>
            <div className="text-[10px] text-slate-500">{shipment.origin_country}</div>
          </div>
          <div className="bg-emerald-500/8 border border-emerald-500/15 rounded-lg px-3 py-2">
            <div className="text-[10px] text-slate-500 uppercase font-medium">Destination</div>
            <div className="text-sm font-semibold text-slate-200">{shipment.destination_city}</div>
            <div className="text-[10px] text-slate-500">{shipment.destination_country}</div>
          </div>
        </div>
      </div>

      {/* Transport mode tag */}
      <div className="flex items-center gap-2 text-xs text-slate-400 bg-slate-800/40 border border-slate-700/40 rounded-lg px-3 py-2 mt-auto">
        <Truck className="w-3.5 h-3.5 text-slate-500" />
        <span className="capitalize">{shipment.transport_mode} transport</span>
        {shipment.estimated_days && (
          <>
            <span className="mx-1 text-slate-600">·</span>
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>{shipment.estimated_days} transit days</span>
          </>
        )}
      </div>
    </div>
  )
}

/* ─── Weather Card ──────────────────────────────────────────────────────── */
function WeatherCard({ weatherData }) {
  const { origin, destination } = weatherData || {}

  function CityWeather({ label, data, accent }) {
    if (!data) return null
    return (
      <div className={`rounded-xl p-4 border ${accent}`}>
        <div className="text-[10px] text-slate-500 mb-2 font-semibold uppercase tracking-wider">{label}</div>
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-end gap-1">
              <span className="text-3xl leading-none">{data.icon}</span>
              <span className="text-xl font-bold text-slate-200 ml-1">{data.temperature}°C</span>
            </div>
            <div className="text-xs text-slate-400 mt-1 capitalize">{data.description}</div>
          </div>
          <div className="text-right space-y-1">
            <div className="flex items-center gap-1 text-xs text-slate-400 justify-end">
              <Droplets className="w-3 h-3 text-blue-400" />
              <span>{data.humidity}%</span>
            </div>
            <div className="flex items-center gap-1 text-xs text-slate-400 justify-end">
              <Wind className="w-3 h-3" />
              <span>{data.wind_speed} m/s</span>
            </div>
            <div className="flex items-center gap-1 text-xs justify-end">
              <CloudRain className={`w-3 h-3 ${data.rain_probability > 50 ? 'text-blue-400' : 'text-slate-500'}`} />
              <span className={data.rain_probability > 50 ? 'text-blue-400 font-semibold' : 'text-slate-400'}>
                {data.rain_probability}% rain
              </span>
            </div>
          </div>
        </div>
        {data.is_high_risk && (
          <div className="mt-2 flex items-center gap-1.5 text-xs text-orange-400 bg-orange-500/10 rounded-lg px-2 py-1.5 border border-orange-500/20">
            <AlertTriangle className="w-3 h-3 flex-shrink-0" />
            High weather disruption risk
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="card p-6 flex flex-col gap-4 h-full">
      <CardHeader icon={Thermometer} title="Weather" color="text-cyan-400" />
      <CityWeather label={`Source — ${origin?.city || ''}`}      data={origin}      accent="bg-sky-500/8 border-sky-500/20" />
      <CityWeather label={`Destination — ${destination?.city || ''}`} data={destination} accent="bg-teal-500/8 border-teal-500/20" />
    </div>
  )
}

/* ─── News Card ─────────────────────────────────────────────────────────── */
function NewsCard({ newsItems, destCity }) {
  const highCount = newsItems.filter(n => ['high', 'critical'].includes(n.urgency)).length
  return (
    <div className="card p-6 flex flex-col gap-3 h-full">
      <CardHeader icon={Newspaper} title="Destination News" color="text-purple-400" />

      {/* Quick summary pills */}
      <div className="flex flex-wrap gap-1.5">
        {['Accident', 'Weather Disruption', 'Traffic', 'Route Blocked'].map(cat => {
          const count = newsItems.filter(n => n.category === cat).length
          if (!count) return null
          return (
            <span key={cat} className="text-[10px] px-2 py-0.5 rounded-full border bg-orange-500/12 text-orange-400 border-orange-500/25 font-medium">
              {count}× {cat}
            </span>
          )
        })}
        {newsItems.length === 0 && (
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            No disruptions found
          </span>
        )}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto max-h-64 pr-0.5 scrollbar-none">
        {newsItems.map((item, i) => {
          const cfg = URGENCY_CONFIG[item.urgency] || URGENCY_CONFIG.low
          return (
            <div key={i} className={`rounded-xl p-3 ${cfg.bg} border border-white/5`}>
              <div className="flex items-start gap-2">
                <div className={`w-1.5 h-1.5 rounded-full ${cfg.dot} mt-1.5 flex-shrink-0`} />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-slate-300 leading-snug line-clamp-2">{item.title}</div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className={`text-[10px] font-semibold ${cfg.color}`}>{item.category}</span>
                    <span className="text-slate-600 text-[10px]">·</span>
                    <span className="text-[10px] text-slate-500">{item.source}</span>
                  </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {highCount > 0 && (
        <div className="flex items-center gap-2 text-xs text-orange-400 bg-orange-500/8 border border-orange-500/20 rounded-lg px-3 py-2">
          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
          {highCount} high-urgency alert{highCount > 1 ? 's' : ''} near {destCity}
        </div>
      )}
    </div>
  )
}

/* ─── AI Risk Card ──────────────────────────────────────────────────────── */
function AIRiskCard({ shipment, suggestions }) {
  const level     = shipment.risk_level || 'Low'
  const cfg       = RISK_CONFIG[level] || RISK_CONFIG.Low
  const RiskIcon  = cfg.icon
  const delayPct  = Math.round((shipment.delay_probability || 0) * 100)
  const riskScore = Math.round(shipment.risk_score || 0)

  return (
    <div className={`card p-6 flex flex-col gap-4 h-full border-2 ${cfg.border}`}>
      <CardHeader icon={Zap} title="AI Risk Analysis" color="text-violet-400" />

      {/* Risk level banner */}
      <div className={`rounded-xl p-4 ${cfg.bg} border ${cfg.border} flex items-center justify-between`}>
        <div>
          <div className="text-[10px] text-slate-400 mb-1 uppercase font-medium tracking-wider">Risk Level</div>
          <div className={`text-2xl font-black ${cfg.color}`}>{level.toUpperCase()}</div>
        </div>
        <RiskIcon className={`w-10 h-10 ${cfg.color} opacity-80`} />
      </div>

      {/* Delay bar */}
      <div>
        <div className="flex justify-between items-center text-xs mb-1.5">
          <span className="text-slate-400">Delay Probability</span>
          <span className={`font-black text-sm ${cfg.color}`}>{delayPct}%</span>
        </div>
        <div className="h-3 rounded-full bg-slate-700/60 overflow-hidden">
          <div
            className={`h-full rounded-full ${cfg.bar} transition-all duration-1000 ease-out`}
            style={{ width: `${delayPct}%` }}
          />
        </div>
      </div>

      {/* Scores row */}
      <div className="grid grid-cols-2 gap-2 text-center text-xs">
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-lg py-2">
          <div className={`text-lg font-bold ${cfg.color}`}>{riskScore}</div>
          <div className="text-slate-500">Risk Score</div>
        </div>
        <div className="bg-slate-800/40 border border-slate-700/40 rounded-lg py-2">
          <div className="text-lg font-bold text-slate-200">
            {shipment.predicted_delay_days > 0 ? `~${shipment.predicted_delay_days.toFixed(1)}d` : '0d'}
          </div>
          <div className="text-slate-500">Pred. Delay</div>
        </div>
      </div>

      {/* AI Suggestions */}
      {suggestions && suggestions.length > 0 && (
        <div className="mt-auto space-y-1.5">
          <div className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider flex items-center gap-1">
            <Info className="w-3 h-3" /> AI Suggestions
          </div>
          {suggestions.slice(0, 3).map((s, i) => (
            <div key={i} className="flex items-start gap-2 text-xs text-slate-300 bg-violet-500/8 rounded-lg px-3 py-2 border border-violet-500/15">
              <ChevronRight className="w-3 h-3 text-violet-400 flex-shrink-0 mt-0.5" />
              <span>{s}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/* ─── Main Page ─────────────────────────────────────────────────────────── */
export default function ShipmentAnalysisPage() {
  const { shipmentId } = useParams()
  const navigate        = useNavigate()

  const [shipment,    setShipment]    = useState(null)
  const [route,       setRoute]       = useState(null)
  const [weather,     setWeather]     = useState(null)
  const [news,        setNews]        = useState([])
  const [suggestions, setSuggestions] = useState([])

  const [loadingShipment, setLoadingShipment] = useState(true)
  const [loadingRoute,    setLoadingRoute]    = useState(true)
  const [loadingWeather,  setLoadingWeather]  = useState(true)
  const [loadingNews,     setLoadingNews]     = useState(true)
  const [refreshing,      setRefreshing]      = useState(false)

  const fetchAll = async (existingShipment = null) => {
    let s = existingShipment

    // 1. Load shipment from DB
    if (!s) {
      setLoadingShipment(true)
      try {
        const res = await shipmentsAPI.get(shipmentId)
        s = res.data
        setShipment(s)
      } catch {
        toast.error('Failed to load shipment data')
        setLoadingShipment(false)
        return
      }
      setLoadingShipment(false)
    }

    // 2. AI suggestions from prediction history (non-critical)
    try {
      const predRes = await predictionsAPI.byShipment(shipmentId)
      const latest  = predRes.data?.[0]
      if (latest?.feature_inputs?.suggestions) {
        setSuggestions(latest.feature_inputs.suggestions)
      }
    } catch { /* ignore */ }

    // 3. Route + Weather + News — parallel
    await Promise.all([
      // Route
      (async () => {
        setLoadingRoute(true)
        try {
          if (s.origin_lat && s.destination_lat) {
            const res = await routesAPI.info(s.origin_lat, s.origin_lng, s.destination_lat, s.destination_lng)
            setRoute(res.data)
          }
        } catch { }
        finally { setLoadingRoute(false) }
      })(),

      // Weather
      (async () => {
        setLoadingWeather(true)
        try {
          const res = await weatherAPI.shipment(
            s.origin_city, s.origin_country,
            s.destination_city, s.destination_country
          )
          setWeather(res.data)
        } catch { }
        finally { setLoadingWeather(false) }
      })(),

      // City news
      (async () => {
        setLoadingNews(true)
        try {
          const res = await newsAPI.city(s.destination_city)
          setNews(res.data.articles || [])
        } catch { }
        finally { setLoadingNews(false) }
      })(),
    ])
  }

  useEffect(() => { fetchAll() }, [shipmentId]) // eslint-disable-line

  const handleRefresh = async () => {
    setRefreshing(true)
    setRoute(null); setWeather(null); setNews([])
    setLoadingRoute(true); setLoadingWeather(true); setLoadingNews(true)
    await fetchAll(shipment)
    setRefreshing(false)
  }

  const apisDone    = [!loadingRoute, !loadingWeather, !loadingNews].filter(Boolean).length
  const isAllLoaded = !loadingShipment && apisDone === 3

  /* ─── Render ─────────────────────────────────────────────────────── */
  return (
    <AppLayout title="Shipment Analysis">
      <div className="space-y-6 animate-slide-up max-w-6xl mx-auto">

        {/* ── Success Banner ──────────────────────────────────────────── */}
        {loadingShipment ? (
          <div className="card p-6 animate-pulse">
            <div className="flex gap-4 items-center">
              <div className="w-12 h-12 rounded-xl bg-slate-700/60 flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="w-56 h-5 rounded bg-slate-700/60" />
                <div className="w-80 h-3 rounded bg-slate-700/40" />
              </div>
            </div>
          </div>
        ) : shipment ? (
          <div className="card p-5 border-2 border-emerald-500/30 bg-emerald-500/5">
            <div className="flex items-start justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center flex-shrink-0">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg font-bold text-emerald-300">Shipment Created!</h1>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                      {shipment.tracking_number}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap text-sm text-slate-400">
                    <span className="text-blue-400 font-semibold">{shipment.origin_city}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                    <span className="text-emerald-400 font-semibold">{shipment.destination_city}</span>
                    <span className="text-slate-600">·</span>
                    <Package className="w-3.5 h-3.5" />
                    <span>{shipment.product_name || shipment.cargo_type}</span>
                    {shipment.quantity && (
                      <><span className="text-slate-600">·</span><span>{shipment.quantity.toLocaleString()} units</span></>
                    )}
                    <span className="text-slate-600">·</span>
                    <Truck className="w-3.5 h-3.5" />
                    <span className="capitalize">{shipment.transport_mode}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleRefresh}
                disabled={refreshing || !isAllLoaded}
                className="btn-secondary flex items-center gap-2 text-sm disabled:opacity-50 flex-shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                Refresh Analysis
              </button>
            </div>

            {/* Progress bar */}
            {!isAllLoaded && (
              <div className="mt-4">
                <div className="flex justify-between text-xs text-slate-400 mb-1.5">
                  <span>Fetching API data in parallel...</span>
                  <span className="text-emerald-400 font-semibold">{apisDone} / 3 APIs complete</span>
                </div>
                <div className="h-1.5 bg-slate-700/60 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-blue-500 rounded-full transition-all duration-700"
                    style={{ width: `${(apisDone / 3) * 100}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : null}

        {/* ── API Flow Steps ───────────────────────────────────────────── */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {[
            { emoji: '📦', label: 'Shipment Saved', sub: 'Database ✓',         done: !loadingShipment },
            { emoji: '🗺️', label: 'Route API',      sub: 'OpenRouteService',    done: !loadingRoute   },
            { emoji: '🌦️', label: 'Weather API',    sub: 'OpenWeatherMap',      done: !loadingWeather },
            { emoji: '📰', label: 'News API',       sub: `${shipment?.destination_city || 'City'} News`, done: !loadingNews },
            { emoji: '🤖', label: 'AI Analysis',    sub: 'Risk Engine',         done: !loadingShipment },
          ].map((step, i, arr) => (
            <div key={i} className="flex items-center gap-2 flex-shrink-0">
              <div className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-xs transition-all duration-500 ${
                step.done
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-slate-800/50 border-slate-700/50 text-slate-500'
              }`}>
                <span className="text-base">{step.emoji}</span>
                <div>
                  <div className="font-semibold leading-tight">{step.label}</div>
                  <div className="text-[10px] text-slate-500 leading-tight">{step.sub}</div>
                </div>
                {step.done
                  ? <CheckCircle2 className="w-3.5 h-3.5 ml-1 flex-shrink-0" />
                  : <div className="w-3.5 h-3.5 ml-1 border-2 border-slate-600 border-t-slate-400 rounded-full animate-spin flex-shrink-0" />
                }
              </div>
              {i < arr.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
              )}
            </div>
          ))}
        </div>

        {/* ── 4 Analysis Cards ─────────────────────────────────────────── */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
          {/* Route */}
          {(loadingRoute || !route) && loadingRoute
            ? <SkeletonCard />
            : shipment && (
              <div className="animate-slide-up" style={{ animationDelay: '0.1s' }}>
                <RouteCard shipment={shipment} routeData={route} />
              </div>
            )
          }

          {/* Weather */}
          {loadingWeather
            ? <SkeletonCard />
            : weather && (
              <div className="animate-slide-up" style={{ animationDelay: '0.2s' }}>
                <WeatherCard weatherData={weather} />
              </div>
            )
          }

          {/* News */}
          {loadingNews
            ? <SkeletonCard />
            : (
              <div className="animate-slide-up" style={{ animationDelay: '0.3s' }}>
                <NewsCard newsItems={news} destCity={shipment?.destination_city || ''} />
              </div>
            )
          }

          {/* AI Risk */}
          {loadingShipment
            ? <SkeletonCard />
            : shipment && (
              <div className="animate-slide-up" style={{ animationDelay: '0.4s' }}>
                <AIRiskCard shipment={shipment} suggestions={suggestions} />
              </div>
            )
          }
        </div>

        {/* ── Data Flow Explanation ────────────────────────────────────── */}
        {isAllLoaded && shipment && (
          <div className="card p-5 animate-slide-up">
            <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-brand-400" />
              How These APIs Fed the AI
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <div className="bg-blue-500/8 border border-blue-500/15 rounded-xl p-3">
                <div className="text-blue-400 font-semibold mb-1.5">🗺️ Route Data → AI</div>
                <div className="text-slate-400 leading-relaxed">
                  {route
                    ? `Distance: ${route.distance_km} km · ETA: ${route.duration_hours}h`
                    : 'Distance + ETA fed to model'}
                </div>
              </div>
              <div className="bg-cyan-500/8 border border-cyan-500/15 rounded-xl p-3">
                <div className="text-cyan-400 font-semibold mb-1.5">🌦️ Weather → AI</div>
                <div className="text-slate-400 leading-relaxed">
                  Weather risk score: {(shipment.weather_risk_score * 100).toFixed(0)}% ·{' '}
                  {weather?.origin?.condition || 'Condition analyzed at source'}
                </div>
              </div>
              <div className="bg-purple-500/8 border border-purple-500/15 rounded-xl p-3">
                <div className="text-purple-400 font-semibold mb-1.5">📰 News Impact</div>
                <div className="text-slate-400 leading-relaxed">
                  {news.filter(n => ['high', 'critical'].includes(n.urgency)).length} high-urgency alerts near {shipment.destination_city}
                </div>
              </div>
              <div className="bg-violet-500/8 border border-violet-500/15 rounded-xl p-3">
                <div className="text-violet-400 font-semibold mb-1.5">🤖 AI Output</div>
                <div className="text-slate-400 leading-relaxed">
                  Risk:{' '}
                  <span className={`font-bold ${RISK_CONFIG[shipment.risk_level]?.color}`}>
                    {shipment.risk_level}
                  </span>
                  {' '}· {Math.round((shipment.delay_probability || 0) * 100)}% delay probability
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Action Buttons ───────────────────────────────────────────── */}
        <div className="flex items-center justify-end gap-4 pb-6">
          <button
            onClick={() => navigate('/customer/order')}
            className="btn-secondary"
          >
            📦 Place Another Order
          </button>
          <button
            onClick={() => navigate('/customer/shipments')}
            className="btn-primary flex items-center gap-2"
          >
            🚛 View My Shipments
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

      </div>
    </AppLayout>
  )
}
