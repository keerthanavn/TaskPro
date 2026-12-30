"""One place to call a language model for Ask TaskPro and Productivity Reports.

ASSISTANT_PROVIDER = anthropic | gemini | ollama. When it is not set, the first
API key found in the environment decides: Claude, then Gemini, else Ollama.
Smart Capture has its own AI_PROVIDER setting; it uses this file only for Gemini.
"""

import json
import logging
import os
import urllib.error
import urllib.request

import anthropic
from dotenv import load_dotenv
from fastapi import HTTPException
from pydantic import BaseModel, ValidationError

load_dotenv()

logger = logging.getLogger(__name__)

TIMEOUT = 60
OLLAMA_TIMEOUT = 300


def provider() -> str:
    chosen = os.getenv("ASSISTANT_PROVIDER", "").strip().lower()

    if chosen:
        return chosen

    if os.getenv("ANTHROPIC_API_KEY"):
        return "anthropic"

    if os.getenv("GEMINI_API_KEY"):
        return "gemini"

    return "ollama"


def generate(
    system: str,
    prompt: str,
    schema: type[BaseModel],
    using: str | None = None,
) -> BaseModel:
    """Return the model's reply, checked against the given Pydantic schema."""

    calls = {"anthropic": _claude, "gemini": _gemini, "ollama": _ollama}
    call = calls.get(using or provider())

    if call is None:
        raise HTTPException(
            503, "ASSISTANT_PROVIDER must be anthropic, gemini or ollama"
        )

    return call(system, prompt, schema)


def _unreadable() -> HTTPException:
    return HTTPException(502, "AI returned an unreadable answer. Please try again")


def _claude(system, prompt, schema):
    try:
        client = anthropic.Anthropic(timeout=TIMEOUT, max_retries=1)

        response = client.beta.messages.parse(
            model=os.getenv("ANTHROPIC_MODEL", "claude-opus-5-6"),
            max_tokens=8000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low"},
            output_format=schema,
            system=system,
            messages=[{"role": "user", "content": prompt}],
        )

    except (anthropic.AuthenticationError, anthropic.PermissionDeniedError):
        logger.error("Claude API rejected the credentials")
        raise HTTPException(503, "AI service is not configured correctly")

    except anthropic.RateLimitError:
        raise HTTPException(429, "AI service is busy. Please try again shortly")

    except anthropic.APITimeoutError:
        raise HTTPException(504, "The AI took too long. Please try again")

    except anthropic.APIStatusError as error:
        logger.error("Claude API returned status %s", error.status_code)
        raise HTTPException(502, "AI service failed. Please try again")

    except anthropic.APIConnectionError:
        logger.error("Could not reach the Claude API")
        raise HTTPException(502, "Could not reach the AI service")

    except ValidationError:
        logger.error("Claude output did not match the schema")
        raise _unreadable()

    # The SDK raises TypeError when it finds no API key at all
    except (anthropic.AnthropicError, TypeError):
        logger.error("Claude client is not configured")
        raise HTTPException(
            503, "AI service is not configured. Set ANTHROPIC_API_KEY on the server"
        )

    if response.stop_reason == "refusal":
        raise HTTPException(422, "The AI declined to answer this")

    if response.stop_reason != "end_turn" or response.parsed_output is None:
        raise HTTPException(502, "AI returned an incomplete answer. Please try again")

    return response.parsed_output


def _post_json(url, body, headers, timeout, service):
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", **headers},
    )

    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return json.load(response)

    except urllib.error.HTTPError as error:
        logger.error("%s returned status %s", service, error.code)

        if error.code == 429:
            raise HTTPException(429, "AI service is busy. Please try again shortly")

        if error.code in (401, 403, 404):
            raise HTTPException(
                503, f"{service} is not configured correctly (key or model name)"
            )

        raise HTTPException(502, "AI service failed. Please try again")

    except TimeoutError:
        raise HTTPException(504, "The AI took too long. Please try again")

    except json.JSONDecodeError:
        raise _unreadable()

    except (urllib.error.URLError, OSError):
        logger.error("Could not reach %s", service)
        raise HTTPException(503, f"Could not reach {service}")


def _validated(text, schema):
    try:
        return schema.model_validate_json(text)
    except ValidationError:
        logger.error("AI output did not match the schema")
        raise _unreadable()


def _gemini(system, prompt, schema):
    key = os.getenv("GEMINI_API_KEY")

    if not key:
        raise HTTPException(
            503, "AI service is not configured. Set GEMINI_API_KEY on the server"
        )

    model = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    instructions = (
        f"{system}\n\nReply with one JSON object matching this JSON Schema:\n"
        f"{json.dumps(schema.model_json_schema())}"
    )
    reply = _post_json(
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"{model}:generateContent",
        {
            "systemInstruction": {"parts": [{"text": instructions}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json"},
        },
        {"x-goog-api-key": key},
        TIMEOUT,
        "Gemini",
    )

    try:
        parts = reply["candidates"][0]["content"]["parts"]
        text = "".join(
            part.get("text", "") for part in parts if not part.get("thought")
        )
    except (KeyError, IndexError, TypeError):
        raise _unreadable()

    return _validated(text, schema)


def _ollama(system, prompt, schema):
    reply = _post_json(
        f"{os.getenv('OLLAMA_URL', 'http://127.0.0.1:11434')}/api/chat",
        {
            "model": os.getenv("OLLAMA_MODEL", "qwen2.5:7b"),
            "stream": False,
            "format": schema.model_json_schema(),
            "options": {"temperature": 0, "num_ctx": 8192, "num_predict": 1500},
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": prompt},
            ],
        },
        {},
        OLLAMA_TIMEOUT,
        "Ollama",
    )

    try:
        text = reply["message"]["content"]
    except (KeyError, TypeError):
        raise _unreadable()

    return _validated(text, schema)
