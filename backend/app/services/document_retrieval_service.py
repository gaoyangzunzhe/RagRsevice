from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Iterator

from ..clients.deepseek_client import LLMClient
from ..clients.reranker_client import RerankerClient
from ..core.config import (
    AI_MODEL,
    RETRIEVAL_CACHE_TTL_SECONDS,
    RETRIEVAL_CANDIDATE_K,
    RETRIEVAL_TOP_K,
)
from ..core.redis import get_redis_client
from ..db.chroma_store import get_chroma_collection
from ..schemas.retrieval import RetrievedChunk, RetrievalResult


@dataclass(slots=True)
class RetrievalCandidate:
    id: str
    content: str
    source_file: str
    section_path: str | None
    chunk_index: int | None
    vector_distance: float | None
    rerank_score: float | None = None


@dataclass(slots=True)
class RetrievalContext:
    query: str
    candidate_count: int
    top_k: int
    cache_key: str
    top_chunks: list[RetrievedChunk]
    ranked_candidates: list[RetrievalCandidate]


llm_client = LLMClient()
RETRIEVAL_PIPELINE_VERSION = "direct_v2"


def _safe_metadata(value: object, key: str) -> str | int | None:
    if isinstance(value, dict):
        return value.get(key)
    return None


def _get_source_file(metadata: object) -> str:
    value = _safe_metadata(metadata, "source_file")
    return str(value) if value is not None else ""


def _build_cache_key(query: str, top_k: int, candidate_k: int) -> str:
    cache_payload = json.dumps(
        {
            "query": query,
            "top_k": top_k,
            "candidate_k": candidate_k,
            "pipeline": RETRIEVAL_PIPELINE_VERSION,
            "model": AI_MODEL,
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    digest = hashlib.sha256(cache_payload.encode("utf-8")).hexdigest()
    return f"retrieval_cache:{digest}"


def _build_candidates(query: str, candidate_k: int) -> list[RetrievalCandidate]:
    vectorstore = get_chroma_collection()
    response = vectorstore.similarity_search_with_score(query, k=candidate_k)

    candidates: list[RetrievalCandidate] = []
    for document, distance in response:
        metadata = document.metadata if isinstance(document.metadata, dict) else {}
        candidates.append(
            RetrievalCandidate(
                id=str(metadata.get("chunk_id") or ""),
                content=document.page_content,
                source_file=_get_source_file(metadata),
                section_path=str(_safe_metadata(metadata, "section_path") or "")
                or None,
                chunk_index=(
                    int(_safe_metadata(metadata, "chunk_index"))
                    if _safe_metadata(metadata, "chunk_index") is not None
                    else None
                ),
                vector_distance=float(distance),
            )
        )
    return candidates


def _dedupe_candidates(
    candidates: list[RetrievalCandidate],
) -> list[RetrievalCandidate]:
    candidates_by_id: dict[str, RetrievalCandidate] = {}
    for candidate in candidates:
        candidate_key = (
            candidate.id
            or f"{candidate.source_file}:{candidate.section_path}:{candidate.chunk_index}"
        )
        if candidate_key not in candidates_by_id:
            candidates_by_id[candidate_key] = candidate
    return list(candidates_by_id.values())


def _rank_candidates(
    query: str, candidates: list[RetrievalCandidate]
) -> list[RetrievalCandidate]:
    reranker = RerankerClient()
    ranked = reranker.rank(query, [candidate.content for candidate in candidates])
    rerank_scores = {item["index"]: float(item["score"]) for item in ranked}

    enriched_candidates = []
    for index, candidate in enumerate(candidates):
        candidate.rerank_score = rerank_scores.get(index)
        enriched_candidates.append(candidate)

    enriched_candidates.sort(
        key=lambda item: (
            item.rerank_score if item.rerank_score is not None else float("-inf")
        ),
        reverse=True,
    )
    return enriched_candidates


def _to_top_chunks(
    ranked_candidates: list[RetrievalCandidate], final_limit: int
) -> list[RetrievedChunk]:
    return [
        RetrievedChunk(
            rank=index + 1,
            id=candidate.id,
            content=candidate.content,
            source_file=candidate.source_file,
            section_path=candidate.section_path,
            chunk_index=candidate.chunk_index,
            vector_distance=candidate.vector_distance,
            rerank_score=candidate.rerank_score,
        )
        for index, candidate in enumerate(ranked_candidates[:final_limit])
    ]


def build_retrieval_context(
    query: str,
    top_k: int | None = None,
    candidate_k: int | None = None,
) -> RetrievalContext:
    candidate_limit = candidate_k or RETRIEVAL_CANDIDATE_K
    final_limit = top_k or RETRIEVAL_TOP_K

    candidates = _dedupe_candidates(_build_candidates(query, candidate_limit))
    ranked_candidates = _rank_candidates(query, candidates)

    return RetrievalContext(
        query=query,
        candidate_count=len(candidates),
        top_k=final_limit,
        cache_key=_build_cache_key(query, final_limit, candidate_limit),
        top_chunks=_to_top_chunks(ranked_candidates, final_limit),
        ranked_candidates=ranked_candidates,
    )


def load_cached_retrieval_result(cache_key: str) -> RetrievalResult | None:
    redis_client = get_redis_client()
    try:
        cached_result = redis_client.get(cache_key)
        if cached_result:
            return RetrievalResult.model_validate_json(cached_result).model_copy(
                update={"cache_hit": True}
            )
    except Exception:
        pass
    return None


def store_retrieval_result(result: RetrievalResult, cache_key: str) -> None:
    redis_client = get_redis_client()
    try:
        redis_client.setex(
            cache_key, RETRIEVAL_CACHE_TTL_SECONDS, result.model_dump_json()
        )
    except Exception:
        pass


def _build_context_block(chunks: list[RetrievalCandidate]) -> str:
    if not chunks:
        return "暂无可用上下文。"

    context_lines: list[str] = []
    for index, chunk in enumerate(chunks, start=1):
        source_label = chunk.source_file or "unknown source"
        section_label = f" / {chunk.section_path}" if chunk.section_path else ""
        context_lines.append(
            f"[{index}] 来源: {source_label}{section_label}\n{chunk.content.strip()}"
        )
    return "\n\n".join(context_lines)


def _build_messages(
    query: str, chunks: list[RetrievalCandidate]
) -> list[dict[str, str]]:
    return [
        {
            "role": "system",
            "content": (
                "你是一个中文知识库助手。只允许根据给定上下文回答，不要编造。"
                "如果上下文不足，就明确说明并给出你能确认的部分。"
            ),
        },
        {
            "role": "user",
            "content": (
                f"问题：{query}\n\n"
                f"上下文：\n{_build_context_block(chunks)}\n\n"
                "请给出简洁、直接的中文回答，并尽量提到对应来源文件。"
            ),
        },
    ]


def _extract_answer_text(result_body: bytes) -> str:
    payload = json.loads(result_body.decode("utf-8"))
    choices = payload.get("choices") or []
    if not choices:
        raise ValueError("AI response did not contain any choices")

    message = choices[0].get("message") or {}
    content = message.get("content")
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        text_parts = [
            str(item.get("text", ""))
            for item in content
            if isinstance(item, dict) and item.get("type") == "text"
        ]
        combined = "".join(text_parts).strip()
        if combined:
            return combined
    raise ValueError("AI response did not contain message content")


def _generate_answer(query: str, ranked_candidates: list[RetrievalCandidate]) -> str:
    if not ranked_candidates:
        return "没有检索到可用上下文，暂时无法给出可靠答案。"

    response = llm_client.chat_completion(
        _build_messages(query, ranked_candidates),
        model=AI_MODEL,
        temperature=0.2,
    )
    if response.status_code >= 400:
        error_text = (
            response.body.decode("utf-8", errors="ignore") or "AI request failed"
        )
        raise ValueError(error_text)
    return _extract_answer_text(response.body)


def retrieve_documents(
    query: str,
    top_k: int | None = None,
    candidate_k: int | None = None,
) -> RetrievalResult:
    context = build_retrieval_context(query, top_k=top_k, candidate_k=candidate_k)
    cached_result = load_cached_retrieval_result(context.cache_key)
    if cached_result:
        return cached_result

    answer = _generate_answer(query, context.ranked_candidates[: context.top_k])
    result = RetrievalResult(
        query=query,
        candidate_count=context.candidate_count,
        top_k=context.top_k,
        answer=answer,
        model_name=AI_MODEL,
        chunks=context.top_chunks,
    )
    store_retrieval_result(result, context.cache_key)
    return result


def clear_retrieval_cache() -> int:
    redis_client = get_redis_client()
    deleted_keys = 0
    try:
        for key in redis_client.scan_iter(match="retrieval_cache:*"):
            deleted_keys += int(redis_client.delete(key) or 0)
    except Exception:
        return 0
    return deleted_keys
