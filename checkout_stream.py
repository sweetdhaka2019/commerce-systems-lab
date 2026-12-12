"""Event-time aggregation and anomaly detection for fictional checkout events."""

import argparse
import json
import math
import random
import sqlite3
from statistics import median

TRAIN_MINUTES = 60
INCIDENTS = {78, 79, 80, 102, 103}


def deliveries(seed=19):
    rng = random.Random(seed)
    events = []
    for minute in range(120):
        for region in ("north", "south"):
            n = rng.randint(30, 50)
            rate = 0.56 if region == "south" and minute in INCIDENTS else 0.045
            for i in range(n):
                events.append(
                    {
                        "id": f"{region}-{minute}-{i}",
                        "region": region,
                        "second": 60 * minute + rng.randrange(60),
                        "failed": int(rng.random() < rate),
                    }
                )
    events.extend(events[::23])
    rng.shuffle(events)
    return events


def database(path=":memory:"):
    db = sqlite3.connect(path)
    db.execute(
        "CREATE TABLE IF NOT EXISTS event "
        "(id TEXT PRIMARY KEY, region TEXT, second INTEGER, failed INTEGER)"
    )
    return db


def ingest(db, events):
    # One transaction per batch. A collision with a different payload aborts the batch.
    with db:
        for e in events:
            row = (e["id"], e["region"], e["second"], e["failed"])
            if (
                not isinstance(row[0], str)
                or not row[0]
                or row[1] not in ("north", "south")
            ):
                raise ValueError("Invalid identity or region")
            if type(row[2]) is not int or row[2] < 0 or row[3] not in (0, 1):
                raise ValueError("Invalid event time or checkout status")
            inserted = db.execute(
                "INSERT INTO event VALUES (?,?,?,?) ON CONFLICT(id) DO NOTHING", row
            )
            if not inserted.rowcount:
                original = db.execute(
                    "SELECT * FROM event WHERE id=?", (row[0],)
                ).fetchone()
                if original != row:
                    raise ValueError(f"Conflicting replay for {row[0]}")


def evaluate(db):
    windows = db.execute(
        "SELECT region, second/60, SUM(failed), COUNT(*) FROM event "
        "GROUP BY region, second/60 ORDER BY region, second/60"
    ).fetchall()
    alerts = set()
    tested = 0
    for region in ("north", "south"):
        history = [k / n for r, t, k, n in windows if r == region and t < TRAIN_MINUTES]
        if len(history) < TRAIN_MINUTES:
            raise ValueError("Historical baseline is incomplete")
        center = median(history)
        robust_sigma = 1.4826 * median(abs(x - center) for x in history)
        for r, minute, failures, n in windows:
            if r != region or minute < TRAIN_MINUTES:
                continue
            tested += 1
            sampling_sigma = math.sqrt(max(center * (1 - center), 0.001) / n)
            if failures / n > center + 4 * max(robust_sigma, sampling_sigma):
                alerts.add((r, minute))
    truth = {("south", minute) for minute in INCIDENTS}
    return {
        "unique_events": db.execute("SELECT COUNT(*) FROM event").fetchone()[0],
        "evaluation_windows": tested,
        "alerts": sorted(alerts),
        "true_positives": len(alerts & truth),
        "false_positives": len(alerts - truth),
        "missed": len(truth - alerts),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=19)
    args = parser.parse_args()
    db = database()
    messages = deliveries(args.seed)
    ingest(db, messages)
    print(json.dumps({"deliveries": len(messages), **evaluate(db)}, indent=2))
