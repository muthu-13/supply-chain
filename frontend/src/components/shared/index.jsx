import { getRiskClass, getRiskBadge, getRiskColor } from '../../utils/helpers'
export { default as WaypointTimeline } from './WaypointTimeline'


/**
 * StatCard — KPI card with icon, value, label, and optional trend
 */
export function StatCard({ icon, label, value, subtext, color = 'blue', trend }) {
  const colorMap = {
    blue:   'from-blue-500/20 to-blue-600/10 text-blue-400',
    green:  'from-emerald-500/20 to-emerald-600/10 text-emerald-400',
    yellow: 'from-yellow-500/20 to-yellow-600/10 text-yellow-400',
    red:    'from-red-500/20 to-red-600/10 text-red-400',
    purple: 'from-purple-500/20 to-purple-600/10 text-purple-400',
    orange: 'from-orange-500/20 to-orange-600/10 text-orange-400',
  }

  return (
    <div className="stat-card animate-fade-in">
      <div className={`stat-icon bg-gradient-to-br ${colorMap[color]}`}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-500 uppercase tracking-wider font-medium">{label}</p>
        <p className="text-2xl font-bold text-white mt-0.5">{value}</p>
        {subtext && <p className="text-xs text-slate-500 mt-0.5">{subtext}</p>}
        {trend !== undefined && (
          <p className={`text-xs font-medium mt-1 ${trend >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
            {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}% vs last month
          </p>
        )}
      </div>
    </div>
  )
}

/**
 * RiskBadge — shows risk level with color coding
 */
export function RiskBadge({ level }) {
  return (
    <span className={`badge ${getRiskBadge(level)}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {level}
    </span>
  )
}

/**
 * StatusBadge — shows shipment status with color coding
 */
export function StatusBadge({ status }) {
  const labelMap = {
    pending:          'Pending',
    processing:       'Processing',
    in_transit:       'In Transit',
    near_destination: 'Near Destination',
    delayed:          'Delayed',
    delivered:        'Delivered',
    cancelled:        'Cancelled',
  }
  const classMap = {
    pending:          'badge-yellow',
    processing:       'badge-blue',
    in_transit:       'badge-purple',
    near_destination: 'badge-orange',
    delayed:          'badge-red',
    delivered:        'badge-green',
    cancelled:        'badge-gray',
  }
  return (
    <span className={`badge ${classMap[status] || 'badge-gray'}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      {labelMap[status] || status}
    </span>
  )
}

/**
 * RiskScoreBar — horizontal progress bar showing risk score 0–100
 */
export function RiskScoreBar({ score }) {
  const color = getRiskColor(score)
  return (
    <div className="flex items-center gap-2">
      <div className="progress-bar flex-1">
        <div
          className="progress-fill"
          style={{ width: `${score}%`, backgroundColor: color }}
        />
      </div>
      <span className="text-xs font-semibold w-8 text-right" style={{ color }}>
        {score.toFixed(0)}
      </span>
    </div>
  )
}

/**
 * LoadingSpinner
 */
export function LoadingSpinner({ size = 'md', text }) {
  const sizeMap = { sm: 'w-5 h-5', md: 'w-8 h-8', lg: 'w-12 h-12' }
  return (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className={`${sizeMap[size]} border-2 border-brand-500/30 border-t-brand-500 rounded-full animate-spin`} />
      {text && <p className="text-sm text-slate-400">{text}</p>}
    </div>
  )
}

/**
 * Empty state component
 */
export function EmptyState({ icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-16 h-16 bg-surface-card rounded-2xl flex items-center justify-center mb-4 text-slate-500">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-slate-300 mb-1">{title}</h3>
      <p className="text-sm text-slate-500 max-w-xs mb-4">{description}</p>
      {action}
    </div>
  )
}

/**
 * Modal wrapper
 */
export function Modal({ open, onClose, title, children }) {
  if (!open) return null
  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal-box">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          <button onClick={onClose} className="btn-ghost w-8 h-8 justify-center rounded-lg text-xl leading-none">×</button>
        </div>
        <div className="glow-divider mb-5" />
        {children}
      </div>
    </div>
  )
}

/**
 * Section header with optional action button
 */
export function SectionHeader({ title, subtitle, action }) {
  return (
    <div className="flex items-start justify-between gap-4 mb-6">
      <div>
        <h2 className="text-xl font-bold text-white">{title}</h2>
        {subtitle && <p className="text-sm text-slate-400 mt-0.5">{subtitle}</p>}
      </div>
      {action && <div className="flex-shrink-0">{action}</div>}
    </div>
  )
}

/**
 * Alert severity icon component
 */
export function AlertIcon({ severity }) {
  const map = {
    info:     { emoji: 'ℹ️', cls: 'text-blue-400 bg-blue-500/10' },
    warning:  { emoji: '⚠️', cls: 'text-yellow-400 bg-yellow-500/10' },
    danger:   { emoji: '🔶', cls: 'text-orange-400 bg-orange-500/10' },
    critical: { emoji: '🚨', cls: 'text-red-400 bg-red-500/10' },
  }
  const { emoji, cls } = map[severity] || map.info
  return (
    <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${cls}`}>
      <span className="text-lg">{emoji}</span>
    </div>
  )
}

export { default as ThemeToggle } from './ThemeToggle'
