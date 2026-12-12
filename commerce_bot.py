"""Local demo bot. A bounded rules-based planner calls discovered MCP tools."""

import argparse
import asyncio
import json
import re
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parent
QUESTIONS = [
    "What is the credit gap for account A?",
    "Why is BOX-102 delayed?",
    "Review account A and BOX-104 together.",
    "Did the duplicate auto-buy request spend twice?",
    "Review account Z.",
]


def plan(question):
    calls = []
    for account in dict.fromkeys(re.findall(r"\baccount\s+([a-z])\b", question, re.I)):
        calls.append(("account_credit", {"account": account.upper()}))
    for case in dict.fromkeys(re.findall(r"\bBOX-\d+\b", question, re.I)):
        calls.append(("fulfillment_evidence", {"case": case.upper()}))
    if re.search(r"auto[- ]?buy|duplicate.*(spend|purchase)", question, re.I):
        calls.append(("autobuy_receipt", {"scenario": 1}))
    if len(calls) > 3:
        return []
    return calls


async def answer(client, question):
    tools = {t.name for t in (await client.list_tools()).tools}
    trace = []
    for name, args in plan(question):
        if name not in tools:
            trace.append(
                {
                    "tool": name,
                    "arguments": args,
                    "error": True,
                    "summary": "Tool unavailable.",
                }
            )
            continue
        reply = await client.call_tool(name, args)
        if reply.isError:
            trace.append(
                {
                    "tool": name,
                    "arguments": args,
                    "error": True,
                    "summary": "The requested identifier could not be verified.",
                }
            )
            continue
        data = reply.structuredContent or json.loads(reply.content[0].text)
        if name == "account_credit":
            summary = f"Account {data['account']} has USD {data['estimated_credit']} in estimated credits and USD {data['issued_credit']} issued. The difference is USD {data['credit_gap']}."
            evidence = ["contracts.json", "incidents.csv"]
        elif name == "fulfillment_evidence":
            summary = f"{data['case']}: {data['finding'].replace('_', ' ')}. {data['proposal']}"
            evidence = [v["id"] for v in data["evidence"].values()]
        else:
            summary = f"The duplicate returned '{data['decision']}'. The simulated wallet stayed at USD {data['after'] / 100:.2f}."
            evidence = [data["key"], data["label"]]
        trace.append(
            {
                "tool": name,
                "arguments": args,
                "error": False,
                "summary": summary,
                "sources": evidence,
            }
        )
    return {
        "question": question,
        "steps": trace,
        "answer": " ".join(s["summary"] for s in trace)
        or "Please specify an account, a BOX order, or the duplicate auto-buy scenario.",
    }


async def run(questions):
    params = StdioServerParameters(
        command=sys.executable, args=[str(ROOT / "mcp_server.py")]
    )
    async with (
        stdio_client(params) as (reader, writer),
        ClientSession(reader, writer) as client,
    ):
        await client.initialize()
        return [await answer(client, q) for q in questions]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("question", nargs="?", default=QUESTIONS[2])
    args = parser.parse_args()
    print(json.dumps(asyncio.run(run([args.question]))[0], indent=2))
