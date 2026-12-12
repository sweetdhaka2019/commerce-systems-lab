"""Small opt-in client for a free OpenRouter model. Callers validate the output."""

import json
import os
from urllib.request import Request, urlopen


def ask(instructions, data, max_tokens=160):
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        raise ValueError("Missing OPENROUTER_API_KEY")
    messages = [
        {"role": "system", "content": instructions},
        {"role": "user", "content": json.dumps(data)},
    ]
    body = {"model": "openrouter/free", "max_tokens": max_tokens, "messages": messages}
    request = Request(
        "https://openrouter.ai/api/v1/chat/completions",
        data=json.dumps(body).encode(),
        headers={"Authorization": "Bearer " + key, "Content-Type": "application/json"},
    )
    with urlopen(request, timeout=12) as response:
        return json.load(response)["choices"][0]["message"]["content"]
