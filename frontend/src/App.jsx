import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { LoadingSpinner } from './components/shared'

// Auth pages
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'

// Admin pages
import AdminDashboard   from './pages/admin/DashboardPage'
import AdminShipments   from './pages/admin/ShipmentsPage'
import AdminCustomers   from './pages/admin/CustomersPage'
import AdminPrediction  from './pages/admin/PredictionPage'
import AdminRisk        from './pages/admin/RiskAnalysisPage'
import AdminAlerts      from './pages/admin/AlertsPage'
import AdminReports     from './pages/admin/ReportsPage'
import AdminRoutePlanner from './pages/admin/RoutePlannerPage'

// Customer pages
import CustomerDashboard from './pages/customer/CustomerDashboard'
import CustomerShipments from './pages/customer/MyShipmentsPage'
import PlaceOrderPage    from './pages/customer/PlaceOrderPage'
import ShipmentAnalysisPage from './pages/customer/ShipmentAnalysisPage'
import TrackPage         from './pages/customer/TrackPage'
import CustomerAlerts    from './pages/customer/CustomerAlertsPage'
import CustomerProfile   from './pages/customer/ProfilePage'

import HomePage from './pages/HomePage'

function ProtectedRoute({ children, role }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="flex h-screen items-center justify-center">
      <LoadingSpinner size="lg" text="Loading..." />
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  if (role && user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin/dashboard' : '/customer/dashboard'} replace />
  return children
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) return (
    <div className="flex h-screen items-center justify-center">
      <LoadingSpinner size="lg" text="Loading..." />
    </div>
  )

  return (
    <Routes>
      {/* Public Landing Page */}
      <Route path="/" element={<HomePage />} />
      
      {/* Auth */}
      <Route path="/login"    element={user ? <Navigate to={user.role === 'admin' ? '/admin/dashboard' : '/customer/dashboard'} /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/customer/dashboard" /> : <RegisterPage />} />

      {/* Admin */}
      <Route path="/admin/dashboard"  element={<ProtectedRoute role="admin"><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/shipments"  element={<ProtectedRoute role="admin"><AdminShipments /></ProtectedRoute>} />
      <Route path="/admin/customers"  element={<ProtectedRoute role="admin"><AdminCustomers /></ProtectedRoute>} />
      <Route path="/admin/prediction" element={<ProtectedRoute role="admin"><AdminPrediction /></ProtectedRoute>} />
      <Route path="/admin/risk"       element={<ProtectedRoute role="admin"><AdminRisk /></ProtectedRoute>} />
      <Route path="/admin/alerts"     element={<ProtectedRoute role="admin"><AdminAlerts /></ProtectedRoute>} />
      <Route path="/admin/reports"       element={<ProtectedRoute role="admin"><AdminReports /></ProtectedRoute>} />
      <Route path="/admin/route-planner" element={<ProtectedRoute role="admin"><AdminRoutePlanner /></ProtectedRoute>} />

      {/* Customer */}
      <Route path="/customer/dashboard" element={<ProtectedRoute role="customer"><CustomerDashboard /></ProtectedRoute>} />
      <Route path="/customer/shipments" element={<ProtectedRoute role="customer"><CustomerShipments /></ProtectedRoute>} />
      <Route path="/customer/order"     element={<ProtectedRoute role="customer"><PlaceOrderPage /></ProtectedRoute>} />
      <Route path="/customer/shipment-analysis/:shipmentId" element={<ProtectedRoute role="customer"><ShipmentAnalysisPage /></ProtectedRoute>} />
      <Route path="/customer/track"     element={<ProtectedRoute role="customer"><TrackPage /></ProtectedRoute>} />
      <Route path="/customer/alerts"    element={<ProtectedRoute role="customer"><CustomerAlerts /></ProtectedRoute>} />
      <Route path="/customer/profile"   element={<ProtectedRoute role="customer"><CustomerProfile /></ProtectedRoute>} />

      {/* Default redirect */}
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}
