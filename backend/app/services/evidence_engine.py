"""Evidence Mode statistical engine (synthetic baseline vs intervention cohorts)."""

from __future__ import annotations

import math
from statistics import mean, median
from typing import Sequence


def percentile_linear(values: Sequence[float], pct: float) -> float:
    """Compute linear-interpolated percentile (e.g. P85)."""
    if not values:
        return 0.0
    sorted_vals = sorted(float(v) for v in values)
    if len(sorted_vals) == 1:
        return round(sorted_vals[0], 2)
    rank = (pct / 100.0) * (len(sorted_vals) - 1)
    low_idx = math.floor(rank)
    high_idx = math.ceil(rank)
    weight = rank - low_idx
    result = sorted_vals[low_idx] + weight * (sorted_vals[high_idx] - sorted_vals[low_idx])
    return round(result, 2)


def summarize_samples(samples: Sequence[float]) -> dict[str, float | int]:
    if not samples:
        return {
            "sample_count": 0,
            "mean_kmh": 0.0,
            "median_kmh": 0.0,
            "p85_kmh": 0.0,
            "min_kmh": 0.0,
            "max_kmh": 0.0,
        }
    clean = [float(s) for s in samples]
    return {
        "sample_count": len(clean),
        "mean_kmh": round(float(mean(clean)), 2),
        "median_kmh": round(float(median(clean)), 2),
        "p85_kmh": percentile_linear(clean, 85.0),
        "min_kmh": round(min(clean), 2),
        "max_kmh": round(max(clean), 2),
    }


def pct_change(baseline: float, intervention: float) -> float | None:
    """Return ((intervention - baseline) / baseline) * 100 rounded to 2 decimals."""
    if baseline == 0:
        return None
    return round(((intervention - baseline) / baseline) * 100.0, 2)
