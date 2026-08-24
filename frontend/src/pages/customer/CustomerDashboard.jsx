/**
 * CustomerDashboard — Personal dashboard using real DB stats.
 * Shows: personal KPIs, active shipments, quick actions, unread alerts.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppLayout from '../../components/Layout/AppLayout'
import { StatCard, LoadingSpinner, EmptyState, StatusBadge, RiskBadge } from '../../components/shared'
import { shipmentsAPI, alertsAPI, reportsAPI } from '../../api'
import { useAuth } from '../../context/AuthContext'
import {
  Package, Bell, Shield, CheckCircle, Clock, AlertTriangle,
  ArrowRight, Activity, Plus, Search, Map, TrendingUp
} from 'lucide-react'
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis } from 'recharts'
import { CHART_COLORS, formatDate } from '../../utils/helpers'

const QuickActionCard = ({ to, icon, label, description, color }) => (
  <Link to={to} className="card p-4 hover:border-brand-500/30 hover:shadow-glow transition-all duration-300 group">
    <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 bg-gradient-to-br ${color} group-hover:scale-110 transition-transform`}>
      {icon}
    </div>
    <h4 className="text-sm font-semibold text-slate-200 group-hover:text-white transition-colors">{label}</h4>
    <p className="text-xs text-slate-500 mt-0.5">{description}</p>
  </Link>
)

export default function CustomerDashboard() {
  const { user } = useAuth()
  const [stats, setStats]       = useState(null)
  const [shipments, setShipments] = useState([])
  const [alerts, setAlerts]     = useState([])
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    Promise.all([
      reportsAPI.customerStats(),
      shipmentsAPI.list({ limit: 6 }),
      alertsAPI.list({ limit: 5 }),
    ])
      .then(([statsRes, shipRes, alertRes]) => {
        setStats(statsRes.data)
        setShipments(shipRes.data || [])
        setAlerts(alertRes.data?.filter(a => !a.is_read) || [])
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <AppLayout title="Dashboard">
      <div className="flex h-64 items-center justify-center">
        <LoadingSpinner size="lg" text="Loading your dashboard..." />
      </div>
    </AppLayout>
  )

  // Build chart data from shipments list
  const statusCounts = shipments.reduce((acc, s) => {
    const key = s.status.replace('_', ' ')
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
  const chartData = Object.entries(statusCounts).map(([name, value]) => ({ name: name.replace(/\b\w/g, c => c.toUpperCase()), value }))

  const riskCounts = shipments.reduce((acc, s) => {
    const level = s.risk_level === 'Critical' ? 'High' : s.risk_level
    acc[level] = (acc[level] || 0) + 1
    return acc
  }, {})
  const riskData = Object.entries(riskCounts).map(([name, value]) => ({ name, value }))
  const riskColors = { Low: '#10b981', Medium: '#f59e0b', High: '#f97316' }

  return (
    <AppLayout title="Dashboard">
      <div className="space-y-6 animate-slide-up">

        {/* Welcome Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Activity className="w-6 h-6 text-brand-500" />
              Welcome back, {user?.full_name?.split(' ')[0] || 'Customer'}!
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">
              Real-time monitoring of your supply chain logistics and AI risk diagnostics.
            </p>
          </div>
          <Link to="/customer/order" className="btn-primary">
            <Plus className="w-4 h-4" /> Place Shipment
          </Link>
        </div>

        {/* KPI Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={<Package className="w-6 h-6" />}      label="My Shipments"   value={stats?.my_shipments ?? 0}      color="blue"   />
          <StatCard icon={<TrendingUp className="w-6 h-6" />}   label="Active"         value={stats?.active_shipments ?? 0}  color="purple" />
          <StatCard icon={<CheckCircle className="w-6 h-6" />}  label="Delivered"      value={stats?.delivered_shipments ?? 0} color="green" />
          <StatCard icon={<AlertTriangle className="w-6 h-6" />} label="Delayed"       value={stats?.delayed_shipments ?? 0} color="red"    />
          <StatCard icon={<Shield className="w-6 h-6" />}       label="High Risk"      value={stats?.high_risk_count ?? 0}   color="orange" />
          <StatCard icon={<Clock className="w-6 h-6" />}        label="Avg Risk Score" value={stats?.avg_risk_score ?? 0}    color="yellow" />
          <StatCard icon={<Bell className="w-6 h-6" />}         label="Unread Alerts"  value={stats?.unread_alerts ?? 0}     color="red"    />
          <StatCard icon={<Activity className="w-6 h-6" />}     label="On-Time Rate"
            value={stats?.my_shipments > 0
              ? `${Math.round(((stats.my_shipments - stats.delayed_shipments) / stats.my_shipments) * 100)}%`
              : '—'}
            color="green"
          />
        </div>

        {/* Quick Actions */}
        <div>
          <h3 className="text-sm font-semibold text-slate-400 mb-3 uppercase tracking-wider">Quick Actions</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <QuickActionCard to="/customer/order"     icon={<Plus className="w-5 h-5 text-white" />}    label="New Shipment"   description="Create a shipment order"      color="from-brand-600/40 to-brand-800/40" />
            <QuickActionCard to="/customer/track"     icon={<Search className="w-5 h-5 text-white" />}  label="Track Package"  description="Live tracking by number"      color="from-purple-600/40 to-purple-800/40" />
            <QuickActionCard to="/customer/shipments" icon={<Package className="w-5 h-5 text-white" />} label="My Shipments"   description="View all shipment history"    color="from-emerald-600/40 to-emerald-800/40" />
            <QuickActionCard to="/customer/alerts"    icon={<Bell className="w-5 h-5 text-white" />}    label="Alerts"         description="View notifications & alerts"  color="from-amber-600/40 to-amber-800/40" />
          </div>
        </div>

        {/* Charts + Recent Shipments */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

          {/* Recent Shipments table */}
          <div className="lg:col-span-2 card overflow-hidden">
            <div className="px-5 py-4 border-b border-surface-border flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-300">📦 Recent Shipments</h3>
              <Link to="/customer/shipments" className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            {shipments.length === 0 ? (
              <div className="py-12">
                <EmptyState
                  icon={<Package className="w-8 h-8" />}
                  title="No shipments yet"
                  description="Place your first shipment order to see it here."
                  action={<Link to="/customer/order" className="btn-secondary mt-2">Create Order</Link>}
                />
              </div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Tracking #</th><th>Route</th><th>Status</th><th>Risk</th><th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {shipments.map(s => (
                    <tr key={s.id}>
                      <td className="font-mono text-brand-400 text-xs">
                        <Link to={`/customer/track?tracking_number=${s.tracking_number}`} className="hover:underline">
                          {s.tracking_number}
                        </Link>
                      </td>
                      <td className="text-xs">{s.origin_city} → {s.destination_city}</td>
                      <td><StatusBadge status={s.status} /></td>
                      <td><RiskBadge level={s.risk_level} /></td>
                      <td className="text-xs text-slate-500">{formatDate(s.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Charts column */}
          <div className="space-y-4">
            {chartData.length > 0 && (
              <div className="card p-5">
                <h3 className="text-sm font-semibold text-slate-300 mb-3">📊 Status Breakdown</h3>
                <ResponsiveContainer width="100%" height={160}>
                  <PieChart>
                    <Pie data={chartData} cx="50%" cy="50%" innerRadius={40} outerRadius={60} paddingAngle={3} dataKey="value">
                      {chartData.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v, n) => [v, n]} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-1.5 mt-2">
                  {chartData.map((d, i) => (
                    <div key={i} className="flex items-center gap-1.5 text-xs text-slate-400">
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }} />
                      {d.name} ({d.value})
                    </div>
                  ))}
                </div>
              </div>
            )}

            {riskData.length > 0 && (
              <div className="card p-5">
                <h3 className="text-sm font-semibold text-slate-300 mb-3">🛡️ Risk Levels</h3>
                <ResponsiveContainer width="100%" height={120}>
                  <BarChart data={riskData} margin={{ left: -20 }}>
                    <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 10 }} />
                    <YAxis stroke="#64748b" tick={{ fontSize: 10 }} />
                    <Tooltip />
                    <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                      {riskData.map((r, i) => <Cell key={i} fill={riskColors[r.name] || '#3b82f6'} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>

        {/* Recent Alerts */}
        {alerts.length > 0 && (
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-400 animate-pulse" /> Unread Alerts ({alerts.length})
              </h3>
              <Link to="/customer/alerts" className="text-xs text-brand-400 hover:text-brand-300 flex items-center gap-1">
                View all <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            <div className="space-y-2">
              {alerts.map(a => {
                const colors = { info: 'border-l-blue-500', warning: 'border-l-yellow-500', danger: 'border-l-orange-500', critical: 'border-l-red-500' }
                return (
                  <div key={a.id} className={`flex gap-3 p-3 rounded-xl border border-surface-border border-l-4 ${colors[a.severity] || colors.info}`}>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-xs font-semibold text-slate-200">{a.title}</h4>
                        <span className="text-[10px] text-slate-500 shrink-0">{formatDate(a.created_at)}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{a.message}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </AppLayout>
  )
}