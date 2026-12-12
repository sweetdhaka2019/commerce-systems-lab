import csv
import json
import unittest
from decimal import Decimal
from pathlib import Path

from finops import allocate, ledger

ROOT = Path(__file__).parent


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.config = json.loads((ROOT / "contracts.json").read_text())
        with (ROOT / "incidents.csv").open(newline="") as f:
            self.rows = list(csv.DictReader(f))

    def test_scope_overlap_and_issued_vs_estimated(self):
        r = ledger(self.config, self.rows)
        a, b, c = r["accounts"]
        self.assertEqual(
            [a["downtime_min"], b["downtime_min"], c["downtime_min"]], [30, 20, 0]
        )
        self.assertEqual(a["estimated_credit"], Decimal(240))
        self.assertEqual(a["credit_gap"], Decimal(150))
        self.assertEqual(r["totals"]["net_billed"], Decimal(22910))
        self.assertEqual(r["totals"]["contribution"], Decimal(17380))

    def test_penny_reconciliation_independent_of_order(self):
        accts = [{"id": n, "usage_units": 1} for n in "CBA"]
        self.assertEqual(
            allocate("0.02", accts), [Decimal(0), Decimal(".01"), Decimal(".01")]
        )

    def test_exact_threshold_receives_no_credit(self):
        self.config["end"] = "2025-04-01T01:40:00Z"
        self.config["accounts"][0]["credit_bands"] = [[99.0, "0.05"]]
        rows = [
            {
                "service": "checkout",
                "id": "DEMO",
                "start": "2025-04-01T00:00:00Z",
                "end": "2025-04-01T00:01:00Z",
            }
        ]
        self.assertEqual(
            ledger(self.config, rows)["accounts"][0]["estimated_credit"], 0
        )

    def test_empty_usage_is_reported(self):
        with self.assertRaises(ValueError):
            allocate("10", [{"id": "A", "usage_units": 0}])
