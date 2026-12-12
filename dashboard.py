"""Build a portable HTML dashboard from deterministic local project outputs."""

import csv
import json
import math
from contextlib import closing
from decimal import Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def ribbon():
    """Layer fine strands to create the non-data illustration in the page header."""
    paths = []
    for i in range(84):
        t = i / 83
        coords = []
        for x in range(-12, 729, 5):
            phase = x / 88 + t * 2.45
            y = (
                75
                + math.sin(phase) * 28
                + math.cos(x / 124 - t * 3.6) * 21
                + (t - 0.5) * 49
            )
            coords.append(f"{x},{y:.2f}")
        paths.append('<polyline points="' + " ".join(coords) + '"/>')
    return (
        '<svg class="ribbon" aria-hidden="true" viewBox="0 0 720 155" preserveAspectRatio="none"><defs><linearGradient id="silk"><stop stop-color="#2ccdda"/><stop offset=".28" stop-color="#74a1ff"/><stop offset=".48" stop-color="#a46cf5"/><stop offset=".7" stop-color="#ec73c6"/><stop offset=".9" stop-color="#ff9773"/><stop offset="1" stop-color="#ffda93"/></linearGradient></defs><g fill="none" stroke="url(#silk)" stroke-width=".83" opacity=".83">'
        + "".join(paths)
        + "</g></svg>"
    )


def write_dashboard(data, path):
    payload = json.dumps(
        data,
        default=lambda v: float(v) if isinstance(v, Decimal) else str(v),
        separators=(",", ":"),
        allow_nan=False,
    ).replace("<", "\\u003c")
    app = (
        (ROOT / "dashboard.js")
        .read_text(encoding="utf-8")
        .replace(
            "/* GPU WORKFLOW */",
            (ROOT / "gpu-animation.js").read_text(encoding="utf-8"),
        )
    )
    html = (ROOT / "dashboard-shell.html").read_text(encoding="utf-8")
    for token, content in (
        ("/* STYLE */", (ROOT / "dashboard.css").read_text(encoding="utf-8")),
        ("<!-- RIBBON -->", ribbon()),
        ("/* DATA */", payload),
        ("/* APP */", app),
    ):
        html = html.replace(token, content, 1)
    path.write_text(html, encoding="utf-8")


def build():
    from gpu_credit import build_demo
    import autobuy
    import checkout_stream as stream
    import forecast
    import intent_model
    from finops import enterprise_demo, ledger
    from fulfillment_agent import CASES, investigate
    from inference_planner import compare
    from search_gateway import evaluate

    config = json.loads((ROOT / "contracts.json").read_text())
    with (ROOT / "incidents.csv").open(newline="") as f:
        incidents = list(csv.DictReader(f))
    sla = ledger(config, incidents)
    messages = stream.deliveries()
    with closing(stream.database()) as db:
        stream.ingest(db, messages)
        kafka = stream.evaluate(db)
        kafka["deliveries"] = len(messages)
        kafka["rates"] = {
            region: [
                round(rate, 2)
                for (rate,) in db.execute(
                    "SELECT 100.0*SUM(failed)/COUNT(*) FROM event WHERE region=? GROUP BY second/60 ORDER BY second/60",
                    (region,),
                )
            ]
            for region in ("north", "south")
        }
    forecasts = {}
    for sku, (units, promo) in forecast.history().items():
        rows = [
            r
            for start in range(224, 336, 28)
            for r in forecast.predict_fold(units, promo, start)
        ]
        forecasts[sku] = {
            "metrics": forecast.score(rows),
            "actual": [r[0] for r in rows],
            "predicted": [round(r[1], 2) for r in rows],
        }
    return {
        "sla": sla,
        "enterprise": enterprise_demo(config, incidents),
        "gpu": build_demo(),
        "kafka": kafka,
        "forecast": forecasts,
        "inference": compare(),
        "search": evaluate(),
        "agent": [investigate(k) for k in CASES],
        "mcp": json.loads((ROOT / "mcp-replay.json").read_text()),
        "autobuy": autobuy.replay(),
        "intent": intent_model.export(),
    }


if __name__ == "__main__":
    write_dashboard(build(), ROOT / "index.html")
