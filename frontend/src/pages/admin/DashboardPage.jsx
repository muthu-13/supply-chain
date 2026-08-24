import { useEffect, useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { StatCard, LoadingSpinner, RiskBadge, StatusBadge } from '../../components/shared'
import { reportsAPI, shipmentsAPI } from '../../api'
import { Package, Users, AlertTriangle, CheckCircle, TrendingUp, Clock, BarChart2, Shield } from 'lucide-react'
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Area, AreaChart
} from 'recharts'
import { CHART_COLORS, formatDate } from '../../utils/helpers'
import { formatPct } from '../../utils/helpers'

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="card px-4 py-3 text-sm shadow-xl">
      <p className="font-semibold text-slate-200 mb-1">{label}</p>
      {payload.map((p, i) => (
        <p key={i} style={{ color: p.color }} className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-current" />
          {p.name}: <span className="font-semibold">{p.value}</span>
        </p>
      ))}
    </div>
  )
}

export default function AdminDashboard() {
  const [stats, setStats]     = useState(null)
  const [trends, setTrends]   = useState([])
  const [status, setStatus]   = useState([])
  const [risk, setRisk]       = useState([])
  const [routes, setRoutes]   = useState([])
  const [recent, setRecent]   = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      reportsAPI.dashboardStats(),
      reportsAPI.monthlyTrends(),
      reportsAPI.statusBreakdown(),
      reportsAPI.riskBreakdown(),
      reportsAPI.topRoutes(),
      shipmentsAPI.list({ limit: 5 }),
    ]).then(([s, t, st, r, ro, sh]) => {
      setStats(s.data)
      setTrends(t.data)
      setStatus(st.data.map(d => ({ name: d.label, value: d.value })))
      setRisk(r.data.map(d => ({ name: d.label, value: d.value })))
      setRoutes(ro.data.map(d => ({ name: d.label, value: d.value })))
      setRecent(sh.data)
    }).finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <AppLayout title="Dashboard">
      <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" text="Loading dashboard..." /></div>
    </AppLayout>
  )

  return (
    <AppLayout title="Dashboard">
      <div className="space-y-6 animate-slide-up">

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={<Package className="w-6 h-6" />} label="Total Shipments"    value={stats?.total_shipments ?? 0}   color="blue"   />
          <StatCard icon={<TrendingUp className="w-6 h-6" />} label="Active"          value={stats?.active_shipments ?? 0}  color="purple" />
          <StatCard icon={<AlertTriangle className="w-6 h-6" />} label="Delayed"      value={stats?.delayed_shipments ?? 0} color="red"    />
          <StatCard icon={<CheckCircle className="w-6 h-6" />} label="Delivered"      value={stats?.delivered_shipments ?? 0} color="green" />
          <StatCard icon={<Users className="w-6 h-6" />}   label="Customers"          value={stats?.total_customers ?? 0}   color="blue"   />
          <StatCard icon={<Shield className="w-6 h-6" />}  label="High Risk"          value={stats?.high_risk_shipments ?? 0} color="orange" />
          <StatCard icon={<Clock className="w-6 h-6" />}   label="Avg Delay (days)"  value={stats?.avg_delay_days ?? 0}    color="yellow" />
          <StatCard icon={<BarChart2 className="w-6 h-6" />} label="On-Time Rate"     value={`${stats?.on_time_rate ?? 0}%`} color="green"  />
        </div>

        {/* Monthly Trends + Status Pie */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="card p-5 lg:col-span-2">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">📈 Monthly Shipment Trends</h3>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={trends} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradShip" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradDelay" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#ef4444" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="month" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="shipments" name="Shipments" stroke="#3b82f6" fill="url(#gradShip)" strokeWidth={2} dot={false} />
                <Area type="monotone" dataKey="delayed"   name="Delayed"   stroke="#ef4444" fill="url(#gradDelay)" strokeWidth={2} dot={false} />
                <Area type="monotone" dataKey="delivered" name="Delivered" stroke="#10b981" fill="none" strokeWidth={2} strokeDasharray="5 3" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">🟡 Status Breakdown</h3>
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={status} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} dataKey="value" label={({ name, percent }) => `${name} ${(percent*100).toFixed(0)}%`} labelLine={false} fontSize={10}>
                  {status.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Risk breakdown + Top Routes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">🛡️ Risk Level Distribution</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={risk} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="value" name="Shipments" radius={[6,6,0,0]}>
                  {risk.map((r, i) => {
                    const colorMap = { Low: '#10b981', Medium: '#f59e0b', High: '#f97316' }
                    return <Cell key={i} fill={colorMap[r.name] || '#3b82f6'} />
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">🗺️ Top Shipping Routes</h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={routes} layout="vertical" margin={{ left: 10, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis type="number" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" stroke="#64748b" tick={{ fontSize: 10 }} width={110} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="value" name="Shipments" fill="#3b82f6" radius={[0,6,6,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent shipments table */}
        <div className="table-wrapper">
          <div className="px-5 py-4 border-b border-surface-border flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-300">📦 Recent Shipments</h3>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th>Tracking #</th><th>Customer</th><th>Route</th>
                <th>Status</th><th>Risk</th><th>Created</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-8 text-slate-500">No shipments yet</td></tr>
              ) : recent.map(s => (
                <tr key={s.id}>
                  <td className="font-mono text-brand-400 text-xs">{s.tracking_number}</td>
                  <td>{s.customer?.full_name || '—'}</td>
                  <td className="text-xs">{s.origin_city} → {s.destination_city}</td>
                  <td><StatusBadge status={s.status} /></td>
                  <td><RiskBadge level={s.risk_level} /></td>
                  <td className="text-xs text-slate-500">{formatDate(s.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  )
}
