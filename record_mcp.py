"""Capture a real local MCP session for the static dashboard, including validation."""

import asyncio
import json
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from pydantic import AnyUrl
from commerce_bot import QUESTIONS, answer

ROOT = Path(__file__).resolve().parent


async def record():
    params = StdioServerParameters(
        command=sys.executable, args=[str(ROOT / "mcp_server.py")]
    )
    async with (
        stdio_client(params) as (reader, writer),
        ClientSession(reader, writer) as client,
    ):
        init = await client.initialize()
        tools = (await client.list_tools()).tools
        resources = (await client.list_resources()).resources
        resource = await client.read_resource(AnyUrl("lab://catalog"))
        catalog = json.loads(resource.contents[0].text)
        samples = []
        calls = [
            ("account_credit", {"account": account}) for account in catalog["accounts"]
        ]
        calls += [("fulfillment_evidence", {"case": case}) for case in catalog["cases"]]
        calls += [("autobuy_receipt", {"scenario": i}) for i in range(6)]
        for name, args in calls:
            reply = await client.call_tool(name, args)
            if reply.isError:
                raise RuntimeError(f"Failed demo call: {name}")
            payload = reply.structuredContent or json.loads(reply.content[0].text)
            samples.append(
                {"tool": name, "arguments": args, "result": payload, "error": False}
            )
        invalid = {"account": "Z"}
        rejected = await client.call_tool("account_credit", invalid)
        if not rejected.isError:
            raise AssertionError("An out-of-scope account was accepted")
        samples.append(
            {
                "tool": "account_credit",
                "arguments": invalid,
                "result": {"isError": True, "message": rejected.content[0].text},
                "error": True,
            }
        )
        return {
            "server": init.serverInfo.name,
            "protocol": init.protocolVersion,
            "tools": [
                {"name": t.name, "description": t.description, "schema": t.inputSchema}
                for t in tools
            ],
            "resources": [str(r.uri) for r in resources],
            "catalog": catalog,
            "calls": samples,
            "bot": [await answer(client, q) for q in QUESTIONS],
        }


if __name__ == "__main__":
    result = asyncio.run(record())
    (ROOT / "mcp-replay.json").write_text(
        json.dumps(result, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Recorded {len(result['calls'])} MCP tool calls.")
