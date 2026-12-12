"""Walk-forward, next-day demand forecasting for three synthetic bookstore products."""

import argparse
import json
import math
from statistics import mean

import numpy as np


def history(seed=11, days=336):
    rng = np.random.default_rng(seed)
    catalog = {}
    for sku, level in (("atlas", 38), ("journal", 68), ("reader", 22)):
        promo = rng.random(days) < 0.15
        units = []
        for day in range(days):
            seasonal = 1.28 if day % 7 >= 5 else 1.0
            baseline = level * seasonal + 0.055 * day + promo[day] * level * 0.64
            units.append(int(rng.poisson(baseline)))
        catalog[sku] = (np.array(units), promo)
    return catalog


def features(units, promo, day):
    # Promotions for tomorrow are assumed to have been scheduled before prediction.
    angle = 2 * math.pi * (day % 7) / 7
    return [
        day / 365,
        math.sin(angle),
        math.cos(angle),
        float(day % 7 >= 5),
        float(promo[day]),
        units[day - 1],
        units[day - 7],
        units[day - 7 : day].mean(),
    ]


def predict_fold(units, promo, start, horizon=28, calibration=35):
    fit_end = start - calibration
    if fit_end <= 8 or start + horizon > len(units):
        raise ValueError("Insufficient observations for this fold")
    x = np.array([features(units, promo, d) for d in range(7, start + horizon)])
    train = x[: fit_end - 7]
    scale = train.std(axis=0)
    scale[scale == 0] = 1
    x = np.column_stack((np.ones(len(x)), (x - train.mean(axis=0)) / scale))
    design = x[: fit_end - 7]
    penalty = np.eye(design.shape[1])
    penalty[0, 0] = 0
    weights = np.linalg.solve(design.T @ design + penalty, design.T @ units[7:fit_end])
    points = np.maximum(0, x @ weights)
    residuals = np.sort(abs(units[fit_end:start] - points[fit_end - 7 : start - 7]))
    radius = float(residuals[math.ceil((len(residuals) + 1) * 0.90) - 1])
    output = []
    for d in range(start, start + horizon):
        p = float(points[d - 7])
        output.append(
            (int(units[d]), p, int(units[d - 7]), max(0, p - radius), p + radius)
        )
    return output


def score(rows):
    observed = sum(r[0] for r in rows)
    if not observed:
        raise ValueError(
            "Weighted absolute percentage error needs positive total demand"
        )
    return {
        "one_day_predictions": len(rows),
        "model_wape_pct": round(
            100 * sum(abs(y - p) for y, p, *_ in rows) / observed, 2
        ),
        "weekly_baseline_wape_pct": round(
            100 * sum(abs(r[0] - r[2]) for r in rows) / observed, 2
        ),
        "interval_coverage_pct": round(
            100 * mean(lo <= y <= hi for y, _, _, lo, hi in rows), 2
        ),
        "mean_interval_width_units": round(
            mean(hi - lo for _, _, _, lo, hi in rows), 2
        ),
    }


def benchmark(seed=11):
    rows = []
    products = {}
    for sku, (units, promo) in history(seed).items():
        sku_rows = []
        for start in range(224, 336, 28):
            sku_rows.extend(predict_fold(units, promo, start))
        products[sku] = score(sku_rows)
        rows.extend(sku_rows)
    return {"overall": score(rows), "products": products}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--seed", type=int, default=11)
    print(json.dumps(benchmark(parser.parse_args().seed), indent=2))
