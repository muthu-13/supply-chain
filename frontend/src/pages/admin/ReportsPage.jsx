import { useEffect, useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { LoadingSpinner, SectionHeader, StatCard } from '../../components/shared'
import { reportsAPI } from '../../api'
import { BarChart3, TrendingUp, PieChart as PieIcon, Map } from 'lucide-react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  PieChart, Pie, Cell, LineChart, Line, Area, AreaChart
} from 'recharts'
import { CHART_COLORS } from '../../utils/helpers'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="card px-4 py-3 text-sm shadow-xl">
      <p className="font-semibold text-slate-200 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }}>{p.name}: <span className="font-bold">{p.value}</span></p>
      ))}
    </div>
  )
}

export default function ReportsPage() {
  const [stats, setStats]     = useState(null)
  const [trends, setTrends]   = useState([])
  const [status, setStatus]   = useState([])
  const [risk, setRisk]       = useState([])
  const [transport, setTransport] = useState([])
  const [routes, setRoutes]   = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      reportsAPI.dashboardStats(),
      reportsAPI.monthlyTrends(),
      reportsAPI.statusBreakdown(),
      reportsAPI.riskBreakdown(),
      reportsAPI.transportBreakdown(),
      reportsAPI.topRoutes(),
    ]).then(([s, t, st, r, tr, ro]) => {
      setStats(s.data)
      setTrends(t.data)
      setStatus(st.data.map(d => ({ name: d.label, value: d.value })))
      setRisk(r.data.map(d => ({ name: d.label, value: d.value })))
      setTransport(tr.data.map(d => ({ name: d.label, value: d.value })))
      setRoutes(ro.data.map(d => ({ name: d.label, value: d.value })))
    }).finally(() => setLoading(false))
  }, [])

  if (loading) return <AppLayout title="Reports"><div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div></AppLayout>

  return (
    <AppLayout title="Reports">
      <div className="space-y-6">
        <SectionHeader title="Analytics Reports" subtitle="Comprehensive supply chain performance analytics" />

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="card p-4 text-center"><p className="text-2xl font-bold text-blue-400">{stats?.total_shipments}</p><p className="text-xs text-slate-500 mt-1">Total Shipments</p></div>
          <div className="card p-4 text-center"><p className="text-2xl font-bold text-emerald-400">{stats?.on_time_rate}%</p><p className="text-xs text-slate-500 mt-1">On-Time Rate</p></div>
          <div className="card p-4 text-center"><p className="text-2xl font-bold text-yellow-400">{stats?.avg_delay_days}</p><p className="text-xs text-slate-500 mt-1">Avg Delay Days</p></div>
          <div className="card p-4 text-center"><p className="text-2xl font-bold text-orange-400">{stats?.high_risk_shipments}</p><p className="text-xs text-slate-500 mt-1">High Risk</p></div>
        </div>

        {/* Monthly Trends — full-width */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">📈 6-Month Shipment Trends</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={trends} margin={{ left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 11 }} />
              <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="shipments" name="Total"     fill="#3b82f6" radius={[4,4,0,0]} />
              <Bar dataKey="delivered" name="Delivered" fill="#10b981" radius={[4,4,0,0]} />
              <Bar dataKey="delayed"   name="Delayed"   fill="#ef4444" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* 3 small charts */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Status pie */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-3">Status Distribution</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={status} cx="50%" cy="50%" outerRadius={70} dataKey="value" label={({ name, percent }) => `${(percent*100).toFixed(0)}%`} fontSize={10}>
                  {status.map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap gap-2 mt-2 justify-center">
              {status.map((s,i) => <span key={s.name} className="flex items-center gap-1 text-xs text-slate-400"><span className="w-2 h-2 rounded-full" style={{background:CHART_COLORS[i]}} />{s.name}</span>)}
            </div>
          </div>

          {/* Risk pie */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-3">Risk Level Distribution</h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={risk} cx="50%" cy="50%" outerRadius={70} dataKey="value" label={({ name, percent }) => `${(percent*100).toFixed(0)}%`} fontSize={10}>
                  {risk.map((r) => {
                    const c = { Low:'#10b981', Medium:'#f59e0b', High:'#f97316', Critical:'#ef4444' }
                    return <Cell key={r.name} fill={c[r.name] || '#3b82f6'} />
                  })}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Transport mode bar */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-3">Transport Mode</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={transport} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="value" name="Shipments" radius={[4,4,0,0]}>
                  {transport.map((_, i) => <Cell key={i} fill={CHART_COLORS[i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top routes */}
        <div className="card p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-4">🗺️ Top Shipping Routes</h3>
          <div className="space-y-3">
            {routes.map((r, i) => (
              <div key={r.name} className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-500 w-4">{i+1}</span>
                <span className="text-sm text-slate-300 flex-1 truncate">{r.name}</span>
                <div className="w-32 h-2 bg-surface-border rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${routes[0] ? (r.value/routes[0].value)*100 : 0}%` }} />
                </div>
                <span className="text-xs text-slate-400 w-8 text-right">{r.value}</span>
              </div>
            ))}
            {routes.length === 0 && <p className="text-slate-500 text-sm">No route data available</p>}
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
