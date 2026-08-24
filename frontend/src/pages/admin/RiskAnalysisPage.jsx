import { useEffect, useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { LoadingSpinner, RiskBadge, RiskScoreBar, SectionHeader } from '../../components/shared'
import { shipmentsAPI } from '../../api'
import { Shield, AlertTriangle, TrendingUp } from 'lucide-react'
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid } from 'recharts'
import { formatPct } from '../../utils/helpers'

export default function RiskAnalysisPage() {
  const [shipments, setShipments] = useState([])
  const [loading, setLoading]     = useState(true)

  useEffect(() => {
    shipmentsAPI.list({ limit: 200 })
      .then(r => setShipments(r.data))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <AppLayout title="Risk Analysis"><div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" /></div></AppLayout>

  // Group by risk level
  const riskGroups = { Low: 0, Medium: 0, High: 0 }
  shipments.forEach(s => {
    const level = s.risk_level === 'Critical' ? 'High' : s.risk_level
    riskGroups[level] = (riskGroups[level] || 0) + 1
  })

  const high = shipments.filter(s => ['High','Critical'].includes(s.risk_level))
  const scatterData = shipments.map(s => ({
    x: parseFloat((s.delay_probability * 100).toFixed(1)),
    y: parseFloat(s.risk_score.toFixed(1)),
    level: s.risk_level,
    name: s.tracking_number,
  }))

  const riskColorMap = { Low: '#10b981', Medium: '#f59e0b', High: '#f97316' }

  const radarData = [
    { subject: 'Delay Prob.', value: shipments.length ? shipments.reduce((a,s)=>a+s.delay_probability,0)/shipments.length*100 : 0 },
    { subject: 'Weather Risk', value: shipments.length ? shipments.reduce((a,s)=>a+s.weather_risk_score,0)/shipments.length*100 : 0 },
    { subject: 'High Risk %', value: shipments.length ? (high.length/shipments.length)*100 : 0 },
    { subject: 'Avg Risk Score', value: shipments.length ? shipments.reduce((a,s)=>a+s.risk_score,0)/shipments.length : 0 },
    { subject: 'Delay Days', value: shipments.length ? Math.min(shipments.reduce((a,s)=>a+s.predicted_delay_days,0)/shipments.length * 10, 100) : 0 },
  ]

  return (
    <AppLayout title="Risk Analysis">
      <div className="space-y-6">
        <SectionHeader title="Risk Analysis" subtitle="Portfolio-wide risk assessment and high-risk shipment identification" />

        {/* Risk Level Cards */}
        <div className="grid grid-cols-4 gap-4">
          {Object.entries(riskGroups).map(([level, count]) => (
            <div key={level} className="card-hover p-5 text-center">
              <p className={`text-3xl font-bold`} style={{ color: riskColorMap[level] }}>{count}</p>
              <p className="text-sm text-slate-400 mt-1">{level} Risk</p>
              <p className="text-xs text-slate-600 mt-0.5">
                {shipments.length ? ((count/shipments.length)*100).toFixed(0) : 0}% of total
              </p>
            </div>
          ))}
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Radar */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">🕸️ Risk Radar (Portfolio Average)</h3>
            <ResponsiveContainer width="100%" height={260}>
              <RadarChart data={radarData}>
                <PolarGrid stroke="#334155" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Radar name="Risk Metrics" dataKey="value" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} strokeWidth={2} />
                <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 12 }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Scatter: delay prob vs risk score */}
          <div className="card p-5">
            <h3 className="text-sm font-semibold text-slate-300 mb-4">📌 Delay Probability vs Risk Score</h3>
            <ResponsiveContainer width="100%" height={260}>
              <ScatterChart margin={{ left: -10, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="x" name="Delay Prob %" stroke="#64748b" tick={{ fontSize: 11 }} label={{ value: 'Delay Prob %', position: 'bottom', fill: '#64748b', fontSize: 11 }} />
                <YAxis dataKey="y" name="Risk Score" stroke="#64748b" tick={{ fontSize: 11 }} label={{ value: 'Risk Score', angle: -90, position: 'left', fill: '#64748b', fontSize: 11 }} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3' }}
                  content={({ payload }) => payload?.[0] ? (
                    <div className="card px-3 py-2 text-xs">
                      <p className="font-mono text-brand-400">{payload[0].payload.name}</p>
                      <p>Delay Prob: {payload[0].payload.x}%</p>
                      <p>Risk Score: {payload[0].payload.y}</p>
                      <RiskBadge level={payload[0].payload.level} />
                    </div>
                  ) : null}
                />
                {['Low','Medium','High'].map(level => (
                  <Scatter
                    key={level}
                    name={level}
                    data={scatterData.filter(d => (d.level === level) || (level === 'High' && d.level === 'Critical'))}
                    fill={riskColorMap[level]}
                    opacity={0.8}
                    r={5}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* High Risk Shipments */}
        <div className="table-wrapper">
          <div className="px-5 py-4 border-b border-surface-border flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-orange-400" />
            <h3 className="text-sm font-semibold text-slate-300">High Risk Shipments</h3>
            <span className="badge badge-orange ml-auto">{high.length} shipments</span>
          </div>
          <table className="table">
            <thead>
              <tr><th>Tracking #</th><th>Route</th><th>Mode</th><th>Risk Score</th><th>Risk Level</th><th>Delay Prob.</th><th>Est. Delay</th><th>Weather Risk</th></tr>
            </thead>
            <tbody>
              {high.length === 0 ? (
                <tr><td colSpan={8} className="text-center py-8 text-slate-500">No high-risk shipments 🎉</td></tr>
              ) : high.map(s => (
                <tr key={s.id}>
                  <td className="font-mono text-brand-400 text-xs">{s.tracking_number}</td>
                  <td className="text-xs">{s.origin_city} → {s.destination_city}</td>
                  <td><span className="badge badge-blue capitalize">{s.transport_mode}</span></td>
                  <td className="min-w-28"><RiskScoreBar score={s.risk_score} /></td>
                  <td><RiskBadge level={s.risk_level} /></td>
                  <td className={s.delay_probability > 0.6 ? 'text-red-400 font-semibold' : ''}>{formatPct(s.delay_probability)}</td>
                  <td>{s.predicted_delay_days.toFixed(1)} days</td>
                  <td>{(s.weather_risk_score * 100).toFixed(0)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppLayout>
  )
}
