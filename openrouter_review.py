"""Evidence-checked cloud design review with local fallback and opt-in free inference."""

import argparse
import json
from urllib.error import HTTPError, URLError

from free_model import ask
from inference_planner import compare


def evidence(plan):
    choice = next((c for c in plan["candidates"] if c["id"] == plan["selected"]), None)
    if choice is None:
        return {}
    return {
        "COST": f"The selected layout has an assumed hourly cost of USD {choice['normal']['hourly_usd']:.2f}.",
        "LOSS": f"During a full-trace zone loss, {100 * choice['zone_loss']['within_deadline']:.2f}% of requests meet the deadline.",
        "NORMAL": f"Normal-operation p95 latency is {choice['normal']['p95_seconds']:.3f} seconds.",
        "LIMIT": "The simulation uses synthetic arrivals, a single queue and invented worker profiles. Real deployments require load tests.",
    }


def validate(content):
    reply = json.loads(content)
    if not isinstance(reply, dict) or set(reply) != {"priority"}:
        raise ValueError("Expected only the priority field")
    order = reply["priority"]
    if (
        not isinstance(order, list)
        or len(order) != 4
        or set(order) != {"COST", "LOSS", "NORMAL", "LIMIT"}
    ):
        raise ValueError("Expected a permutation of the evidence IDs")
    return order


def complete(facts):
    return ask(
        'Order the evidence for a cloud architecture review. Return only JSON of the form {"priority":["LOSS","COST","NORMAL","LIMIT"]}. Include each ID once.',
        facts,
    )


def review(plan, live=False, transport=complete):
    facts = evidence(plan)
    if not facts:
        return {
            "source": "local",
            "selected": None,
            "review": ["No tested layout met both objectives."],
        }
    order = ["LOSS", "COST", "NORMAL", "LIMIT"]
    source = "local"
    if live:
        try:
            order = validate(transport(facts))
            source = "openrouter/free"
        except (
            ValueError,
            TypeError,
            KeyError,
            IndexError,
            HTTPError,
            URLError,
            TimeoutError,
            OSError,
        ):
            source = "local fallback"
    return {
        "source": source,
        "selected": plan["selected"],
        "review": [facts[key] for key in order],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    args = parser.parse_args()
    print(json.dumps(review(compare(), args.live), indent=2))
