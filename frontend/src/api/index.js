import api from './axios'

// ── Auth ──────────────────────────────────────────────
export const authAPI = {
  login:         (d) => api.post('/api/auth/login', d),
  register:      (d) => api.post('/api/auth/register', d),
  me:            ()  => api.get('/api/auth/me'),
  updateProfile: (d) => api.patch('/api/auth/update-profile', d),
}

// ── Shipments ─────────────────────────────────────────
export const shipmentsAPI = {
  list:            (params) => api.get('/api/shipments', { params }),
  get:             (id)     => api.get(`/api/shipments/${id}`),
  track:           (num)    => api.get(`/api/shipments/track/${num}`),
  create:          (d)      => api.post('/api/shipments', d),
  update:          (id, d)  => api.put(`/api/shipments/${id}`, d),
  delete:          (id)     => api.delete(`/api/shipments/${id}`),
  events:          (id)     => api.get(`/api/shipments/${id}/events`),
  addEvent:        (id, d)  => api.post(`/api/shipments/${id}/events`, d),
  // Waypoint tracking
  setWaypoints:    (id, waypoints) => api.post(`/api/shipments/${id}/set-waypoints`, { waypoints }),
  advanceWaypoint: (id)            => api.post(`/api/shipments/${id}/advance-waypoint`),
  selectRoute:     (id, routeKey)  => api.post(`/api/shipments/${id}/select-route`, { route_key: routeKey }),
}

// ── Customers ─────────────────────────────────────────
export const customersAPI = {
  list:       (params) => api.get('/api/customers', { params }),
  get:        (id)     => api.get(`/api/customers/${id}`),
  activate:   (id)     => api.patch(`/api/customers/${id}/activate`),
  deactivate: (id)     => api.patch(`/api/customers/${id}/deactivate`),
}

// ── Alerts ────────────────────────────────────────────
export const alertsAPI = {
  list:        (params) => api.get('/api/alerts', { params }),
  create:      (d)      => api.post('/api/alerts', d),
  markRead:    (id)     => api.patch(`/api/alerts/${id}/read`),
  markAllRead: ()       => api.patch('/api/alerts/read-all'),
  delete:      (id)     => api.delete(`/api/alerts/${id}`),
  unreadCount: ()       => api.get('/api/alerts/count/unread'),
}

// ── Reports ───────────────────────────────────────────
export const reportsAPI = {
  dashboardStats:     () => api.get('/api/reports/dashboard-stats'),
  customerStats:      () => api.get('/api/reports/customer-stats'),
  statusBreakdown:    () => api.get('/api/reports/status-breakdown'),
  riskBreakdown:      () => api.get('/api/reports/risk-breakdown'),
  transportBreakdown: () => api.get('/api/reports/transport-mode-breakdown'),
  monthlyTrends:      () => api.get('/api/reports/monthly-trends'),
  topRoutes:          () => api.get('/api/reports/top-routes'),
}

// ── Predictions ───────────────────────────────────────
export const predictionsAPI = {
  run:        (shipment_id) => api.post('/api/predictions/run', { shipment_id }),
  compare:    (shipment_id) => api.post('/api/predictions/compare', { shipment_id }),
  byShipment: (id)          => api.get(`/api/predictions/shipment/${id}`),
  latest:     (limit = 10)  => api.get('/api/predictions/latest', { params: { limit } }),
}

// ── Weather ───────────────────────────────────────────
export const weatherAPI = {
  city:     (city, country)                           => api.get('/api/weather/city', { params: { city, country } }),
  shipment: (origin_city, origin_country, dest_city, dest_country) =>
    api.get('/api/weather/shipment', { params: { origin_city, origin_country, dest_city, dest_country } }),
}

// ── News ──────────────────────────────────────────────
export const newsAPI = {
  logistics: (limit = 15)       => api.get('/api/news',       { params: { limit } }),
  city:      (city, limit = 8)  => api.get('/api/news/city',  { params: { city, limit } }),
}

// ── Routes ────────────────────────────────────────────
export const routesAPI = {
  info: (origin_lat, origin_lng, dest_lat, dest_lng) =>
    api.get('/api/routes/info', { params: { origin_lat, origin_lng, dest_lat, dest_lng } }),
  byCity: (source, destination, profile = 'driving-car') =>
    api.get('/api/routes/by-city', { params: { source, destination, profile } }),
  optimize: (data) => api.post('/api/routes/optimize', data),
}
