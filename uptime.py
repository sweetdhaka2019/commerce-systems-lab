"""Availability of a fictional bookstore. Times are offset-aware and intervals half-open."""

import argparse
import csv
import json
from datetime import UTC, datetime
from pathlib import Path


def instant(value):
    parsed = datetime.fromisoformat(value)
    if parsed.utcoffset() is None:
        raise ValueError("Every timestamp needs a UTC offset")
    return parsed.astimezone(UTC)


def summarize(rows, start, end, target=99.9):
    if end <= start or not 0 < target <= 100:
        raise ValueError("Provide a positive window and a target in (0, 100]")
    intervals = []
    for row in rows:
        left, right = instant(row["start"]), instant(row["end"])
        if right <= left:
            raise ValueError(f"Invalid interval for {row['id']}")
        left, right = max(start, left), min(end, right)
        if left < right:
            intervals.append((left, right))
    merged = []
    for left, right in sorted(intervals):
        if merged and left <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], right))
        else:
            merged.append((left, right))
    downtime = sum((b - a).total_seconds() for a, b in merged)
    duration = (end - start).total_seconds()
    budget = duration * (100 - target) / 100
    return {
        "downtime_minutes": downtime / 60,
        "availability_percent": round(100 * (1 - downtime / duration), 6),
        "budget_remaining_minutes": round((budget - downtime) / 60, 3),
        "outage_windows": [[a.isoformat(), b.isoformat()] for a, b in merged],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", default=Path(__file__).with_name("incidents.csv"))
    parser.add_argument("--start", default="2025-04-01T00:00:00Z")
    parser.add_argument("--end", default="2025-05-01T00:00:00Z")
    parser.add_argument("--target", type=float, default=99.9)
    args = parser.parse_args()
    with open(args.csv, newline="", encoding="utf-8") as source:
        print(
            json.dumps(
                summarize(
                    csv.DictReader(source),
                    instant(args.start),
                    instant(args.end),
                    args.target,
                ),
                indent=2,
            )
        )
