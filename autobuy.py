"""A simulated purchasing policy with atomic inventory and budget reservations."""

import json
import sqlite3
from contextlib import closing

ITEMS = {"atlas": (1800, 4), "journal": (1250, 8), "lamp": (2800, 2)}
CASES = [
    ("Purchase within limits", "demo-1", "atlas", 2, 2000),
    ("Duplicate delivery", "demo-1", "atlas", 2, 2000),
    ("Changed request ID payload", "demo-1", "atlas", 1, 2000),
    ("Price above limit", "demo-2", "lamp", 1, 2200),
    ("Insufficient stock", "demo-3", "atlas", 3, 2000),
    ("Budget exceeded", "demo-4", "journal", 6, 1500),
]


def setup(db):
    with db:
        db.executescript("""
            CREATE TABLE stock (sku TEXT PRIMARY KEY, price INTEGER, units INTEGER);
            CREATE TABLE wallet (balance INTEGER CHECK (balance >= 0));
            CREATE TABLE orders (id TEXT PRIMARY KEY, payload TEXT, decision TEXT);
            INSERT INTO wallet VALUES (10000);
        """)
        db.executemany(
            "INSERT INTO stock VALUES (?,?,?)", [(k, *v) for k, v in ITEMS.items()]
        )


def order(db, request_id, sku, quantity, limit):
    if (
        not request_id
        or type(quantity) is not int
        or quantity <= 0
        or type(limit) is not int
        or limit < 0
    ):
        raise ValueError(
            "Expected a request ID, positive quantity and nonnegative price limit"
        )
    payload = json.dumps([sku, quantity, limit])
    with db:
        db.execute("BEGIN IMMEDIATE")
        prior = db.execute(
            "SELECT payload,decision FROM orders WHERE id=?", (request_id,)
        ).fetchone()
        if prior:
            return "replayed: " + prior[1] if prior[0] == payload else "id conflict"
        item = db.execute(
            "SELECT price,units FROM stock WHERE sku=?", (sku,)
        ).fetchone()
        budget = db.execute("SELECT balance FROM wallet").fetchone()[0]
        if not item:
            decision = "unknown item"
        elif item[0] > limit:
            decision = "price limit"
        elif item[1] < quantity:
            decision = "insufficient stock"
        elif item[0] * quantity > budget:
            decision = "over budget"
        else:
            db.execute("UPDATE wallet SET balance=balance-?", (item[0] * quantity,))
            db.execute("UPDATE stock SET units=units-? WHERE sku=?", (quantity, sku))
            decision = "simulated purchase"
        db.execute("INSERT INTO orders VALUES (?,?,?)", (request_id, payload, decision))
        return decision


def replay():
    with closing(sqlite3.connect(":memory:")) as db:
        setup(db)
        runs = []
        for label, key, sku, qty, limit in CASES:
            before = db.execute("SELECT balance FROM wallet").fetchone()[0]
            result = order(db, key, sku, qty, limit)
            after = db.execute("SELECT balance FROM wallet").fetchone()[0]
            runs.append(
                dict(
                    label=label,
                    key=key,
                    sku=sku,
                    quantity=qty,
                    limit=limit,
                    price=ITEMS[sku][0],
                    decision=result,
                    before=before,
                    after=after,
                    stock=db.execute(
                        "SELECT units FROM stock WHERE sku=?", (sku,)
                    ).fetchone()[0],
                )
            )
        return runs


if __name__ == "__main__":
    print(json.dumps(replay(), indent=2))
