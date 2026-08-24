import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, Package, Users, Brain, AlertTriangle,
  BarChart3, Shield, LogOut, ChevronLeft, ChevronRight,
  ShoppingCart, Truck, Bell, Home, Map, User
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useState } from 'react'
import toast from 'react-hot-toast'

const adminLinks = [
  { to: '/admin/dashboard',    icon: LayoutDashboard, label: 'Dashboard'     },
  { to: '/admin/shipments',    icon: Package,         label: 'Shipments'     },
  { to: '/admin/customers',    icon: Users,           label: 'Customers'     },
  { to: '/admin/prediction',   icon: Brain,           label: 'AI Prediction' },
  { to: '/admin/risk',         icon: Shield,          label: 'Risk Analysis' },
  { to: '/admin/alerts',       icon: Bell,            label: 'Smart Alerts'  },
  { to: '/admin/reports',      icon: BarChart3,       label: 'Reports'       },
]

const customerLinks = [
  { to: '/customer/dashboard', icon: Home,         label: 'Dashboard'    },
  { to: '/customer/shipments', icon: Package,      label: 'My Shipments' },
  { to: '/customer/order',     icon: ShoppingCart, label: 'Place Order'  },
  { to: '/customer/track',     icon: Map,          label: 'Track'        },
  { to: '/customer/alerts',    icon: Bell,         label: 'Alerts'       },
  { to: '/customer/profile',   icon: User,         label: 'Profile'      },
]

export default function Sidebar() {
  const { user, isAdmin, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)

  const links = isAdmin ? adminLinks : customerLinks

  const handleLogout = () => {
    logout()
    toast.success('Logged out successfully')
    navigate('/login')
  }

  return (
    <aside
      className={`
        flex flex-col h-screen sticky top-0 bg-surface-card border-r border-surface-border
        transition-all duration-300 ease-in-out z-30
        ${collapsed ? 'w-16' : 'w-60'}
      `}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-surface-border">
        <div className="flex-shrink-0 w-9 h-9 bg-gradient-to-br from-brand-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-glow">
          <Truck className="w-5 h-5 text-white" />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">SupplyChain AI</p>
            <p className="text-xs text-slate-500 truncate capitalize">{user?.role}</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `nav-link ${isActive ? 'active' : ''} ${collapsed ? 'justify-center' : ''}`
            }
            title={collapsed ? label : undefined}
          >
            <Icon className="w-5 h-5 flex-shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </NavLink>
        ))}
      </nav>

      {/* Bottom: user info + logout */}
      <div className="border-t border-surface-border px-2 py-3 space-y-1">
        {!collapsed && (
          <div className="px-3 py-2 rounded-xl bg-surface/50">
            <p className="text-xs font-medium text-slate-300 truncate">{user?.full_name}</p>
            <p className="text-xs text-slate-500 truncate">{user?.email}</p>
          </div>
        )}
        <button
          onClick={handleLogout}
          className={`nav-link w-full text-red-400 hover:text-red-300 hover:bg-red-500/10 ${collapsed ? 'justify-center' : ''}`}
          title={collapsed ? 'Logout' : undefined}
        >
          <LogOut className="w-5 h-5 flex-shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
      </div>

      {/* Collapse toggle */}
      <button
        onClick={() => setCollapsed(p => !p)}
        className="absolute -right-3 top-20 w-6 h-6 bg-surface-card border border-surface-border rounded-full flex items-center justify-center text-slate-400 hover:text-slate-100 transition-colors shadow-card"
      >
        {collapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
      </button>
    </aside>
  )
}
