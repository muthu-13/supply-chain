"""
Pydantic schemas for request/response validation.
"""
from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional, List, Any
from datetime import datetime
from uuid import UUID
from app.models.models import UserRole, ShipmentStatus, RiskLevel, AlertSeverity


# ─────────────────────────────────────────────
# Auth Schemas
# ─────────────────────────────────────────────

class UserRegister(BaseModel):
    email: EmailStr
    full_name: str
    password: str
    phone: Optional[str] = None
    company: Optional[str] = None

    @field_validator("password")
    @classmethod
    def password_min_length(cls, v):
        if len(v) < 6:
            raise ValueError("Password must be at least 6 characters")
        return v


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserUpdate(BaseModel):
    """Schema for updating the current user's profile."""
    full_name: Optional[str] = None
    phone:     Optional[str] = None
    company:   Optional[str] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserOut(BaseModel):
    id: UUID
    email: str
    full_name: str
    role: UserRole
    phone: Optional[str]
    company: Optional[str]
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────
# Shipment Schemas
# ─────────────────────────────────────────────

class ShipmentCreate(BaseModel):
    origin_city: str
    origin_country: str
    destination_city: str
    destination_country: str
    origin_lat: Optional[float] = None
    origin_lng: Optional[float] = None
    destination_lat: Optional[float] = None
    destination_lng: Optional[float] = None
    weight_kg: float
    volume_cbm: Optional[float] = None
    cargo_type: str = "General"
    description: Optional[str] = None
    carrier: Optional[str] = None
    transport_mode: str = "sea"
    estimated_days: Optional[int] = None
    # Extended fields
    product_name: Optional[str] = None
    quantity: Optional[int] = None
    shipment_date: Optional[datetime] = None
    expected_delivery_date: Optional[datetime] = None


class ShipmentUpdate(BaseModel):
    status: Optional[ShipmentStatus] = None
    carrier: Optional[str] = None
    transport_mode: Optional[str] = None
    estimated_days: Optional[int] = None
    actual_days: Optional[int] = None
    shipped_at: Optional[datetime] = None
    estimated_arrival: Optional[datetime] = None
    delivered_at: Optional[datetime] = None
    origin_lat: Optional[float] = None
    origin_lng: Optional[float] = None
    destination_lat: Optional[float] = None
    destination_lng: Optional[float] = None


class ShipmentOut(BaseModel):
    id: UUID
    tracking_number: str
    customer_id: UUID
    origin_city: str
    origin_country: str
    destination_city: str
    destination_country: str
    origin_lat: Optional[float]
    origin_lng: Optional[float]
    destination_lat: Optional[float]
    destination_lng: Optional[float]
    weight_kg: float
    volume_cbm: Optional[float]
    cargo_type: str
    description: Optional[str]
    product_name: Optional[str] = None
    quantity: Optional[int] = None
    shipment_date: Optional[datetime] = None
    expected_delivery_date: Optional[datetime] = None
    carrier: Optional[str]
    transport_mode: str
    estimated_days: Optional[int]
    actual_days: Optional[int]
    status: ShipmentStatus
    shipped_at: Optional[datetime]
    estimated_arrival: Optional[datetime]
    delivered_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime
    risk_score: float
    risk_level: RiskLevel
    delay_probability: float
    predicted_delay_days: float
    weather_risk_score: float
    # New tracking fields
    progress: Optional[int] = 0
    current_location: Optional[str] = None
    remaining_eta: Optional[float] = None
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None
    # Waypoint tracking fields
    route_waypoints: Optional[List[Any]] = None
    current_waypoint_index: Optional[int] = None
    customer: Optional[UserOut] = None
    original_route: Optional[dict] = None
    selected_route: Optional[dict] = None
    alternative_routes: Optional[List[dict]] = None
    recommended_route: Optional[dict] = None
    recommendation: Optional[dict] = None

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────
# Waypoint Schemas
# ─────────────────────────────────────────────

class WaypointItem(BaseModel):
    """A single stop in a simulated route."""
    city: str
    status: str = "upcoming"   # "completed" | "current" | "upcoming"


class SetWaypointsRequest(BaseModel):
    """Request body to set/reset the waypoint list for a shipment."""
    waypoints: List[WaypointItem]


# ─────────────────────────────────────────────
# GPS Tracker Schemas
# ─────────────────────────────────────────────

class GPSLocationUpdate(BaseModel):
    latitude: float
    longitude: float
    timestamp: Optional[datetime] = None


# ─────────────────────────────────────────────
# Shipment Event Schemas
# ─────────────────────────────────────────────

class ShipmentEventCreate(BaseModel):
    event_type: str
    location: Optional[str] = None
    description: Optional[str] = None


class ShipmentEventOut(BaseModel):
    id: UUID
    shipment_id: UUID
    event_type: str
    location: Optional[str]
    description: Optional[str]
    timestamp: datetime

    class Config:
        from_attributes = True


# ─────────────────────────────────────────────
# Alert Schemas
# ─────────────────────────────────────────────

class AlertOut(BaseModel):
    id: UUID
    user_id: Optional[UUID]
    shipment_id: Optional[UUID]
    title: str
    message: str
    severity: AlertSeverity
    is_read: bool
    alert_type: str
    created_at: datetime

    class Config:
        from_attributes = True


class AlertCreate(BaseModel):
    user_id: Optional[UUID] = None
    shipment_id: Optional[UUID] = None
    title: str
    message: str
    severity: AlertSeverity = AlertSeverity.info
    alert_type: str = "system"


# ─────────────────────────────────────────────
# Prediction Schemas
# ─────────────────────────────────────────────

class PredictionOut(BaseModel):
    id: UUID
    shipment_id: UUID
    delay_probability: float
    predicted_delay_days: float
    risk_score: float
    risk_level: str
    weather_score: Optional[float]
    feature_inputs: Optional[dict]
    model_version: str
    created_at: datetime
    # Suggestions are stored in feature_inputs JSON; surfaced here for convenience
    suggestions: Optional[List[str]] = None

    class Config:
        from_attributes = True


class PredictionRequest(BaseModel):
    shipment_id: UUID


# ─────────────────────────────────────────────
# Report / Analytics Schemas
# ─────────────────────────────────────────────

class DashboardStats(BaseModel):
    total_shipments: int
    active_shipments: int
    delayed_shipments: int
    delivered_shipments: int
    total_customers: int
    high_risk_shipments: int
    avg_delay_days: float
    on_time_rate: float


class CustomerDashboardStats(BaseModel):
    """Stats for the customer-facing dashboard."""
    my_shipments: int
    active_shipments: int
    delayed_shipments: int
    delivered_shipments: int
    avg_risk_score: float
    high_risk_count: int
    unread_alerts: int


class ChartDataPoint(BaseModel):
    label: str
    value: float


class MonthlyTrend(BaseModel):
    month: str
    shipments: int
    delayed: int
    delivered: int


# ─────────────────────────────────────────────
# Weather / Route Schemas (for documentation)
# ─────────────────────────────────────────────

class WeatherData(BaseModel):
    city: str
    country: str
    condition: str
    description: str
    icon: str
    temperature: float
    feels_like: float
    humidity: int
    pressure: int
    wind_speed: float
    cloud_coverage: int
    rain_probability: int
    risk_score: float
    is_high_risk: bool


class RouteInfo(BaseModel):
    distance_km: float
    duration_hours: float
    polyline: List[List[float]]
    bbox: List[float]


class NewsItem(BaseModel):
    title: str
    description: Optional[str]
    url: str
    source: str
    published_at: str
    image: Optional[str]
    category: str
    urgency: str


class RouteOptimizationRequest(BaseModel):
    shipment_id: Optional[UUID] = None
    origin_lat: float
    origin_lng: float
    dest_lat: float
    dest_lng: float
    origin_city: str
    origin_country: str
    dest_city: str
    dest_country: str
    carrier: Optional[str] = "Standard Carrier"


class RouteOptimizationResponse(BaseModel):
    tracking_number: Optional[str] = None
    original_route: dict
    selected_route: dict
    recommended_route: dict
    alternative_routes: List[dict]
    recommendation: dict
    risk_score: float
    reason: str


class RouteSelectRequest(BaseModel):
    route_key: str
