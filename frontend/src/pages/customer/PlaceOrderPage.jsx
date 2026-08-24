/**
 * PlaceOrderPage — Create a new shipment with:
 *   • Source & destination city (dropdown + custom text)
 *   • Product name, quantity, cargo type
 *   • Transport mode & carrier
 *   • Shipment date & expected delivery date
 *   • Redirects to Track page after successful order
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AppLayout from '../../components/Layout/AppLayout'
import { SectionHeader, LoadingSpinner } from '../../components/shared'
import { shipmentsAPI } from '../../api'
import { ClipboardList, Navigation, Ship, Package, Calendar, AlertCircle, CheckCircle2, MapPin, ArrowRight } from 'lucide-react'
import toast from 'react-hot-toast'

const PORT_HUBS = [
  { city: 'Chennai', country: 'India', lat: 13.0827, lng: 80.2707 },
  { city: 'Mumbai', country: 'India', lat: 19.0760, lng: 72.8777 },
  { city: 'Delhi', country: 'India', lat: 28.6139, lng: 77.2090 },
  { city: 'Bangalore', country: 'India', lat: 12.9716, lng: 77.5946 },
  { city: 'Hyderabad', country: 'India', lat: 17.3850, lng: 78.4867 },
  { city: 'Kolkata', country: 'India', lat: 22.5726, lng: 88.3639 },
  { city: 'Singapore', country: 'Singapore', lat: 1.3521, lng: 103.8198 },
  { city: 'Shanghai', country: 'China', lat: 31.2304, lng: 121.4737 },
  { city: 'Beijing', country: 'China', lat: 39.9042, lng: 116.4074 },
  { city: 'Tokyo', country: 'Japan', lat: 35.6762, lng: 139.6503 },
  { city: 'Rotterdam', country: 'Netherlands', lat: 51.9244, lng: 4.4777 },
  { city: 'London', country: 'United Kingdom', lat: 51.5074, lng: -0.1278 },
  { city: 'New York', country: 'United States', lat: 40.7128, lng: -74.0060 },
  { city: 'Los Angeles', country: 'United States', lat: 34.0522, lng: -118.2437 },
  { city: 'Dubai', country: 'UAE', lat: 25.2048, lng: 55.2708 },
  { city: 'Sydney', country: 'Australia', lat: -33.8688, lng: 151.2093 },
  { city: 'São Paulo', country: 'Brazil', lat: -23.5505, lng: -46.6333 },
  { city: 'Hamburg', country: 'Germany', lat: 53.5753, lng: 10.0153 },
]

const CARRIERS = [
  'DHL', 'FedEx', 'UPS', 'Maersk', 'MSC', 'Evergreen',
  'COSCO', 'CMA CGM', 'DB Schenker', 'Kuehne+Nagel',
]

const MODES = [
  { value: 'sea', label: '🚢 Sea Freight' },
  { value: 'air', label: '✈️ Air Cargo' },
  { value: 'road', label: '🚛 Road / Truck' },
  { value: 'rail', label: '🚂 Rail Freight' },
]

const CARGO_TYPES = [
  'General', 'Cold Chain', 'Hazardous', 'Fragile', 'Dry Bulk',
  'Electronics', 'Textiles', 'Automotive Parts', 'Pharmaceuticals', 'Food & Beverage',
]

/** Format a date for datetime-local input */
const toDatetimeLocal = (d) => {
  const offset = d.getTimezoneOffset()
  const localDate = new Date(d.getTime() - (offset * 60 * 1000))
  return localDate.toISOString().slice(0, 16)
}

export default function PlaceOrderPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [placedOrder, setPlacedOrder] = useState(null)

  // Route
  const [originIndex, setOriginIndex] = useState('0')
  const [destIndex, setDestIndex] = useState('3')

  // Cargo
  const [productName, setProductName] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [cargoType, setCargoType] = useState('General')
  const [weight, setWeight] = useState(500)
  const [volume, setVolume] = useState(5)
  const [description, setDescription] = useState('')

  // Logistics
  const [mode, setMode] = useState('sea')
  const [carrier, setCarrier] = useState('Maersk')
  const [estimatedDays, setEstimatedDays] = useState(14)

  // Dates
  const today = new Date()
  const defaultDelivery = new Date(today); defaultDelivery.setDate(today.getDate() + 14)
  const [shipmentDate, setShipmentDate] = useState(toDatetimeLocal(today))
  const [expectedDelivery, setExpectedDelivery] = useState(toDatetimeLocal(defaultDelivery))

  const handleModeChange = (m) => {
    setMode(m)
    const dayDefaults = { sea: 21, air: 3, road: 5, rail: 7 }
    setEstimatedDays(dayDefaults[m] || 14)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)

    const origin = PORT_HUBS[parseInt(originIndex)]
    const destination = PORT_HUBS[parseInt(destIndex)]

    if (origin.city === destination.city) {
      toast.error('Origin and Destination cannot be the same!')
      setLoading(false); return
    }

    const payload = {
      origin_city: origin.city,
      origin_country: origin.country,
      origin_lat: origin.lat,
      origin_lng: origin.lng,
      destination_city: destination.city,
      destination_country: destination.country,
      destination_lat: destination.lat,
      destination_lng: destination.lng,
      product_name: productName || undefined,
      quantity: parseInt(quantity),
      weight_kg: parseFloat(weight),
      volume_cbm: parseFloat(volume),
      cargo_type: cargoType,
      carrier,
      transport_mode: mode,
      estimated_days: parseInt(estimatedDays),
      shipment_date: shipmentDate ? new Date(shipmentDate).toISOString() : undefined,
      expected_delivery_date: expectedDelivery ? new Date(expectedDelivery).toISOString() : undefined,
      description: description || `${cargoType} cargo from ${origin.city} to ${destination.city}`,
    }

    try {
      const response = await shipmentsAPI.create(payload)
      toast.success(`✅ Shipment ${response.data.tracking_number} placed successfully!`)
      setPlacedOrder(response.data)
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to place shipment order')
    } finally {
      setLoading(false)
    }
  }

  // ── Success Card ──────────────────────────────────────────
  if (placedOrder) {
    return (
      <AppLayout title="Order Placed">
        <div className="flex items-center justify-center min-h-[70vh]">
          <div className="card p-10 max-w-lg w-full text-center space-y-6 animate-slide-up">
            {/* Icon */}
            <div className="flex justify-center">
              <div className="w-20 h-20 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_40px_rgba(16,185,129,0.2)]">
                <CheckCircle2 className="w-10 h-10 text-emerald-400" />
              </div>
            </div>

            {/* Title */}
            <div>
              <h2 className="text-2xl font-bold text-white mb-1">Order Placed Successfully!</h2>
              <p className="text-slate-400 text-sm">Your shipment has been confirmed and is now being processed.</p>
            </div>

            {/* Tracking Number */}
            <div className="bg-surface/60 border border-surface-border rounded-xl px-6 py-4">
              <p className="text-xs text-slate-500 uppercase tracking-widest mb-1">Tracking Number</p>
              <p className="text-2xl font-mono font-bold text-brand-400">{placedOrder.tracking_number}</p>
            </div>

            {/* Route Info */}
            <div className="flex items-center justify-center gap-3 text-sm">
              <span className="text-emerald-400 font-semibold flex items-center gap-1">
                <MapPin className="w-4 h-4" />{placedOrder.origin_city}
              </span>
              <ArrowRight className="w-4 h-4 text-slate-500" />
              <span className="text-red-400 font-semibold flex items-center gap-1">
                <MapPin className="w-4 h-4" />{placedOrder.destination_city}
              </span>
            </div>

            {/* Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                onClick={() => navigate(`/customer/track?id=${placedOrder.id}`)}
                className="btn-primary flex-1 flex items-center justify-center gap-2"
              >
                <MapPin className="w-4 h-4" /> Track Shipment
              </button>
              <button
                onClick={() => setPlacedOrder(null)}
                className="btn-secondary flex-1 flex items-center justify-center gap-2"
              >
                <ClipboardList className="w-4 h-4" /> Place Another Order
              </button>
            </div>
          </div>
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout title="Place Order">
      <div className="space-y-6 animate-slide-up max-w-4xl mx-auto">
        <SectionHeader
          title="Place a New Shipment Order"
          subtitle="Fill in cargo details and confirm your shipment."
        />

        <form onSubmit={handleSubmit} className="space-y-5">

          {/* Route Section */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Navigation className="w-4 h-4 text-brand-400" /> Route Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="input-label">Origin Port / Hub</label>
                <select className="input" value={originIndex} onChange={e => setOriginIndex(e.target.value)}>
                  {PORT_HUBS.map((h, i) => (
                    <option key={i} value={i}>{h.city}, {h.country}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="input-label">Destination Port / Hub</label>
                <select className="input" value={destIndex} onChange={e => setDestIndex(e.target.value)}>
                  {PORT_HUBS.map((h, i) => (
                    <option key={i} value={i}>{h.city}, {h.country}</option>
                  ))}
                </select>
              </div>
            </div>
            {/* Route preview */}
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-400 bg-surface/40 border border-surface-border rounded-xl px-4 py-2.5">
              <span className="text-brand-400 font-semibold">{PORT_HUBS[parseInt(originIndex)]?.city}</span>
              <span className="text-slate-600">——————————→</span>
              <span className="text-emerald-400 font-semibold">{PORT_HUBS[parseInt(destIndex)]?.city}</span>
              <span className="ml-auto text-slate-500 capitalize">{MODES.find(m => m.value === mode)?.label}</span>
            </div>
          </div>

          {/* Product & Cargo Section */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Package className="w-4 h-4 text-brand-400" /> Product & Cargo Details
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="input-label">Product Name</label>
                <input
                  type="text"
                  placeholder="e.g. Electronic Components, Textiles, Auto Parts..."
                  className="input"
                  value={productName}
                  onChange={e => setProductName(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">Quantity (Units)</label>
                <input
                  type="number" required min="1" className="input"
                  value={quantity} onChange={e => setQuantity(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">Cargo Type</label>
                <select className="input" value={cargoType} onChange={e => setCargoType(e.target.value)}>
                  {CARGO_TYPES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="input-label">Weight (kg)</label>
                <input
                  type="number" required min="1" className="input"
                  value={weight} onChange={e => setWeight(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">Volume (CBM)</label>
                <input
                  type="number" required min="0.1" step="0.1" className="input"
                  value={volume} onChange={e => setVolume(e.target.value)}
                />
              </div>
            </div>
            <div className="mt-4">
              <label className="input-label">Description / Special Instructions</label>
              <textarea
                rows="2"
                placeholder="Packaging requirements, handling instructions, fragility notes..."
                className="input resize-none"
                value={description}
                onChange={e => setDescription(e.target.value)}
              />
            </div>
          </div>

          {/* Logistics Section */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Ship className="w-4 h-4 text-brand-400" /> Carrier & Transport Configuration
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div>
                <label className="input-label">Transport Mode</label>
                <select className="input" value={mode} onChange={e => handleModeChange(e.target.value)}>
                  {MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              </div>
              <div>
                <label className="input-label">Carrier</label>
                <select className="input" value={carrier} onChange={e => setCarrier(e.target.value)}>
                  {CARRIERS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="input-label">Target Transit (days)</label>
                <input
                  type="number" required min="1" className="input"
                  value={estimatedDays} onChange={e => setEstimatedDays(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Dates Section */}
          <div className="card p-6">
            <h3 className="text-sm font-semibold text-slate-200 mb-4 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-400" /> Shipment Schedule
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="input-label">Shipment Date</label>
                <input
                  type="datetime-local" className="input"
                  value={shipmentDate}
                  onChange={e => setShipmentDate(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">Expected Delivery Date</label>
                <input
                  type="datetime-local" className="input"
                  value={expectedDelivery}
                  onChange={e => setExpectedDelivery(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* AI Info Banner */}
          <div className="flex items-start gap-3 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-emerald-300">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>Upon submission, your shipment will be placed and you will be redirected to the <b>Live Tracking</b> page to monitor your shipment in real-time.</span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-4 pb-6">
            <button type="button" onClick={() => navigate('/customer/dashboard')} className="btn-secondary" disabled={loading}>
              Cancel
            </button>
            <button type="submit" className="btn-primary px-8" disabled={loading}>
              {loading ? (
                <div className="flex items-center gap-2">
                  <LoadingSpinner size="sm" /> Placing Order...
                </div>
              ) : (
                <><ClipboardList className="w-4 h-4" /> Confirm & Place Shipment</>
              )}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  )
}
