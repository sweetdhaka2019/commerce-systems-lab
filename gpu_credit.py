"""Fictional GPU-capacity SLA with confirmed customer impact and a UTC monthly cutoff."""

from calendar import monthrange
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from uptime import instant

NODES = {"Node A": ["A0", "A1", "A2", "A3"], "Node B": ["B0", "B1", "B2", "B3"]}
ALL = NODES["Node A"] + NODES["Node B"]
FEE = 40000
# A threshold is breached strictly below the stated availability.
BANDS = [(Decimal("99.50"), 6), (Decimal("99.95"), 2)]
# (ID, component, event opened, recovery verified, customer-unavailable GPU IDs, evidence)
EVENTS = [
    (
        "HW-01",
        "Redundant power supply",
        "2025-04-12T08:45Z",
        "2025-04-12T08:55Z",
        [],
        "A backup supply carried the load. Workload probes stayed healthy on all eight GPUs.",
    ),
    (
        "HW-02",
        "Compute node A",
        "2025-04-12T09:00Z",
        "2025-04-12T12:00Z",
        NODES["Node A"],
        "Scheduler failures and workload probes confirmed four assigned GPUs were unavailable until recovery.",
    ),
    (
        "HW-03",
        "Rack fabric",
        "2025-04-12T10:00Z",
        "2025-04-12T11:00Z",
        ALL,
        "Failed connectivity probes confirmed workload loss on both nodes. Four GPUs already had an open outage.",
    ),
    (
        "HW-04",
        "Compute node B",
        "2025-04-30T23:30Z",
        "2025-05-01T00:30Z",
        NODES["Node B"],
        "A reset interrupted four GPUs. A successful workload probe confirmed recovery at 00:30 UTC in May.",
    ),
]


def settle(eligible, lost, issued):
    if not 0 <= lost <= eligible or eligible <= 0:
        raise ValueError("Invalid GPU-minute denominator or loss")
    rate = next(
        (r for threshold, r in BANDS if (eligible - lost) * 100 < eligible * threshold),
        0,
    )
    estimate = FEE * rate // 100
    return {
        "eligible": eligible,
        "lost": lost,
        "availability": 100 * (eligible - lost) / eligible,
        "rate": rate,
        "fee": FEE,
        "estimated": estimate,
        "issued": issued,
        "remaining": estimate - issued,
    }


def monthly(year, month, issued, events=EVENTS):
    start = datetime(year, month, 1, tzinfo=UTC)
    end = start + timedelta(days=monthrange(year, month)[1])
    clipped = []
    for key, component, s, e, gpus, note in events:
        opened, recovered = instant(s), instant(e)
        if recovered <= opened or not set(gpus) <= set(ALL):
            raise ValueError("Invalid hardware event")
        left, right = max(start, opened), min(end, recovered)
        if left < right:
            clipped.append(
                (
                    left,
                    right,
                    key,
                    component,
                    gpus,
                    note,
                    opened < start,
                    recovered > end,
                )
            )
    boundaries = sorted({t for event in clipped for t in event[:2]})
    segments = []
    lost = 0
    for left, right in zip(boundaries, boundaries[1:]):
        active = [e for e in clipped if e[0] <= left < e[1]]
        if not active:
            continue
        affected = sorted({gpu for e in active for gpu in e[4]})
        minutes = int((right - left).total_seconds() / 60)
        if (right - left).total_seconds() != minutes * 60:
            raise ValueError("Fixture timestamps must align to minutes")
        increment = minutes * len(affected)
        segments.append(
            {
                "start": left.isoformat(),
                "end": right.isoformat(),
                "minutes": minutes,
                "affected": affected,
                "events": [e[2] for e in active],
                "components": [e[3] for e in active],
                "notes": [e[5] for e in active],
                "carry_in": any(e[6] for e in active),
                "carry_out": any(e[7] for e in active),
                "before": lost,
                "added": increment,
            }
        )
        lost += increment
    eligible = (end - start).days * 24 * 60 * len(ALL)
    return {
        "month": start.strftime("%B %Y"),
        "days": (end - start).days,
        "segments": segments,
        "close": settle(eligible, lost, issued),
    }


def build_demo():
    return {
        "nodes": NODES,
        "tiers": [[float(t), r] for t, r in BANDS],
        "months": [monthly(2025, 4, 500), monthly(2025, 5, 0)],
    }
