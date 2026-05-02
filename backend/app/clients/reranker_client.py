from __future__ import annotations

from functools import lru_cache
from typing import Any

from fastapi import HTTPException
from sentence_transformers import CrossEncoder

from ..core.config import RERANKER_MODEL_PATH


class RerankerClient:
    def __init__(self, model_path: str = RERANKER_MODEL_PATH) -> None:
        self.model_path = model_path

    @lru_cache(maxsize=1)
    def _load_model(self) -> CrossEncoder:
        try:
            return CrossEncoder(
                self.model_path,
                model_kwargs={
                    "local_files_only": True,
                    "trust_remote_code": True,
                },
                processor_kwargs={"local_files_only": True},
                trust_remote_code=True,
            )
        except TypeError:
            return CrossEncoder(
                self.model_path,
                model_kwargs={
                    "local_files_only": True,
                    "trust_remote_code": True,
                },
                processor_kwargs={"local_files_only": True},
            )

    def score(self, query: str, passage: str) -> float:
        try:
            model = self._load_model()
            return float(
                model.predict(
                    [(query, passage)],
                    convert_to_tensor=False,
                    prompt_name="query",
                )[0]
            )
        except Exception as exc:  # pragma: no cover - surfaced by the test script
            raise HTTPException(
                status_code=500, detail=f"Reranker load failed: {exc}"
            ) from exc

    def rank(self, query: str, passages: list[str]) -> list[dict[str, Any]]:
        try:
            model = self._load_model()
            scores = model.predict(
                [(query, passage) for passage in passages],
                convert_to_tensor=False,
                prompt_name="query",
            )
            scored = [
                {"index": index, "passage": passage, "score": float(score)}
                for index, (passage, score) in enumerate(
                    zip(passages, scores, strict=False)
                )
            ]
        except Exception as exc:  # pragma: no cover - surfaced by the test script
            raise HTTPException(
                status_code=500, detail=f"Reranker load failed: {exc}"
            ) from exc
        return sorted(scored, key=lambda item: item["score"], reverse=True)
