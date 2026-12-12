"""Bounded tool-use workflow for an invented fulfillment desk."""

import argparse
import hashlib
import json
import sqlite3
from pathlib import Path

from free_model import ask

# Each source has an independent event ID. None means that source is unavailable.
CASES = {
    "BOX-101": ("late", "short", "pending"),
    "BOX-102": ("late", "packed", "missed_pickup"),
    "BOX-103": ("late", None, "pending"),
    "BOX-104": ("late", "short", "delivered"),
    "BOX-105": ("complete", "packed", "delivered"),
    "BOX-106": ("late", "packed", "pending"),
}
TOOLS = ("order", "warehouse", "carrier")
ACTIONS = {
    "stock_shortage": "Request a warehouse stock check.",
    "missed_pickup": "Request a new carrier pickup.",
    "conflict": "Ask an operator to reconcile the warehouse and carrier events.",
    "unknown": "Ask an operator for more evidence.",
    "complete": "Close the investigation.",
}


def read_source(case, name):
    value = CASES[case][TOOLS.index(name)]
    return {"id": f"{case}/{name}/v1", "value": value}


def model_step(evidence, allowed):
    reply = ask(
        'Choose the next read-only tool. Return only JSON {"tool":"name"} using an allowed name.',
        {"evidence": evidence, "allowed": allowed},
    )
    step = json.loads(reply)
    if (
        not isinstance(step, dict)
        or set(step) != {"tool"}
        or step["tool"] not in allowed
    ):
        raise ValueError("Planner proposed an unavailable tool")
    return step["tool"]


def diagnose(evidence):
    values = {k: v["value"] for k, v in evidence.items()}
    if values.get("order") == "complete" and values.get("carrier") == "delivered":
        return "complete"
    if len(values) < 3:
        return None
    if values["order"] == "late" and values["carrier"] == "delivered":
        return "conflict"
    if (
        values["order"] == "late"
        and values["warehouse"] == "short"
        and values["carrier"] == "pending"
    ):
        return "stock_shortage"
    if (
        values["order"] == "late"
        and values["warehouse"] == "packed"
        and values["carrier"] == "missed_pickup"
    ):
        return "missed_pickup"
    return "unknown"


def investigate(case, planner=None):
    if case not in CASES:
        raise ValueError("Unknown synthetic case")
    evidence, trace = {}, []
    for _ in TOOLS:
        allowed = [t for t in TOOLS if t not in evidence]
        tool = (
            "carrier"
            if evidence.get("order", {}).get("value") == "complete"
            else allowed[0]
        )
        route = "local"
        if planner:
            try:
                proposed = planner(evidence, allowed)
                if proposed not in allowed:
                    raise ValueError("Invalid action")
                tool, route = proposed, "model"
            except (ValueError, TypeError, KeyError, IndexError, OSError):
                route = "local fallback"
        evidence[tool] = read_source(case, tool)
        trace.append({"tool": tool, "planner": route})
        decision = diagnose(evidence)
        if decision:
            break
    return {
        "case": case,
        "finding": decision,
        "proposal": ACTIONS[decision],
        "evidence": evidence,
        "trace": trace,
    }


def save_draft(db, report):
    # Key by reviewed evidence and proposal. Tool ordering is operational metadata.
    material = {k: v for k, v in report.items() if k != "trace"}
    key = hashlib.sha256(json.dumps(material, sort_keys=True).encode()).hexdigest()
    with db:
        db.execute(
            "CREATE TABLE IF NOT EXISTS draft "
            "(id TEXT PRIMARY KEY, report TEXT NOT NULL, state TEXT NOT NULL)"
        )
        db.execute(
            "INSERT OR IGNORE INTO draft VALUES (?,?,'pending')",
            (key, json.dumps(report)),
        )
        (state,) = db.execute("SELECT state FROM draft WHERE id=?", (key,)).fetchone()
    return key, state


def approve(db, key):
    with db:
        row = db.execute("SELECT state FROM draft WHERE id=?", (key,)).fetchone()
        if not row:
            raise ValueError("No matching draft in this local desk")
        db.execute(
            "UPDATE draft SET state='approved' WHERE id=? AND state='pending'", (key,)
        )
    return "approved"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--case", choices=CASES, default="BOX-102")
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--db", type=Path, default=Path("runs/desk.sqlite"))
    parser.add_argument("--approve", metavar="DRAFT_ID")
    args = parser.parse_args()
    args.db.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(args.db)
    if args.approve:
        print(approve(connection, args.approve))
    else:
        report = investigate(args.case, model_step if args.live else None)
        key, state = save_draft(connection, report)
        print(json.dumps({**report, "draft_id": key, "state": state}, indent=2))
    connection.close()
