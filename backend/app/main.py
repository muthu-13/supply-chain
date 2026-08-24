"""
FastAPI application entry point.
Sets up CORS, routes, startup events, and Swagger documentation.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.core.config import settings
from app.database import create_tables
from app.routers import auth, shipments, customers, alerts, reports, predictions
from app.routers import weather, news, routes


async def run_migrations():
    from app.database import AsyncSessionLocal
    from sqlalchemy import text
    import logging
    
    columns = [
        ('original_route', 'JSON'),
        ('selected_route', 'JSON'),
        ('alternative_routes', 'JSON'),
        ('recommended_route', 'JSON'),
        ('recommendation', 'JSON'),
        ('progress', 'INTEGER DEFAULT 0'),
        ('current_location', 'VARCHAR(255)'),
        ('remaining_eta', 'FLOAT'),
        ('current_lat', 'FLOAT'),
        ('current_lng', 'FLOAT'),
    ]
    
    for col_name, col_type in columns:
        async with AsyncSessionLocal() as db:
            try:
                await db.execute(text(f'ALTER TABLE shipments ADD COLUMN {col_name} {col_type};'))
                await db.commit()
                logging.info(f"Added column {col_name} successfully")
            except Exception as e:
                logging.error(f"Failed to add column {col_name}: {e}")
                await db.rollback()
    logging.info("Migrations completed")

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan: runs startup and shutdown logic.
    On startup: creates database tables and seeds an admin user.
    """
    await create_tables()
    await seed_admin()
    await run_migrations()
    yield


async def seed_admin():
    """Create a default admin user if none exists."""
    from app.database import AsyncSessionLocal
    from sqlalchemy import select
    from app.models.models import User, UserRole
    from app.core.security import get_password_hash

    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(User).where(User.role == UserRole.admin)
        )
        if not result.scalar_one_or_none():
            admin = User(
                email="admin@supplychainai.com",
                full_name="System Administrator",
                hashed_password=get_password_hash("admin123"),
                role=UserRole.admin,
                company="Supply Chain AI",
            )
            db.add(admin)
            await db.commit()
            print("[OK] Default admin created: admin@supplychainai.com / admin123")


# ─── App instance ─────────────────────────────────────────────────────────────

app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "AI-powered supply chain disruption management platform. "
        "Features JWT auth, Random Forest delay prediction, weather integration, "
        "OpenRouteService route optimization, NewsAPI disruption news, "
        "real-time tracking, and comprehensive analytics."
    ),
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# ─── CORS ─────────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ──────────────────────────────────────────────────────────────────

app.include_router(auth.router)
app.include_router(shipments.router)
app.include_router(customers.router)
app.include_router(alerts.router)
app.include_router(reports.router)
app.include_router(predictions.router)
app.include_router(weather.router)
app.include_router(news.router)
app.include_router(routes.router)


@app.get("/", tags=["Health"])
async def root():
    return {
        "app": settings.APP_NAME,
        "version": "2.0.0",
        "status": "running",
        "docs": "/docs",
        "features": [
            "JWT Authentication",
            "Random Forest AI Predictions",
            "OpenWeatherMap Integration",
            "OpenRouteService Route Optimization",
            "NewsAPI Disruption News",
            "PostgreSQL + SQLAlchemy Async",
        ],
    }


@app.get("/health", tags=["Health"])
async def health():
    return {"status": "healthy"}
