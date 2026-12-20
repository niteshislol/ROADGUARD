"""Vercel Serverless Function entrypoint wrapping the FastAPI backend."""

from __future__ import annotations

import os
import sys
from pathlib import Path

# Ensure serverless SQLite writes to /tmp (the only writable path on Vercel Functions)
os.environ.setdefault("DATABASE_URL", "sqlite:////tmp/roadguard_demo.db")
os.environ.setdefault("VERCEL", "1")
os.environ.setdefault("CORS_ORIGINS", "*")

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db.seed import seed_database  # noqa: E402
from app.db.session import SessionLocal, init_db  # noqa: E402
from app.main import app  # noqa: E402

# Ensure schema and deterministic synthetic seed data exist even when lifespan is skipped
init_db()
with SessionLocal() as _db:
    seed_database(_db, force_reset=False)

__all__ = ["app"]
