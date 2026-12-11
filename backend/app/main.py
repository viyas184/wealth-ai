"""FastAPI application entry point for Wealth AI (India)."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database import init_db
from app.routers import advisor, budget, market, news, youtube

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db(seed=True)
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Personal Wealth Management, NSE/BSE Market Intelligence, and Finfluencer Reality Check API for India (INR ₹).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_PREFIX = "/api/v1"
app.include_router(budget.router, prefix=API_PREFIX)
app.include_router(youtube.router, prefix=API_PREFIX)
app.include_router(market.router, prefix=API_PREFIX)
app.include_router(news.router, prefix=API_PREFIX)
app.include_router(advisor.router, prefix=API_PREFIX)


@app.get("/api/health", tags=["System"])
def health_check():
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "gemini_configured": settings.has_gemini_key,
        "gemini_model": settings.gemini_model,
        "database_backend": "postgresql" if "postgres" in settings.database_url else "sqlite",
    }
