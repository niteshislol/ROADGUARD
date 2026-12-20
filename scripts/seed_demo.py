"""Standalone deterministic seed/reset script for ROADGUARD AI."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.db.seed import seed_database  # noqa: E402
from app.db.session import SessionLocal, init_db  # noqa: E402


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed or reset ROADGUARD AI synthetic demo database.")
    parser.add_argument("--reset", action="store_true", help="Wipe and re-seed all synthetic demo rows.")
    args = parser.parse_args()

    init_db()
    with SessionLocal() as db:
        counts = seed_database(db, force_reset=args.reset)
    print(f"ROADGUARD AI seed complete (reset={args.reset}): {counts}")


if __name__ == "__main__":
    main()
