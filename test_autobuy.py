import unittest
from autobuy import replay


class AutoBuyTests(unittest.TestCase):
    def test_retry_and_rejections_do_not_spend_or_change_stock(self):
        first, duplicate, conflict, price, stock, budget = replay()
        self.assertEqual(first["after"], 6400)
        self.assertEqual(first["stock"], 2)
        self.assertEqual(duplicate["decision"], "replayed: simulated purchase")
        self.assertEqual(conflict["decision"], "id conflict")
        self.assertEqual(price["decision"], "price limit")
        self.assertEqual(stock["decision"], "insufficient stock")
        self.assertEqual(budget["decision"], "over budget")
        self.assertEqual(duplicate["stock"], first["stock"])
        self.assertTrue(
            all(
                r["before"] == r["after"]
                for r in [duplicate, conflict, price, stock, budget]
            )
        )
