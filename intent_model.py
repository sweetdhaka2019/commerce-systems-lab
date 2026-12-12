"""Train a tiny synthetic intent classifier for browser-local inference."""

import math
import re
from collections import Counter

TRAIN = {
    "account_credit": [
        "estimate availability credit for account",
        "monthly invoiced revenue and issued credit",
        "what is the net billed amount",
        "customer outage credit difference",
        "service level contract downtime calculation",
        "financial exposure for customer SLA",
        "reconcile estimated and issued credits",
        "report account billing gap",
    ],
    "fulfillment_evidence": [
        "why is my order late",
        "investigate warehouse shortage",
        "missed carrier pickup delay",
        "look up delivery tracking evidence",
        "where is my package",
        "stock missing from shipment",
        "order status and delivery date",
        "verify warehouse and carrier records",
    ],
    "autobuy_receipt": [
        "did auto buy spend twice",
        "duplicate purchase charged wallet",
        "check purchase price limit",
        "budget prevented automated checkout",
        "replayed purchase request id",
        "simulated wallet balance",
        "why was my payment rejected",
        "maximum shopping price allowed",
    ],
}
HOLDOUT = [
    ("account billing credit", "account_credit"),
    ("net invoice exposure", "account_credit"),
    ("carrier delay at pickup", "fulfillment_evidence"),
    ("package tracking", "fulfillment_evidence"),
    ("duplicate wallet charge", "autobuy_receipt"),
    ("purchase exceeded budget", "autobuy_receipt"),
]


def tokens(text):
    return re.findall(r"[a-z]+", text.lower())


def train():
    counts = {
        label: Counter(t for sample in samples for t in tokens(sample))
        for label, samples in TRAIN.items()
    }
    vocab = sorted(set().union(*counts.values()))
    weights = {
        label: {t: math.log((c[t] + 1) / (c.total() + len(vocab))) for t in vocab}
        for label, c in counts.items()
    }
    return {
        "weights": weights,
        "prior": {
            k: math.log(len(v) / sum(map(len, TRAIN.values())))
            for k, v in TRAIN.items()
        },
        "training_examples": sum(map(len, TRAIN.values())),
    }


def predict(model, text):
    known = [t for t in tokens(text) if t in next(iter(model["weights"].values()))]
    if not known:
        return None
    return max(
        model["prior"],
        key=lambda k: model["prior"][k] + sum(model["weights"][k][t] for t in known),
    )


def export():
    model = train()
    model["holdout_correct"] = sum(predict(model, q) == label for q, label in HOLDOUT)
    model["holdout_total"] = len(HOLDOUT)
    return model
