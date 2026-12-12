import unittest
from gpu_credit import monthly, settle


class GPUCreditTests(unittest.TestCase):
    def test_affected_identity_union_and_nonimpact(self):
        april = monthly(2025, 4, 500)
        self.assertEqual(
            [s["added"] for s in april["segments"]], [0, 240, 480, 240, 120]
        )
        self.assertEqual(april["close"]["eligible"], 345600)
        self.assertEqual(april["close"]["remaining"], 300)

    def test_month_boundary_is_conserved(self):
        april, may = monthly(2025, 4, 500), monthly(2025, 5, 0)
        self.assertTrue(april["segments"][-1]["carry_out"])
        self.assertTrue(may["segments"][0]["carry_in"])
        self.assertEqual(
            april["segments"][-1]["added"] + may["segments"][0]["added"], 240
        )
        self.assertEqual(may["close"]["rate"], 0)

    def test_exact_thresholds(self):
        self.assertEqual(settle(10000, 5, 0)["rate"], 0)
        self.assertEqual(settle(10000, 6, 0)["rate"], 2)
        self.assertEqual(settle(10000, 50, 0)["rate"], 2)
        self.assertEqual(settle(10000, 51, 0)["rate"], 6)

    def test_repeat_incident_counts_once(self):
        from gpu_credit import EVENTS

        self.assertEqual(
            monthly(2025, 4, 0, EVENTS + [EVENTS[1]])["close"]["lost"], 1080
        )
