"""Replay a synthetic product-search trace against fictional inference fleets."""

import argparse
import heapq
import json
import math
import random
from statistics import mean

DEADLINE = 1.5
TARGET = 0.99
# Fictional benchmark inputs: tokens per second per worker, fixed seconds, USD/hour.
SHAPES = {"compact": (200, 0.05, 0.72), "fast": (420, 0.04, 1.55)}


def trace(seed=31, seconds=300):
    rng = random.Random(seed)
    arrivals = []
    for second in range(seconds):
        rate = 15 if seconds // 3 <= second < 2 * seconds // 3 else 5
        offset = rng.expovariate(rate)
        while offset < 1:
            arrivals.append((second + offset, rng.randint(35, 145)))
            offset += rng.expovariate(rate)
    return arrivals


def simulate(arrivals, workers, shape, lost_zone=False):
    if workers < 2 or workers % 2:
        raise ValueError("Use an even worker count for two equal zones")
    rate, fixed, price = SHAPES[shape]
    available = [0.0] * (workers // 2 if lost_zone else workers)
    latencies = []
    for arrival, tokens in arrivals:
        ready = heapq.heappop(available)
        done = max(ready, arrival) + fixed + tokens / rate
        heapq.heappush(available, done)
        latencies.append(done - arrival)
    ordered = sorted(latencies)
    return {
        "p95_seconds": round(ordered[math.ceil(0.95 * len(ordered)) - 1], 3),
        "within_deadline": mean(t <= DEADLINE for t in latencies),
        "hourly_usd": round(workers * price, 2),
    }


def compare(seed=31):
    arrivals = trace(seed)
    candidates = []
    for shape in SHAPES:
        for workers in range(2, 25, 2):
            normal = simulate(arrivals, workers, shape)
            failure = simulate(arrivals, workers, shape, lost_zone=True)
            candidates.append(
                {
                    "id": f"{shape}-{workers}",
                    "workers": workers,
                    "normal": normal,
                    "zone_loss": failure,
                }
            )
    feasible = [
        c
        for c in candidates
        if min(c["normal"]["within_deadline"], c["zone_loss"]["within_deadline"])
        >= TARGET
    ]
    choice = min(feasible, key=lambda c: c["normal"]["hourly_usd"], default=None)
    return {
        "requests": len(arrivals),
        "deadline_seconds": DEADLINE,
        "target": TARGET,
        "selected": choice["id"] if choice else None,
        "candidates": candidates,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=31)
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()
    result = compare(args.seed)
    if not args.all:
        result["candidates"] = [
            c for c in result["candidates"] if c["id"] == result["selected"]
        ]
    print(json.dumps(result, indent=2))
