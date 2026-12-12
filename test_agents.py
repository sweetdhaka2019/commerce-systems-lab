import sqlite3
import unittest
from contextlib import closing

from fulfillment_agent import approve, investigate, save_draft
from search_gateway import evaluate, search


class FulfillmentTests(unittest.TestCase):
    def test_six_outcomes_and_tool_budget(self):
        expected = [
            "stock_shortage",
            "missed_pickup",
            "unknown",
            "conflict",
            "complete",
            "unknown",
        ]
        for number, finding in enumerate(expected, 101):
            r = investigate(f"BOX-{number}")
            self.assertEqual(r["finding"], finding)
            self.assertLessEqual(len(r["trace"]), 3)
            self.assertEqual(len(r["evidence"]), len(r["trace"]))
            self.assertTrue(
                all(v["id"].startswith(r["case"]) for v in r["evidence"].values())
            )

    def test_disallowed_tool_falls_back(self):
        r = investigate("BOX-102", lambda *_: "issue_refund")
        self.assertEqual(r["finding"], "missed_pickup")
        self.assertEqual(r["trace"][0]["planner"], "local fallback")

    def test_valid_alternative_plan_and_stable_approval(self):
        with closing(sqlite3.connect(":memory:")) as db:
            a, status = save_draft(db, investigate("BOX-102"))
            b, _ = save_draft(
                db, investigate("BOX-102", lambda evidence, allowed: allowed[-1])
            )
            self.assertEqual(a, b)
            self.assertEqual(status, "pending")
            self.assertEqual(approve(db, a), "approved")
            self.assertEqual(approve(db, a), "approved")
            self.assertEqual(save_draft(db, investigate("BOX-102"))[1], "approved")

    def test_unknown_draft(self):
        with closing(sqlite3.connect(":memory:")) as db:
            save_draft(db, investigate("BOX-101"))
            with self.assertRaises(ValueError):
                approve(db, "unknown")


class GatewayTests(unittest.TestCase):
    def test_local_evaluation(self):
        result = evaluate()
        self.assertEqual(result["in_catalog_cases"], result["local_top1_correct"])
        self.assertEqual(result["out_of_catalog_cases"], result["correct_abstentions"])

    def test_ambiguous_query_can_use_reranker(self):
        r = search("travel hiking notebook", True, lambda *_: '{"sku":"B2"}')
        self.assertEqual(r, {"sku": "B2", "route": "openrouter/free"})

    def test_out_of_catalog_selection_rejected(self):
        q = "travel hiking notebook"
        r = search(q, True, lambda *_: '{"sku":"invented"}')
        self.assertEqual(r["sku"], search(q)["sku"])
        self.assertEqual(r["route"], "local fallback")

    def test_empty_retrieval_uses_no_provider(self):
        r = search(
            "telescope lens", True, lambda *_: self.fail("unexpected model call")
        )
        self.assertIsNone(r["sku"])
