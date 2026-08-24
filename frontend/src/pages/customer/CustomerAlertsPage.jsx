import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppLayout from '../../components/Layout/AppLayout'
import { EmptyState, SectionHeader, LoadingSpinner } from '../../components/shared'
import { alertsAPI } from '../../api'
import { Bell, Check, Eye, Trash2, CheckCircle2, ShieldAlert } from 'lucide-react'
import { formatDate } from '../../utils/helpers'
import toast from 'react-hot-toast'

export default function CustomerAlertsPage() {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadAlerts()
  }, [])

  const loadAlerts = () => {
    setLoading(true)
    alertsAPI.list()
      .then(res => {
        setAlerts(res.data || [])
      })
      .catch(err => {
        console.error('Error loading alerts:', err)
      })
      .finally(() => setLoading(false))
  }

  const handleMarkRead = async (id) => {
    try {
      await alertsAPI.markRead(id)
      setAlerts(prev => prev.map(a => a.id === id ? { ...a, is_read: true } : a))
      toast.success('Alert marked as read')
    } catch (err) {
      console.error(err)
      toast.error('Failed to update alert')
    }
  }

  const handleMarkAllRead = async () => {
    if (alerts.every(a => a.is_read)) return
    try {
      await alertsAPI.markAllRead()
      setAlerts(prev => prev.map(a => ({ ...a, is_read: true })))
      toast.success('All alerts marked as read')
    } catch (err) {
      console.error(err)
      toast.error('Failed to update alerts')
    }
  }

  const handleDelete = async (id) => {
    try {
      await alertsAPI.delete(id)
      setAlerts(prev => prev.filter(a => a.id !== id))
      toast.success('Notification removed')
    } catch (err) {
      console.error(err)
      toast.error('Failed to delete notification')
    }
  }

  // Count unread
  const unreadCount = alerts.filter(a => !a.is_read).length

  // Severity styling map
  const severityMap = {
    info: {
      border: 'border-l-blue-500 bg-blue-500/5',
      badge: 'bg-blue-500/10 text-blue-400 border border-blue-500/20',
      emoji: 'ℹ️'
    },
    warning: {
      border: 'border-l-yellow-500 bg-yellow-500/5',
      badge: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
      emoji: '⚠️'
    },
    danger: {
      border: 'border-l-orange-500 bg-orange-500/5',
      badge: 'bg-orange-500/10 text-orange-400 border border-orange-500/20',
      emoji: '🔶'
    },
    critical: {
      border: 'border-l-red-500 bg-red-500/5',
      badge: 'bg-red-500/10 text-red-400 border border-red-500/20',
      emoji: '🚨'
    }
  }

  return (
    <AppLayout title="Smart Alerts">
      <div className="space-y-6 animate-slide-up max-w-4xl mx-auto">
        <SectionHeader
          title="Smart Disruption Alerts"
          subtitle="Real-time warning updates regarding weather delay predictions and logistics status changes."
          action={
            alerts.length > 0 && unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="btn-secondary py-2 text-xs flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                Clear All Unread
              </button>
            )
          }
        />

        {loading ? (
          <div className="flex h-64 items-center justify-center">
            <LoadingSpinner size="lg" text="Retrieving smart notifications..." />
          </div>
        ) : alerts.length === 0 ? (
          <div className="card p-6">
            <EmptyState
              icon={<Bell className="w-8 h-8" />}
              title="No alerts logged"
              description="You have no notifications. Active routes are clear and running smoothly."
            />
          </div>
        ) : (
          <div className="space-y-4">
            {alerts.map(a => {
              const style = severityMap[a.severity] || severityMap.info
              return (
                <div
                  key={a.id}
                  className={`card p-5 border border-surface-border border-l-4 ${style.border} flex flex-col sm:flex-row sm:items-start justify-between gap-4 transition-all duration-200 ${!a.is_read ? 'shadow-glow border-brand-500/20' : 'opacity-70'}`}
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <span className="text-xl mt-0.5" role="img" aria-label={a.severity}>
                      {style.emoji}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-200">{a.title}</h3>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${style.badge}`}>
                          {a.severity}
                        </span>
                        {!a.is_read && (
                          <span className="w-2 h-2 rounded-full bg-brand-500 animate-pulse" />
                        )}
                      </div>
                      
                      <p className="text-xs text-slate-400 leading-relaxed">{a.message}</p>
                      
                      <div className="flex items-center gap-4 text-[10px] text-slate-500 pt-1">
                        <span>{formatDate(a.created_at)}</span>
                        {a.shipment && (
                          <span className="font-mono text-brand-400">
                            Shipment: {a.shipment.tracking_number}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {a.shipment && (
                      <Link
                        to={`/customer/track?tracking_number=${a.shipment.tracking_number}`}
                        className="btn-secondary py-1.5 px-2.5 text-xs flex items-center gap-1.5"
                        title="Track Shipment"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Track
                      </Link>
                    )}

                    {!a.is_read && (
                      <button
                        onClick={() => handleMarkRead(a.id)}
                        className="btn-secondary py-1.5 px-2.5 text-xs text-emerald-400 hover:text-white hover:bg-emerald-600/20 border-emerald-500/20"
                        title="Mark as Read"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Clear
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(a.id)}
                      className="btn-ghost py-1.5 px-2 text-xs text-red-400 hover:bg-red-500/10 hover:text-red-300"
                      title="Delete notification"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </AppLayout>
  )
}