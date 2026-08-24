/**
 * AdminAlertsPage — Manages system alerts + displays NewsAPI disruption news feed.
 * Tabs: System Alerts | Logistics News
 */
import { useEffect, useState } from 'react'
import AppLayout from '../../components/Layout/AppLayout'
import { SectionHeader, AlertIcon, LoadingSpinner, EmptyState, Modal } from '../../components/shared'
import { alertsAPI, newsAPI } from '../../api'
import {
  Bell, Newspaper, ExternalLink, RefreshCw, CheckCheck,
  Trash2, Plus, AlertTriangle, Clock, Radio
} from 'lucide-react'
import { formatDate } from '../../utils/helpers'
import toast from 'react-hot-toast'

const URGENCY_COLORS = {
  critical: 'bg-red-500/15 text-red-400 ring-1 ring-red-500/30',
  high:     'bg-orange-500/15 text-orange-400 ring-1 ring-orange-500/30',
  medium:   'bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30',
  low:      'bg-blue-500/15 text-blue-400 ring-1 ring-blue-500/30',
}

const CATEGORY_ICONS = {
  'Weather Disruption': '⛈️',
  'Labor Strike':       '🚧',
  'Accident':           '💥',
  'Route Blocked':      '🚫',
  'Supply Disruption':  '📦',
  'Trade Policy':       '🏛️',
  'Logistics News':     '📰',
}

function NewsCard({ article }) {
  return (
    <div className="card p-4 hover:border-brand-500/20 transition-all duration-200 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-lg">{CATEGORY_ICONS[article.category] || '📰'}</span>
          <span className={`badge text-[10px] px-2 py-0.5 rounded-full font-semibold ${URGENCY_COLORS[article.urgency] || URGENCY_COLORS.low}`}>
            {article.urgency.toUpperCase()}
          </span>
          <span className="badge bg-slate-500/15 text-slate-400 text-[10px]">{article.category}</span>
        </div>
        <span className="text-[10px] text-slate-500 shrink-0 flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {new Date(article.published_at).toLocaleDateString()}
        </span>
      </div>

      <div>
        <h4 className="text-sm font-semibold text-slate-200 leading-snug">{article.title}</h4>
        {article.description && (
          <p className="text-xs text-slate-400 mt-1.5 line-clamp-3 leading-relaxed">{article.description}</p>
        )}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-[10px] text-slate-500">Source: <b className="text-slate-400">{article.source}</b></span>
        {article.url && article.url !== '#' && (
          <a href={article.url} target="_blank" rel="noreferrer"
            className="flex items-center gap-1 text-[10px] text-brand-400 hover:text-brand-300 transition-colors">
            Read more <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  )
}

export default function AdminAlertsPage() {
  const [tab, setTab]           = useState('alerts')
  const [alerts, setAlerts]     = useState([])
  const [news, setNews]         = useState([])
  const [alertLoading, setAlertLoading] = useState(true)
  const [newsLoading, setNewsLoading]   = useState(false)
  const [showCreate, setShowCreate]     = useState(false)
  const [form, setForm]         = useState({ title: '', message: '', severity: 'info', alert_type: 'system' })

  useEffect(() => { fetchAlerts() }, [])

  const fetchAlerts = () => {
    setAlertLoading(true)
    alertsAPI.list()
      .then(r => setAlerts(r.data || []))
      .catch(() => {})
      .finally(() => setAlertLoading(false))
  }

  const fetchNews = () => {
    if (news.length > 0) return  // already loaded
    setNewsLoading(true)
    newsAPI.logistics()
      .then(r => setNews(r.data?.articles || []))
      .catch(() => setNews([]))
      .finally(() => setNewsLoading(false))
  }

  const handleTabChange = (t) => {
    setTab(t)
    if (t === 'news') fetchNews()
  }

  const handleMarkAllRead = async () => {
    await alertsAPI.markAllRead()
    toast.success('All alerts marked as read')
    fetchAlerts()
  }

  const handleDelete = async (id) => {
    await alertsAPI.delete(id)
    toast.success('Alert deleted')
    setAlerts(a => a.filter(x => x.id !== id))
  }

  const handleMarkRead = async (id) => {
    await alertsAPI.markRead(id)
    setAlerts(a => a.map(x => x.id === id ? { ...x, is_read: true } : x))
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    try {
      await alertsAPI.create(form)
      toast.success('Alert created')
      setShowCreate(false)
      setForm({ title: '', message: '', severity: 'info', alert_type: 'system' })
      fetchAlerts()
    } catch { toast.error('Failed to create alert') }
  }

  const unread = alerts.filter(a => !a.is_read).length

  return (
    <AppLayout title="Alerts & News">
      <div className="space-y-6 animate-slide-up">
        <SectionHeader
          title="Alerts & Disruption News"
          subtitle="System alerts, AI risk notifications, and real-time logistics disruption intelligence."
          action={
            <button onClick={() => setShowCreate(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> New Alert
            </button>
          }
        />

        {/* Tabs */}
        <div className="flex gap-2 border-b border-surface-border pb-0">
          {[
            { key: 'alerts', label: `System Alerts`, icon: <Bell className="w-4 h-4" />, badge: unread },
            { key: 'news',   label: 'Logistics News',  icon: <Newspaper className="w-4 h-4" />, badge: null },
          ].map(t => (
            <button
              key={t.key}
              onClick={() => handleTabChange(t.key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors ${
                tab === t.key ? 'border-brand-500 text-brand-400' : 'border-transparent text-slate-500 hover:text-slate-300'
              }`}
            >
              {t.icon} {t.label}
              {t.badge > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {t.badge}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* System Alerts Tab */}
        {tab === 'alerts' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">{alerts.length} total alerts, {unread} unread</p>
              <div className="flex gap-2">
                <button onClick={fetchAlerts} className="btn-secondary text-xs">
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
                {unread > 0 && (
                  <button onClick={handleMarkAllRead} className="btn-secondary text-xs">
                    <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
                  </button>
                )}
              </div>
            </div>

            {alertLoading ? (
              <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" text="Loading alerts..." /></div>
            ) : alerts.length === 0 ? (
              <div className="card p-8">
                <EmptyState icon={<Bell className="w-8 h-8" />} title="No alerts" description="No system alerts have been created yet." />
              </div>
            ) : (
              <div className="space-y-3">
                {alerts.map(a => {
                  const borderColor = { info: 'border-l-blue-500', warning: 'border-l-yellow-500', danger: 'border-l-orange-500', critical: 'border-l-red-500' }
                  return (
                    <div key={a.id} className={`card p-4 flex items-start gap-4 border-l-4 ${borderColor[a.severity] || borderColor.info} ${!a.is_read ? 'opacity-100' : 'opacity-60'}`}>
                      <AlertIcon severity={a.severity} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-semibold text-slate-200">{a.title}</h4>
                            {!a.is_read && <span className="badge bg-brand-500/20 text-brand-400 text-[9px]">NEW</span>}
                          </div>
                          <span className="text-[10px] text-slate-500 flex items-center gap-1 shrink-0">
                            <Clock className="w-3 h-3" /> {formatDate(a.created_at)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{a.message}</p>
                        <div className="flex items-center gap-2 mt-2">
                          <span className="badge bg-slate-700/50 text-slate-400 text-[9px]">{a.alert_type}</span>
                          {!a.is_read && (
                            <button onClick={() => handleMarkRead(a.id)} className="text-[10px] text-brand-400 hover:text-brand-300">
                              Mark read
                            </button>
                          )}
                        </div>
                      </div>
                      <button onClick={() => handleDelete(a.id)} className="btn-danger text-xs p-1.5 rounded-lg">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Logistics News Tab */}
        {tab === 'news' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="w-4 h-4 text-red-400 animate-pulse" />
                <p className="text-sm text-slate-400">Live logistics disruption intelligence from global news sources</p>
              </div>
              <button onClick={() => { setNews([]); fetchNews() }} className="btn-secondary text-xs">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {newsLoading ? (
              <div className="flex h-64 items-center justify-center"><LoadingSpinner size="lg" text="Fetching disruption news..." /></div>
            ) : news.length === 0 ? (
              <div className="card p-8">
                <EmptyState icon={<Newspaper className="w-8 h-8" />} title="No news available" description="No logistics disruption news found." />
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {news.map((article, i) => <NewsCard key={i} article={article} />)}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Alert Modal */}
      <Modal open={showCreate} onClose={() => setShowCreate(false)} title="Create New Alert">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="input-label">Alert Title</label>
            <input required className="input" placeholder="e.g. High Risk Shipment Detected" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <label className="input-label">Message</label>
            <textarea required rows={3} className="input resize-none" placeholder="Detailed alert message..." value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Severity</label>
              <select className="input" value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })}>
                <option value="info">ℹ️ Info</option>
                <option value="warning">⚠️ Warning</option>
                <option value="danger">🔶 Danger</option>
                <option value="critical">🚨 Critical</option>
              </select>
            </div>
            <div>
              <label className="input-label">Type</label>
              <select className="input" value={form.alert_type} onChange={e => setForm({ ...form, alert_type: e.target.value })}>
                <option value="system">System</option>
                <option value="weather">Weather</option>
                <option value="delay">Delay</option>
                <option value="risk">Risk</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <button type="button" className="btn-secondary" onClick={() => setShowCreate(false)}>Cancel</button>
            <button type="submit" className="btn-primary">Create Alert</button>
          </div>
        </form>
      </Modal>
    </AppLayout>
  )
}
