import { Bell, Search } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useEffect, useState } from 'react'
import { alertsAPI } from '../../api'
import { Link } from 'react-router-dom'
import { ThemeToggle } from '../shared'

export default function Navbar({ title = '' }) {
  const { user, isAdmin } = useAuth()
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    alertsAPI.unreadCount()
      .then(r => setUnread(r.data.unread_count))
      .catch(() => {})
    const interval = setInterval(() => {
      alertsAPI.unreadCount()
        .then(r => setUnread(r.data.unread_count))
        .catch(() => {})
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  const alertPath = isAdmin ? '/admin/alerts' : '/customer/alerts'

  return (
    <header className="app-navbar sticky top-0 z-20 px-6 py-4 flex items-center justify-between">
      <div>
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h1>
        <p className="text-xs text-slate-500 dark:text-slate-500">
          {new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
        </p>
      </div>

      <div className="flex items-center gap-3">
        {/* Theme toggle */}
        <ThemeToggle />

        {/* Alerts bell */}
        <Link to={alertPath} className="relative btn-ghost w-9 h-9 justify-center rounded-xl">
          <Bell className="w-4 h-4" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center animate-pulse-slow">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Link>

        {/* Avatar */}
        <div className="w-9 h-9 bg-gradient-to-br from-brand-500 to-indigo-600 rounded-xl flex items-center justify-center text-white text-sm font-bold shadow-glow flex-shrink-0">
          {user?.full_name?.[0]?.toUpperCase() || 'U'}
        </div>
      </div>
    </header>
  )
}
