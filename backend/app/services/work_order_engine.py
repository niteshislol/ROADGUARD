"""Rule-based Intervention Work Order recommendation engine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Sequence

from app.services.evidence_engine import percentile_linear

ALLOWED_WORK_ORDER_STATUSES = [
    "Draft",
    "Awaiting Authority Review",
    "Approved for Planning",
    "Completed",
    "Rejected",
]


@dataclass(frozen=True)
class TreatmentRecommendation:
    title: str
    proposed_treatment: str
    rationale: str
    review_notes: str
    peak_period: str
    trigger_summary: str


def recommend_treatment(
    *,
    segment_name: str,
    geometry_type: str,
    speed_limit_kmh: float,
    l2_l3_count: int,
    night_violation_ratio: float,
    ignored_warning_count: int,
    speeds_kmh: Sequence[float],
) -> TreatmentRecommendation:
    """Generate a planning-only engineering review recommendation from synthetic triggers."""
    p85 = percentile_linear(speeds_kmh, 85.0) if len(speeds_kmh) >= 5 else None
    peak_period = "Night / low visibility (19:00–05:00)" if night_violation_ratio >= 0.4 else "Daytime peak / mixed hours"

    if geometry_type == "blind_curve":
        treatment = "Reflective chevron markings & vegetation/visibility clearance"
        rationale = (
            f"Blind curve segment shows {l2_l3_count} high-severity demo alerts"
            + (f" and P85 speed {p85:.1f} km/h vs {speed_limit_kmh:.0f} km/h limit." if p85 is not None else ".")
            + " Improve sightlines and curve delineation prior to considering physical calming."
        )
        notes = (
            "Advisory only: requires road-authority sight-distance survey, curve-radius check, "
            "and statutory sign placement approval before any field work."
        )
    elif geometry_type == "village_crossing" and (l2_l3_count >= 2 or ignored_warning_count >= 1):
        treatment = "Rumble strips + speed breaker (subject to engineering approval)"
        rationale = (
            f"Village crossing recorded {l2_l3_count} Level 2/3 alerts and {ignored_warning_count} ignored advisories"
            + (f" (P85 {p85:.1f} km/h against {speed_limit_kmh:.0f} km/h limit)." if p85 is not None else ".")
            + " Passive visual warnings alone may be insufficient; tactile calming is proposed for review."
        )
        notes = (
            "Advisory only: this app does NOT authorise construction. Speed breaker profile, "
            "drainage, ambulance access, and advance signage require PWD/panchayat engineering sign-off."
        )
    elif night_violation_ratio >= 0.45:
        treatment = "Improved solar street lighting & retro-reflective signage"
        rationale = (
            f"{round(night_violation_ratio * 100)}% of synthetic violations occurred during low-visibility/night hours. "
            "Enhanced illumination and reflective delineation directly target the visibility risk factor."
        )
        notes = "Advisory only: verify glare limits, pole setback, and local maintenance ownership before procurement."
    elif geometry_type == "steep_descent":
        treatment = "Advance warning sign relocation & transverse rumble strips"
        rationale = (
            f"Steep-descent segment logged {l2_l3_count} high-severity synthetic events. "
            "Earlier upstream warning gives heavy and loaded vehicles additional braking distance."
        )
        notes = "Advisory only: confirm grade percentage and stopping sight distance with highway engineer."
    else:
        treatment = "Warning sign relocation & reflective road markings"
        rationale = (
            f"Corridor segment logged {l2_l3_count} Level 2/3 demo alerts"
            + (f" with P85 approach speed {p85:.1f} km/h." if p85 is not None else ".")
            + " Low-cost conspicuity improvements recommended as first-stage review."
        )
        notes = "Advisory only: subject to local road-authority inspection and traffic survey."

    return TreatmentRecommendation(
        title=f"{segment_name}: {treatment.split('+')[0].strip()}",
        proposed_treatment=treatment,
        rationale=rationale,
        review_notes=notes,
        peak_period=peak_period,
        trigger_summary=(
            f"{l2_l3_count} L2/L3 alerts, {ignored_warning_count} ignored advisories, "
            f"{round(night_violation_ratio * 100)}% night/low-vis"
        ),
    )
