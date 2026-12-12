import unittest
from contextlib import closing

from checkout_stream import database, deliveries, evaluate, ingest
from forecast import benchmark, features, history, predict_fold
from inference_planner import compare, simulate
from openrouter_review import review
from uptime import instant, summarize


class AvailabilityTests(unittest.TestCase):
    start = instant("2025-01-01T00:00:00Z")
    end = instant("2025-01-01T01:00:00Z")

    def row(self, a, b):
        return {"id": "fiction", "start": a, "end": b}

    def test_clip_union_and_offset(self):
        rows = [
            self.row("2024-12-31T23:50:00Z", "2025-01-01T00:30:00Z"),
            self.row("2024-12-31T19:10:00-05:00", "2025-01-01T00:45:00Z"),
        ]
        self.assertEqual(summarize(rows, self.start, self.end)["downtime_minutes"], 45)

    def test_empty(self):
        self.assertEqual(
            summarize([], self.start, self.end)["availability_percent"], 100
        )

    def test_bad_interval(self):
        with self.assertRaises(ValueError):
            summarize(
                [self.row(self.end.isoformat(), self.start.isoformat())],
                self.start,
                self.end,
            )

    def test_ambiguous_time(self):
        with self.assertRaises(ValueError):
            instant("2025-01-01T12:00:00")


class ReplayTests(unittest.TestCase):
    def test_reverse_order_and_replay(self):
        messages = deliveries()
        with closing(database()) as db:
            ingest(db, messages)
            first = evaluate(db)
            ingest(db, reversed(messages))
            self.assertEqual(evaluate(db), first)
            self.assertEqual(first["unique_events"], len({m["id"] for m in messages}))
            self.assertEqual(first["true_positives"], 5)

    def test_collision_rolls_back_whole_batch(self):
        one = {"id": "a", "region": "north", "second": 1, "failed": 0}
        with closing(database()) as db:
            ingest(db, [one])
            with self.assertRaises(ValueError):
                ingest(db, [dict(one, id="b"), dict(one, failed=1)])
            self.assertEqual(db.execute("SELECT COUNT(*) FROM event").fetchone()[0], 1)

    def test_incomplete_history(self):
        with closing(database()) as db, self.assertRaises(ValueError):
            evaluate(db)


class ForecastTests(unittest.TestCase):
    def test_today_and_future_cannot_change_prediction(self):
        units, promo = history()["atlas"]
        altered = units.copy()
        altered[224:] += 999
        self.assertEqual(features(units, promo, 224), features(altered, promo, 224))
        a = predict_fold(units, promo, 224)[0]
        b = predict_fold(altered, promo, 224)[0]
        self.assertNotEqual(a[0], b[0])
        self.assertEqual(a[1:], b[1:])

    def test_holdout_size_and_baseline(self):
        report = benchmark()["overall"]
        self.assertEqual(report["one_day_predictions"], 336)
        self.assertLess(report["model_wape_pct"], report["weekly_baseline_wape_pct"])


class ArchitectureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.plan = compare()

    def test_cheapest_feasible_design(self):
        p = self.plan
        eligible = [
            c
            for c in p["candidates"]
            if all(
                c[k]["within_deadline"] >= p["target"] for k in ("normal", "zone_loss")
            )
        ]
        self.assertEqual(
            p["selected"], min(eligible, key=lambda c: c["normal"]["hourly_usd"])["id"]
        )

    def test_zone_loss_adds_queue_delay(self):
        trace = [(0, 100)] * 10
        self.assertGreater(
            simulate(trace, 2, "fast", True)["p95_seconds"],
            simulate(trace, 2, "fast")["p95_seconds"],
        )

    def test_provider_timeout_falls_back(self):
        def unavailable(facts):
            raise TimeoutError()

        self.assertEqual(
            review(self.plan, True, unavailable)["source"], "local fallback"
        )

    def test_unsupported_provider_claim_is_rejected(self):
        output = review(
            self.plan, True, lambda facts: '{"priority":["guaranteed uptime"]}'
        )
        self.assertEqual(output["source"], "local fallback")

    def test_valid_model_response_can_reorder_evidence(self):
        output = review(
            self.plan,
            True,
            lambda facts: '{"priority":["LIMIT","LOSS","COST","NORMAL"]}',
        )
        self.assertEqual(output["source"], "openrouter/free")
        self.assertIn("synthetic", output["review"][0])

    def test_infeasible_plan_skips_provider(self):
        self.assertIsNone(
            review(
                {"selected": None, "candidates": []},
                True,
                lambda _: self.fail("unexpected request"),
            )["selected"]
        )


if __name__ == "__main__":
    unittest.main()
