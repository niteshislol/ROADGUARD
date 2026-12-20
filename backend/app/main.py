"""ROADGUARD AI — FastAPI Application Entrypoint."""

from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.api import router as api_router
from app.core.config import settings
from app.core.logging import configure_logging, log_event
from app.db.seed import seed_database
from app.db.session import SessionLocal, init_db

configure_logging(settings.log_level)
logger = logging.getLogger("roadguard.app")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        counts = seed_database(db, force_reset=False)
    log_event(logger, "roadguard_backend_started", env=settings.app_env, seeded_counts=counts)
    yield
    log_event(logger, "roadguard_backend_stopping")


app = FastAPI(
    title="ROADGUARD AI API",
    version="0.1.0",
    description=(
        "Offline-capable rural-road safety proof of concept API. "
        "All telemetry, events, coordinates, alerts, and evidence cohorts are SYNTHETIC / DEMO DATA."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


if os.environ.get("VERCEL"):
    init_db()
    with SessionLocal() as _db:
        seed_database(_db, force_reset=False)


@app.get("/")
def root() -> dict[str, object]:
    return {
        "service": "ROADGUARD AI API",
        "docs": "/docs",
        "health": "/api/health",
        "synthetic_demo_only": True,
    }
