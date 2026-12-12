"""Monthly multi-contract SLA and FinOps ledger using fictional USD amounts."""

import argparse
import csv
import json
from decimal import ROUND_HALF_UP, Decimal
from fractions import Fraction
from html import escape
from pathlib import Path

from uptime import instant, summarize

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
        rate = Decimal(0)
        for threshold, fraction in sorted(a["credit_bands"]):
            if not 0 <= Decimal(fraction) <= 1 or not 0 < threshold <= 100:
                raise ValueError("Invalid credit band")
            if (period - down_seconds) * 100 < period * Decimal(str(threshold)):
                rate = Decimal(fraction)
                break
        estimate = (fee * rate).quantize(CENT, rounding=ROUND_HALF_UP)
        net = fee - issued
        report.append(
            {
                "account": a["id"],
                "target_pct": a["target"],
                "availability_pct": uptime["availability_percent"],
                "downtime_min": float(down_seconds / 60),
                "fee": fee,
                "estimated_credit": estimate,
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
    return {"accounts": report, "totals": totals}


def write_view(report, path):
    columns = {
        "account": "Account",
        "target_pct": "Target %",
        "availability_pct": "Actual %",
        "downtime_min": "Downtime min",
        "fee": "Monthly fee",
        "estimated_credit": "Est. credit",
        "issued_credit": "Issued credit",
        "credit_gap": "Credit gap",
        "net_billed": "Net billed",
        "shared_cost": "Shared cost",
        "cloud_cost": "Cloud cost",
        "contribution": "Contribution",
    }

    def cell(row, key):
        v = row.get(key, "")
        if isinstance(v, Decimal):
            return "$" + format(v, ",.2f")
        return escape(str(v))

    def htmlrow(row):
        return (
            "<tr>" + "".join("<td>" + cell(row, k) + "</td>" for k in columns) + "</tr>"
        )

    head = "".join("<th scope='col'>" + v + "</th>" for v in columns.values())
    rows = "".join(htmlrow(row) for row in report["accounts"])
    total = htmlrow({"account": "Total", **report["totals"]})
    path.write_text(
        """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Commerce SLA and FinOps</title><style>body{font:16px system-ui;color:#183249;background:#f4f7fa;margin:5vw}
main{max-width:1400px;margin:auto}section{overflow:auto;background:white;border:1px solid #c9d7df;border-radius:8px}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{padding:.85rem;text-align:right;border-bottom:1px solid #dde5ea;white-space:nowrap}
th{background:#15394c;color:white}td:first-child,th:first-child{text-align:left}tfoot{font-weight:700;background:#e5f4f2}p{line-height:1.5;max-width:80ch}</style><main>
<h1>Commerce SLA and FinOps</h1><p>Fictional monthly contracts in USD. A positive credit gap is the estimate above credits already issued.</p>
<section><table><thead><tr>"""
        + head
        + "</tr></thead><tbody>"
        + rows
        + "</tbody><tfoot>"
        + total
        + """</tfoot></table></section>
<p>Net billed equals monthly fees less issued credits. Cloud cost includes direct and allocated shared cost. Contribution equals net billed less cloud cost.</p></main></html>""",
        encoding="utf-8",
    )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--contracts", type=Path, default=HERE / "contracts.json")
    p.add_argument("--incidents", type=Path, default=HERE / "incidents.csv")
    p.add_argument("--html", type=Path)
    args = p.parse_args()
    with args.incidents.open(newline="", encoding="utf-8") as handle:
        result = ledger(json.loads(args.contracts.read_text()), csv.DictReader(handle))
    if args.html:
        write_view(result, args.html)
    print(json.dumps(result, default=str, indent=2))
