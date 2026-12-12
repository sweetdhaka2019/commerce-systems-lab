"""Monthly multi-contract SLA and FinOps ledger using fictional USD amounts."""

import argparse
import csv
from copy import deepcopy
import json
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction
from dashboard import write_dashboard
from pathlib import Path

from uptime import instant, summarize
from gpu_credit import build_demo

HERE = Path(__file__).parent
CENT = Decimal("0.01")


def money(value):
    n = Decimal(str(value))
    if not n.is_finite() or n < 0 or n != n.quantize(CENT):
        raise ValueError("Expected a nonnegative amount in whole cents")
    return n


def allocate(total, accounts):
    # Floor each share in cents, then distribute leftover cents by largest remainder.
    weights = [a["usage_units"] for a in accounts]
    if (
        not weights
        or any(type(w) is not int or w < 0 for w in weights)
        or not sum(weights)
    ):
        raise ValueError("Shared allocation needs positive total usage")
    cents = int(money(total) * 100)
    exact = [Fraction(cents * w, sum(weights)) for w in weights]
    base = [int(share) for share in exact]
    order = sorted(
        range(len(accounts)), key=lambda i: (-(exact[i] - base[i]), accounts[i]["id"])
    )
    for i in order[: cents - sum(base)]:
        base[i] += 1
    return [Decimal(n) * CENT for n in base]


def ledger(config, incidents):
    accounts = config["accounts"]
    if config["currency"] != "USD" or len({a["id"] for a in accounts}) != len(accounts):
        raise ValueError("Expected unique account IDs and USD")
    start, end = instant(config["start"]), instant(config["end"])
    shared = allocate(config["shared_platform_cost"], accounts)
    period = Decimal(str((end - start).total_seconds()))
    sources = list(incidents)
    report = []
    for a, platform in zip(accounts, shared):
        applicable = [r for r in sources if r["service"] in a["services"]]
        uptime = summarize(applicable, start, end, a["target"])
        # Compare unrounded time, retaining the exact boundary for credit decisions.
        down_seconds = sum(
            (
                Decimal(str((instant(b) - instant(s)).total_seconds()))
                for s, b in uptime["outage_windows"]
            ),
            Decimal(0),
        )
        fee, issued, cost = (
            money(a["monthly_fee"]),
            money(a["issued_credit"]),
            money(a["direct_cost"]) + platform,
        )
        if issued > fee:
            raise ValueError("Issued credit exceeds the monthly fee")
        tiers = []
        for threshold, fraction in sorted(a["credit_bands"]):
            fraction = Decimal(fraction)
            threshold = Decimal(str(threshold))
            if not 0 <= fraction <= 1 or not 0 < threshold <= 100:
                raise ValueError("Invalid credit band")
            tiers.append(
                {
                    "below_pct": threshold,
                    "rate_pct": fraction * 100,
                    "after_minutes": period * (100 - threshold) / 6000,
                    "credit_usd": (fee * fraction).quantize(
                        CENT, rounding=ROUND_HALF_UP
                    ),
                }
            )
        applied = next(
            (t for t in tiers if down_seconds > t["after_minutes"] * 60), None
        )
        estimate = applied["credit_usd"] if applied else Decimal("0.00")
        net = fee - issued
        report.append(
            {
                "account": a["id"],
                "target_pct": a["target"],
                "availability_pct": uptime["availability_percent"],
                "downtime_min": float(down_seconds / 60),
                "fee": fee,
                "estimated_credit": estimate,
                "applied_rate_pct": applied["rate_pct"] if applied else Decimal(0),
                "credit_tiers": tiers,
                "issued_credit": issued,
                "credit_gap": estimate - issued,
                "net_billed": net,
                "shared_cost": platform,
                "cloud_cost": cost,
                "contribution": net - cost,
            }
        )
    fields = (
        "fee",
        "estimated_credit",
        "issued_credit",
        "credit_gap",
        "net_billed",
        "shared_cost",
        "cloud_cost",
        "contribution",
    )
    totals = {field: sum(row[field] for row in report) for field in fields}
    return {
        "accounts": report,
        "totals": totals,
        "start": config["start"],
        "end": config["end"],
        "period_minutes": float(period / 60),
        "currency": config["currency"],
    }


def enterprise_demo(config, incidents):
    """Reprice the fictional contracts at 100 times the original USD amounts."""
    scenario = deepcopy(config)
    scenario["shared_platform_cost"] = money(scenario["shared_platform_cost"]) * 100
    for account in scenario["accounts"]:
        for field in ("monthly_fee", "direct_cost", "issued_credit"):
            account[field] = money(account[field]) * 100
    return ledger(scenario, incidents)


def write_view(report, path, enterprise=None):
    write_dashboard({"sla": report, "enterprise": enterprise, "gpu": build_demo()}, path)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--contracts", type=Path, default=HERE / "contracts.json")
    p.add_argument("--incidents", type=Path, default=HERE / "incidents.csv")
    p.add_argument("--html", type=Path)
    args = p.parse_args()
    with args.incidents.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))
    config = json.loads(args.contracts.read_text())
    result = ledger(config, rows)
    if args.html:
        builtin_demo = args.contracts.resolve() == (HERE / "contracts.json").resolve() and args.incidents.resolve() == (HERE / "incidents.csv").resolve()
        write_view(result, args.html, enterprise_demo(config, rows) if builtin_demo else None)
    print(json.dumps(result, default=str, indent=2))
