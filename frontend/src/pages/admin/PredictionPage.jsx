/**
 * AdminPredictionPage — Run AI predictions on shipments, view history,
 * display factor breakdown, risk score dial, and preventive suggestions.
 */
import { useEffect, useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { SectionHeader, LoadingSpinner, RiskBadge, EmptyState } from '../../components/shared'
import { predictionsAPI, shipmentsAPI } from '../../api'
import { ShieldAlert, Zap, RefreshCw, Lightbulb, BarChart2, Clock, CheckCircle2 } from 'lucide-react'
import { formatDate } from '../../utils/helpers'
import toast from 'react-hot-toast'

const RISK_DIAL_COLOR = { Low: '#10b981', Medium: '#f59e0b', High: '#f97316', Critical: '#ef4444' }

function RiskDial({ score, level }) {
  const color = RISK_DIAL_COLOR[level] || '#3b82f6'
  const pct = Math.min(score, 100)
  const circumference = 2 * Math.PI * 54
  const offset = circumference * (1 - pct / 100)

  return (
    <div className="flex flex-col items-center">
      <div className="relative w-32 h-32">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
          <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="12" />
          <circle cx="60" cy="60" r="54" fill="none" stroke={color} strokeWidth="12"
            strokeDasharray={circumference} strokeDashoffset={offset}
            strokeLinecap="round" className="transition-all duration-1000" />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold text-white">{score.toFixed(0)}</span>
          <span className="text-xs text-slate-500">/100</span>
        </div>
      </div>
      <RiskBadge level={level} />
    </div>
  )
}

function FactorBar({ label, value, max = 1, color }) {
  const pct = Math.min((value / max) * 100, 100)
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-400 mb-1">
        <span>{label}</span>
        <span className="font-semibold text-slate-300">{typeof value === 'number' ? value.toFixed(3) : value}</span>
      </div>
      <div className="h-1.5 bg-surface-border rounded-full overflow-hidden">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: color || '#3b82f6' }} />
      </div>
    </div>
  )
}

export default function AdminPredictionPage() {
  const [shipments, setShipments]     = useState([])
  const [selectedId, setSelectedId]   = useState('')
  const [latest, setLatest]           = useState([])
  const [result, setResult]           = useState(null)
  const [comparisonResult, setComparisonResult] = useState(null)
  const [running, setRunning]         = useState(false)
  const [comparing, setComparing]     = useState(false)
  const [loadingLatest, setLoadingLatest] = useState(true)

  useEffect(() => {
    shipmentsAPI.list({ limit: 100 }).then(r => setShipments(r.data || [])).catch(() => {})
    predictionsAPI.latest(10)
      .then(r => setLatest(r.data || []))
      .catch(() => {})
      .finally(() => setLoadingLatest(false))
  }, [])

  const handleRunPrediction = async () => {
    if (!selectedId) return toast.error('Select a shipment first')
    setRunning(true); setResult(null)
    try {
      const r = await predictionsAPI.run(selectedId)
      setResult(r.data)
      toast.success('AI prediction complete!')
      // Refresh latest list
      predictionsAPI.latest(10).then(r => setLatest(r.data || [])).catch(() => {})
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Prediction failed')
    } finally {
      setRunning(false)
    }
  }

  const handleCompareModels = async () => {
    if (!selectedId) return toast.error('Select a shipment first')
    setComparing(true); setResult(null); setComparisonResult(null)
    try {
      const r = await predictionsAPI.compare(selectedId)
      setComparisonResult(r.data)
      toast.success('Model comparison complete!')
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Comparison failed')
    } finally {
      setComparing(false)
    }
  }

  const selectedShipment = shipments.find(s => s.id === selectedId)

  // Extract suggestions from result
  const suggestions = result?.suggestions || result?.feature_inputs?.suggestions || []
  const features    = result?.feature_inputs || {}

  return (
    <AppLayout title="AI Predictions">
      <div className="space-y-6 animate-slide-up">
        <SectionHeader
          title="AI Delay & Risk Prediction"
          subtitle="Run our Random Forest model to predict shipment delays, risk scores, and get preventive action recommendations."
        />

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

          {/* Left: Run prediction */}
          <div className="lg:col-span-2 space-y-5">

            {/* Shipment selector */}
            <div className="card p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                <Zap className="w-4 h-4 text-brand-400" /> Run Prediction
              </h3>
              <div>
                <label className="input-label">Select Shipment</label>
                <select className="input" value={selectedId} onChange={e => setSelectedId(e.target.value)}>
                  <option value="">-- Choose a shipment --</option>
                  {shipments.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.tracking_number} — {s.origin_city} → {s.destination_city}
                    </option>
                  ))}
                </select>
              </div>
              {selectedShipment && (
                <div className="bg-surface/40 border border-surface-border rounded-xl p-3 text-xs space-y-1.5">
                  <div className="flex justify-between"><span className="text-slate-500">Customer</span><span className="text-slate-300">{selectedShipment.customer?.full_name || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Transport</span><span className="text-slate-300 capitalize">{selectedShipment.transport_mode}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Carrier</span><span className="text-slate-300">{selectedShipment.carrier || '—'}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Current Risk</span><span><RiskBadge level={selectedShipment.risk_level} /></span></div>
                </div>
              )}
              <div className="flex gap-2">
                <button onClick={handleRunPrediction} disabled={running || comparing || !selectedId} className="btn-primary w-full justify-center">
                  {running ? <><LoadingSpinner size="sm" /> Running...</> : <><Zap className="w-4 h-4" /> Run Default AI</>}
                </button>
                <button onClick={handleCompareModels} disabled={running || comparing || !selectedId} className="btn-secondary w-full justify-center bg-slate-800 border-slate-700 hover:bg-slate-700">
                  {comparing ? <><LoadingSpinner size="sm" /> Comparing...</> : <><RefreshCw className="w-4 h-4" /> Compare Models</>}
                </button>
              </div>
            </div>

            {/* Result Dial */}
            {result && (
              <div className="card p-5 space-y-5">
                <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-brand-400" /> Prediction Result
                </h3>
                <div className="text-center">
                  <h4 className="text-sm font-bold text-white tracking-wide uppercase mb-4">Random Forest</h4>
                  <div className="flex justify-center mb-4">
                    <RiskDial score={result.risk_score} level={result.risk_level} />
                  </div>
                  <div className="text-sm text-slate-300 font-medium space-y-1">
                    <p>Risk Score : <span className="text-white font-bold">{result.risk_score}</span></p>
                    <p>Risk Level : <span className="text-white font-bold">{result.risk_level}</span></p>
                  </div>
                </div>
                <div className="space-y-3">
                  <FactorBar label="Delay Probability"  value={result.delay_probability} color="#3b82f6" />
                  <FactorBar label="Weather Risk Score" value={result.weather_score || 0} color="#f59e0b" />
                  {features.port_congestion    !== undefined && <FactorBar label="Port Congestion" value={features.port_congestion} color="#8b5cf6" />}
                  {features.carrier_reliability !== undefined && <FactorBar label="Carrier Reliability" value={features.carrier_reliability} color="#10b981" />}
                </div>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="bg-surface/40 border border-surface-border rounded-xl p-3">
                    <Clock className="w-4 h-4 text-amber-400 mx-auto mb-1" />
                    <span className="text-[10px] text-slate-500 block">Predicted Delay</span>
                    <p className="text-sm font-bold text-slate-200">{result.predicted_delay_days} days</p>
                  </div>
                  <div className="bg-surface/40 border border-surface-border rounded-xl p-3">
                    <BarChart2 className="w-4 h-4 text-brand-400 mx-auto mb-1" />
                    <span className="text-[10px] text-slate-500 block">Distance Est.</span>
                    <p className="text-sm font-bold text-slate-200">{features.distance_km?.toFixed(0) ?? '—'} km</p>
                  </div>
                </div>
                <p className="text-[10px] text-slate-500 text-center">Model: {result.model_version} · {formatDate(result.created_at)}</p>
              </div>
            )}
            {/* Comparison Result */}
            {comparisonResult && (
              <div className="card p-5 space-y-5 border border-brand-500/30 shadow-[0_0_15px_rgba(59,130,246,0.1)]">
                <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-brand-400" /> Model Comparison
                </h3>
                
                <div className="grid grid-cols-2 gap-4">
                  {/* Random Forest Column */}
                  <div className="bg-surface/60 rounded-xl p-4 border border-surface-border text-center space-y-3">
                    <h4 className="text-sm font-bold text-white tracking-wide uppercase">Random Forest</h4>
                    {comparisonResult.rf ? (
                      <>
                        <div className="flex justify-center">
                          <RiskDial score={comparisonResult.rf.risk_score} level={comparisonResult.rf.risk_level} />
                        </div>
                        <div className="text-xs text-slate-300 font-medium space-y-1 mb-2">
                          <p>Risk Score : <span className="text-white font-bold">{comparisonResult.rf.risk_score}</span></p>
                          <p>Risk Level : <span className="text-white font-bold">{comparisonResult.rf.risk_level}</span></p>
                        </div>
                        <div className="pt-2 border-t border-surface-border/50">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest">Delay Prob</span>
                            <span className="text-sm font-bold text-slate-200">{(comparisonResult.rf.delay_probability * 100).toFixed(1)}%</span>
                          </div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest">Confidence</span>
                            <span className="text-sm font-bold text-slate-200">{(comparisonResult.rf.confidence * 100).toFixed(1)}%</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest">Pred. Time</span>
                            <span className="text-sm font-bold text-slate-200">{comparisonResult.rf.prediction_time} ms</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500 py-10">Model Not Available</p>
                    )}
                  </div>
                  
                  {/* XGBoost Column */}
                  <div className="bg-surface/60 rounded-xl p-4 border border-surface-border text-center space-y-3">
                    <h4 className="text-sm font-bold text-white tracking-wide uppercase">XGBoost</h4>
                    {comparisonResult.xgboost ? (
                      <>
                        <div className="flex justify-center">
                          <RiskDial score={comparisonResult.xgboost.risk_score} level={comparisonResult.xgboost.risk_level} />
                        </div>
                        <div className="text-xs text-slate-300 font-medium space-y-1 mb-2">
                          <p>Risk Score : <span className="text-white font-bold">{comparisonResult.xgboost.risk_score}</span></p>
                          <p>Risk Level : <span className="text-white font-bold">{comparisonResult.xgboost.risk_level}</span></p>
                        </div>
                        <div className="pt-2 border-t border-surface-border/50">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest">Delay Prob</span>
                            <span className="text-sm font-bold text-slate-200">{(comparisonResult.xgboost.delay_probability * 100).toFixed(1)}%</span>
                          </div>
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest">Confidence</span>
                            <span className="text-sm font-bold text-slate-200">{(comparisonResult.xgboost.confidence * 100).toFixed(1)}%</span>
                          </div>
                          <div className="flex justify-between items-center">
                            <span className="text-[10px] text-slate-500 uppercase tracking-widest">Pred. Time</span>
                            <span className="text-sm font-bold text-slate-200">{comparisonResult.xgboost.prediction_time} ms</span>
                          </div>
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-slate-500 py-10">Model Not Available</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right: Suggestions + History */}
          <div className="lg:col-span-3 space-y-5">

            {/* Preventive Actions */}
            {suggestions.length > 0 && (
              <div className="card p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-amber-400" /> Preventive Action Recommendations
                </h3>
                <div className="space-y-2">
                  {suggestions.map((s, i) => (
                    <div key={i} className="flex items-start gap-2.5 bg-surface/40 border border-surface-border rounded-xl px-3 py-2.5">
                      <CheckCircle2 className="w-4 h-4 text-brand-400 flex-shrink-0 mt-0.5" />
                      <span className="text-xs text-slate-300 leading-relaxed">{s}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Predictions History */}
            <div className="card overflow-hidden">
              <div className="px-5 py-3 border-b border-surface-border flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                  <RefreshCw className="w-4 h-4 text-slate-400" /> Recent Prediction History
                </h3>
                <span className="text-xs text-slate-500">{latest.length} records</span>
              </div>
              {loadingLatest ? (
                <div className="flex h-48 items-center justify-center"><LoadingSpinner size="lg" /></div>
              ) : latest.length === 0 ? (
                <div className="py-10"><EmptyState icon={<ShieldAlert className="w-7 h-7" />} title="No predictions yet" description="Run your first AI prediction above." /></div>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Shipment ID</th><th>Risk Score</th><th>Delay Prob</th><th>Risk Level</th><th>Model</th><th>When</th>
                    </tr>
                  </thead>
                  <tbody>
                    {latest.map(p => (
                      <tr key={p.id}>
                        <td className="font-mono text-xs text-brand-400">{p.shipment_id.slice(0, 8)}…</td>
                        <td className="font-bold text-slate-200">{p.risk_score.toFixed(1)}</td>
                        <td className="text-slate-300">{(p.delay_probability * 100).toFixed(1)}%</td>
                        <td><RiskBadge level={p.risk_level} /></td>
                        <td className="text-xs text-slate-500">{p.model_version}</td>
                        <td className="text-xs text-slate-500">{formatDate(p.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  )
}
