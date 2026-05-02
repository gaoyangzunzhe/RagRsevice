from __future__ import annotations

from pydantic import BaseModel, Field


class RetrievedChunk(BaseModel):
    rank: int
    id: str
    content: str
    source_file: str
    section_path: str | None = None
    chunk_index: int | None = None
    vector_distance: float | None = None
    rerank_score: float | None = None


class RetrievalResult(BaseModel):
    query: str
    candidate_count: int
    top_k: int
    answer: str = ""
    model_name: str | None = None
    chunks: list[RetrievedChunk]
    cache_hit: bool = False


class RetrievalRequest(BaseModel):
    query: str = Field(min_length=1)
    top_k: int | None = None
    candidate_k: int | None = None
