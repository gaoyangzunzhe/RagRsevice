import json
from dataclasses import dataclass
from typing import Any, Iterator
from urllib import error, request

from fastapi import HTTPException

from ..core.config import AI_API_KEY, AI_BASE_URL, AI_MODEL


@dataclass(slots=True)
class LLMResult:
    status_code: int
    content_type: str
    body: bytes


class LLMClient:
    def chat_completion(
        self,
        messages: list[dict[str, Any]],
        model: str | None = None,
        temperature: float = 0.7,
    ) -> LLMResult:
        if not AI_API_KEY:
            raise HTTPException(status_code=500, detail="AI API key is not configured")

        payload = {
            "model": model or AI_MODEL,
            "messages": messages,
            "temperature": temperature,
        }
        outgoing_request = request.Request(
            f"{AI_BASE_URL}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
        )
        outgoing_request.add_header("Accept", "application/json")
        outgoing_request.add_header("Content-Type", "application/json")
        outgoing_request.add_header("Authorization", f"Bearer {AI_API_KEY}")

        try:
            with request.urlopen(outgoing_request, timeout=30) as response:
                return LLMResult(
                    status_code=response.status,
                    content_type=response.headers.get(
                        "Content-Type", "application/json"
                    ),
                    body=response.read(),
                )
        except error.HTTPError as exc:
            return LLMResult(
                status_code=exc.code,
                content_type=exc.headers.get("Content-Type", "application/json"),
                body=exc.read(),
            )
        except error.URLError as exc:
            raise HTTPException(
                status_code=502, detail=f"Unable to reach AI provider: {exc.reason}"
            ) from exc

    def stream_chat_completion(
        self,
        messages: list[dict[str, Any]],
        model: str | None = None,
        temperature: float = 0.7,
    ) -> Iterator[str]:
        if not AI_API_KEY:
            raise HTTPException(status_code=500, detail="AI API key is not configured")

        payload = {
            "model": model or AI_MODEL,
            "messages": messages,
            "temperature": temperature,
            "stream": True,
        }
        outgoing_request = request.Request(
            f"{AI_BASE_URL}/chat/completions",
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
        )
        outgoing_request.add_header("Accept", "text/event-stream")
        outgoing_request.add_header("Cache-Control", "no-cache")
        outgoing_request.add_header("Content-Type", "application/json")
        outgoing_request.add_header("Authorization", f"Bearer {AI_API_KEY}")

        try:
            response = request.urlopen(outgoing_request, timeout=30)
        except error.HTTPError as exc:
            raise HTTPException(
                status_code=exc.code,
                detail=(
                    exc.read().decode("utf-8", errors="ignore") or "AI request failed"
                ),
            ) from exc
        except error.URLError as exc:
            raise HTTPException(
                status_code=502, detail=f"Unable to reach AI provider: {exc.reason}"
            ) from exc

        def _stream() -> Iterator[str]:
            with response as stream_response:
                content_type = stream_response.headers.get("Content-Type", "")
                if "text/event-stream" not in content_type.lower():
                    body = stream_response.read()
                    if "application/json" in content_type.lower():
                        try:
                            payload_body = json.loads(body.decode("utf-8") or "{}")
                            choices = payload_body.get("choices") or []
                            if choices:
                                message = choices[0].get("message") or {}
                                content = message.get("content")
                                if isinstance(content, str) and content:
                                    yield content.strip()
                        except Exception:
                            text = body.decode("utf-8", errors="ignore").strip()
                            if text:
                                yield text
                    else:
                        text = body.decode("utf-8", errors="ignore").strip()
                        if text:
                            yield text
                    return

                for raw_line in stream_response:
                    line = raw_line.decode("utf-8", errors="ignore").strip()
                    if not line or not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        payload_body = json.loads(data)
                    except Exception:
                        continue

                    choices = payload_body.get("choices") or []
                    if not choices:
                        continue
                    delta = choices[0].get("delta") or {}
                    content = delta.get("content")
                    if isinstance(content, str) and content:
                        yield content

        return _stream()


DeepSeekClient = LLMClient
