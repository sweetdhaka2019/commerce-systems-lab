"""Read-only, local stdio MCP server for the portfolio's fictional fixtures."""

import csv
import json
from pathlib import Path
from typing import Literal

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

from autobuy import replay
from finops import ledger
from fulfillment_agent import CASES, investigate

ROOT = Path(__file__).resolve().parent
server = FastMCP("Commerce Systems Lab")
READ_ONLY = ToolAnnotations(
    readOnlyHint=True, destructiveHint=False, openWorldHint=False
)


@server.tool(annotations=READ_ONLY)
def account_credit(account: Literal["A", "B", "C"]) -> dict:
    """Reconcile estimated and issued credits for one fictional account in USD."""
    config = json.loads((ROOT / "contracts.json").read_text())
    with (ROOT / "incidents.csv").open(newline="") as source:
        rows = ledger(config, csv.DictReader(source))["accounts"]
    row = next(item for item in rows if item["account"] == account)
    return {
        k: str(row[k])
        for k in (
            "account",
            "downtime_min",
            "applied_rate_pct",
            "estimated_credit",
            "issued_credit",
            "credit_gap",
            "net_billed",
        )
    }


@server.tool(annotations=READ_ONLY)
def fulfillment_evidence(case: str) -> dict:
    """Read evidence for a synthetic order and return a proposed action."""
    if case not in CASES:
        raise ValueError("Unknown synthetic case")
    return investigate(case)


@server.tool(annotations=READ_ONLY)
def autobuy_receipt(scenario: Literal[0, 1, 2, 3, 4, 5]) -> dict:
    """Inspect one simulated purchase decision. The catalog and wallet are fictional."""
    return replay()[scenario]


@server.resource("lab://catalog")
def catalog() -> str:
    """List the synthetic account and case identifiers accepted by the tools."""
    return json.dumps(
        {"accounts": ["A", "B", "C"], "cases": list(CASES), "dataset": "fictional"}
    )


if __name__ == "__main__":
    server.run(transport="stdio")
