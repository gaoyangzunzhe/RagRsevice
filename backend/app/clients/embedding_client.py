from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any
from urllib import error, request

from fastapi import HTTPException

from ..core.config import EMBEDDING_API_KEY, EMBEDDING_BASE_URL, EMBEDDING_MODEL


@dataclass(slots=True)
class EmbeddingResult:
    status_code: int
    content_type: str
    body: bytes


class EmbeddingClient:
    def embed_texts(
        self,
        texts: list[str],
        model: str | None = None,
    ) -> list[list[float]]:
        if not EMBEDDING_API_KEY:
            raise HTTPException(
                status_code=500, detail="Embedding API key is not configured"
            )

        payload = {
            "model": model or EMBEDDING_MODEL,
            "input": texts,
        }
        outgoing_request = request.Request(
            f"{EMBEDDING_BASE_URL}/embeddings",
            data=json.dumps(payload).encode("utf-8"),
            method="POST",
        )
        outgoing_request.add_header("Accept", "application/json")
        outgoing_request.add_header("Content-Type", "application/json")
        outgoing_request.add_header("Authorization", f"Bearer {EMBEDDING_API_KEY}")

        try:
            with request.urlopen(outgoing_request, timeout=120) as response:
                result = EmbeddingResult(
                    status_code=response.status,
                    content_type=response.headers.get(
                        "Content-Type", "application/json"
                    ),
                    body=response.read(),
                )
        except error.HTTPError as exc:
            result = EmbeddingResult(
                status_code=exc.code,
                content_type=exc.headers.get("Content-Type", "application/json"),
                body=exc.read(),
            )
        except error.URLError as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Unable to reach embedding service: {exc.reason}",
            ) from exc

        if result.status_code >= 400:
            raise HTTPException(
                status_code=502,
                detail=self._extract_error(result.body, result.content_type),
            )

        payload_data = json.loads(result.body.decode("utf-8"))
        data = payload_data.get("data", [])
        embeddings = [
            item["embedding"]
            for item in sorted(data, key=lambda item: item.get("index", 0))
        ]
        if len(embeddings) != len(texts):
            raise HTTPException(
                status_code=502,
                detail="Embedding service returned an unexpected number of vectors",
            )
        return embeddings

    @staticmethod
    def _extract_error(body: bytes, content_type: str) -> str:
        text = body.decode("utf-8") if body else ""
        if "application/json" in content_type:
            try:
                payload = json.loads(text)
                return payload.get("error", {}).get("message") or payload.get(
                    "detail", text
                )
            except json.JSONDecodeError:
                return text or "Embedding request failed"
        return text or "Embedding request failed"
