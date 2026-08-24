// Utility helpers used across components

/**
 * Get Tailwind badge class based on shipment status
 */
export function getStatusBadge(status) {
  const map = {
    pending:          'badge-yellow',
    processing:       'badge-blue',
    in_transit:       'badge-purple',
    near_destination: 'badge-orange',
    delayed:          'badge-red',
    delivered:        'badge-green',
    cancelled:        'badge-gray',
  }
  return map[status] || 'badge-gray'
}

export function getStatusLabel(status) {
  const map = {
    pending:          'Pending',
    processing:       'Processing',
    in_transit:       'In Transit',
    near_destination: 'Near Destination',
    delayed:          'Delayed',
    delivered:        'Delivered',
    cancelled:        'Cancelled',
  }
  return map[status] || status
}

export function formatRemainingETA(remaining_eta, status) {
  if (status === 'delivered') return { label: 'Delivered', color: 'text-emerald-400' }
  if (status === 'cancelled') return { label: 'Cancelled', color: 'text-slate-400' }
  if (remaining_eta === undefined || remaining_eta === null) return null
  
  const totalDays = remaining_eta
  if (totalDays <= 0) return { label: 'Delivered', color: 'text-emerald-400' }
  if (totalDays < 0.042) return { label: '< 1 hour', color: 'text-emerald-400' }
  if (totalDays < 1) return { label: `${Math.round(totalDays * 24)} hrs`, color: 'text-amber-400' }
  return { label: `${totalDays.toFixed(1)} days`, color: 'text-slate-200' }
}

/**
 * Get CSS class for risk level text color
 */
export function getRiskClass(level) {
  const map = {
    Low:      'risk-low',
    Medium:   'risk-medium',
    High:     'risk-high',
    Critical: 'risk-critical',
  }
  return map[level] || 'text-slate-400'
}

export function getRiskBadge(level) {
  const map = {
    Low:      'badge-green',
    Medium:   'badge-yellow',
    High:     'badge-orange',
    Critical: 'badge-red',
  }
  return map[level] || 'badge-gray'
}

/**
 * Get badge class for alert severity
 */
export function getAlertBadge(severity) {
  const map = {
    info:     'badge-blue',
    warning:  'badge-yellow',
    danger:   'badge-orange',
    critical: 'badge-red',
  }
  return map[severity] || 'badge-gray'
}

/**
 * Format a number as a percentage with 1 decimal
 */
export function formatPct(val) {
  return `${(val * 100).toFixed(1)}%`
}

/**
 * Format date to readable string
 */
export function formatDate(dateStr) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
  })
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

/**
 * Risk score to color gradient string (for progress bars)
 */
export function getRiskColor(score) {
  if (score < 25) return '#10b981'    // green
  if (score < 50) return '#f59e0b'    // yellow
  if (score < 75) return '#f97316'    // orange
  return '#ef4444'                     // red
}

/**
 * Recharts colors palette
 */
export const CHART_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#ef4444',
  '#8b5cf6', '#06b6d4', '#f97316', '#84cc16',
]
