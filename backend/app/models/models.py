"""
SQLAlchemy ORM models for all database tables.
"""
import enum
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Column, String, Float, Integer, Boolean, DateTime,
    Enum, ForeignKey, Text, JSON
)
from sqlalchemy.orm import relationship
from sqlalchemy import Uuid

from app.database import Base


def utcnow():
    return datetime.now(timezone.utc)


# ─────────────────────────────────────────────
# Enums
# ─────────────────────────────────────────────

class UserRole(str, enum.Enum):
    admin = "admin"
    customer = "customer"


class ShipmentStatus(str, enum.Enum):
    pending = "pending"
    processing = "processing"
    in_transit = "in_transit"
    near_destination = "near_destination"
    delayed = "delayed"
    delivered = "delivered"
    cancelled = "cancelled"


class RiskLevel(str, enum.Enum):
    low = "Low"
    medium = "Medium"
    high = "High"
    critical = "Critical"


class AlertSeverity(str, enum.Enum):
    info = "info"
    warning = "warning"
    danger = "danger"
    critical = "critical"


# ─────────────────────────────────────────────
# Models
# ─────────────────────────────────────────────

class User(Base):
    """Represents both admin and customer users."""
    __tablename__ = "users"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(Enum(UserRole), default=UserRole.customer, nullable=False)
    phone = Column(String(50), nullable=True)
    company = Column(String(255), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    # Relationships
    shipments = relationship("Shipment", back_populates="customer", foreign_keys="Shipment.customer_id")
    alerts = relationship("Alert", back_populates="user")


class Shipment(Base):
    """Core shipment entity with all logistics details."""
    __tablename__ = "shipments"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    tracking_number = Column(String(50), unique=True, nullable=False, index=True)
    customer_id = Column(Uuid(as_uuid=True), ForeignKey("users.id"), nullable=False)

    # Route
    origin_city = Column(String(255), nullable=False)
    origin_country = Column(String(100), nullable=False)
    destination_city = Column(String(255), nullable=False)
    destination_country = Column(String(100), nullable=False)
    origin_lat = Column(Float, nullable=True)
    origin_lng = Column(Float, nullable=True)
    destination_lat = Column(Float, nullable=True)
    destination_lng = Column(Float, nullable=True)

    # Cargo
    product_name = Column(String(255), nullable=True)          # Product / goods name
    quantity = Column(Integer, nullable=True)                   # Quantity of items
    weight_kg = Column(Float, nullable=False)
    volume_cbm = Column(Float, nullable=True)
    cargo_type = Column(String(100), nullable=False, default="General")
    description = Column(Text, nullable=True)
    shipment_date = Column(DateTime(timezone=True), nullable=True)
    expected_delivery_date = Column(DateTime(timezone=True), nullable=True)

    # Logistics
    carrier = Column(String(255), nullable=True)
    transport_mode = Column(String(50), default="sea")  # sea, air, road, rail
    estimated_days = Column(Integer, nullable=True)
    actual_days = Column(Integer, nullable=True)

    # Status & Dates
    status = Column(Enum(ShipmentStatus), default=ShipmentStatus.pending)
    shipped_at = Column(DateTime(timezone=True), nullable=True)
    estimated_arrival = Column(DateTime(timezone=True), nullable=True)
    delivered_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    # New tracking fields
    progress = Column(Integer, default=0, nullable=False)
    current_location = Column(String(255), nullable=True)
    remaining_eta = Column(Float, nullable=True)
    current_lat = Column(Float, nullable=True)
    current_lng = Column(Float, nullable=True)

    # AI / Risk
    risk_score = Column(Float, default=0.0)           # 0–100
    risk_level = Column(Enum(RiskLevel), default=RiskLevel.low)
    delay_probability = Column(Float, default=0.0)    # 0–1
    predicted_delay_days = Column(Float, default=0.0)
    weather_risk_score = Column(Float, default=0.0)

    # Simulated waypoint tracking
    # Stores list of {"city": str, "status": "completed"|"current"|"upcoming"}
    route_waypoints = Column(JSON, nullable=True, default=None)
    current_waypoint_index = Column(Integer, nullable=True, default=None)

    original_route = Column(JSON, nullable=True, default=None)
    selected_route = Column(JSON, nullable=True, default=None)
    alternative_routes = Column(JSON, nullable=True, default=None)
    recommended_route = Column(JSON, nullable=True, default=None)
    recommendation = Column(JSON, nullable=True, default=None)

    # Relationships
    customer = relationship("User", back_populates="shipments", foreign_keys=[customer_id])
    events = relationship("ShipmentEvent", back_populates="shipment", cascade="all, delete-orphan")
    alerts = relationship("Alert", back_populates="shipment")
    predictions = relationship("Prediction", back_populates="shipment", cascade="all, delete-orphan")


class ShipmentEvent(Base):
    """Tracking event log for a shipment (history timeline)."""
    __tablename__ = "shipment_events"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    shipment_id = Column(Uuid(as_uuid=True), ForeignKey("shipments.id"), nullable=False)
    event_type = Column(String(100), nullable=False)  # e.g. "departed", "arrived", "delayed"
    location = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)
    timestamp = Column(DateTime(timezone=True), default=utcnow)

    shipment = relationship("Shipment", back_populates="events")


class Alert(Base):
    """Smart alert notifications for users and admins."""
    __tablename__ = "alerts"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(Uuid(as_uuid=True), ForeignKey("users.id"), nullable=True)
    shipment_id = Column(Uuid(as_uuid=True), ForeignKey("shipments.id"), nullable=True)
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    severity = Column(Enum(AlertSeverity), default=AlertSeverity.info)
    is_read = Column(Boolean, default=False)
    alert_type = Column(String(100), default="system")  # weather, delay, risk, system
    created_at = Column(DateTime(timezone=True), default=utcnow)

    user = relationship("User", back_populates="alerts")
    shipment = relationship("Shipment", back_populates="alerts")


class Prediction(Base):
    """Log of all AI prediction runs for a shipment."""
    __tablename__ = "predictions"

    id = Column(Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    shipment_id = Column(Uuid(as_uuid=True), ForeignKey("shipments.id"), nullable=False)
    delay_probability = Column(Float, nullable=False)
    predicted_delay_days = Column(Float, nullable=False)
    risk_score = Column(Float, nullable=False)
    risk_level = Column(String(50), nullable=False)
    weather_score = Column(Float, nullable=True)
    feature_inputs = Column(JSON, nullable=True)  # snapshot of features used
    model_version = Column(String(50), default="xgb-v1")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    shipment = relationship("Shipment", back_populates="predictions")
