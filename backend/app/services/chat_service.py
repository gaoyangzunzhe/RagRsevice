from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Iterator

from fastapi import HTTPException

from ..clients.django_user_service import DjangoUserServiceClient
from ..schemas.chat import (
    ChatMessageItem,
    ChatSessionDetail,
    ChatSessionSummary,
    ChatTurnResponse,
)
from ..schemas.retrieval import RetrievalResult
from .document_retrieval_service import (
    AI_MODEL,
    build_retrieval_context,
    load_cached_retrieval_result,
    llm_client,
    retrieve_documents,
    store_retrieval_result,
    _build_messages,
    _generate_answer,
)
from .session_service import (
    add_chat_message,
    create_chat_session,
    delete_chat_session,
    get_chat_session,
    list_chat_messages,
    list_chat_sessions,
    rename_chat_session,
    update_chat_session_model_name,
)

client = DjangoUserServiceClient()


def _ndjson_line(payload: dict[str, Any]) -> bytes:
    return (json.dumps(payload, ensure_ascii=False, default=str) + "\n").encode("utf-8")


def _chunk_text(text: str, chunk_size: int = 24) -> Iterator[str]:
    if not text:
        return
    for index in range(0, len(text), chunk_size):
        yield text[index : index + chunk_size]


def _parse_profile(authorization: str | None) -> dict[str, Any]:
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header is required")

    response = client.get_profile(authorization)
    if response.status_code >= 400:
        try:
            payload = json.loads(response.body.decode("utf-8") or "{}")
            detail = payload.get("detail") if isinstance(payload, dict) else None
        except Exception:
            detail = None
        raise HTTPException(
            status_code=response.status_code,
            detail=str(detail or "Unable to resolve current user"),
        )

    payload = json.loads(response.body.decode("utf-8") or "{}")
    if not isinstance(payload, dict) or payload.get("id") is None:
        raise HTTPException(
            status_code=502, detail="Unable to resolve current user profile"
        )
    return payload


def _current_user_id(authorization: str | None) -> str:
    profile = _parse_profile(authorization)
    return str(profile["id"])


def _ensure_session_owner(session: Any, user_id: str) -> None:
    session_owner_id = str(session.user_id) if session.user_id is not None else None
    if session_owner_id != user_id:
        raise HTTPException(
            status_code=403, detail="Chat session does not belong to current user"
        )


def _message_item(message: Any) -> ChatMessageItem:
    return ChatMessageItem(
        id=str(message.id),
        role=str(message.role),
        content=str(message.content),
        created_at=message.created_at,
    )


def _session_summary(session: Any, message_count: int = 0) -> ChatSessionSummary:
    return ChatSessionSummary(
        id=str(session.id),
        user_id=str(session.user_id) if session.user_id is not None else None,
        title=session.title,
        model_name=getattr(session, "last_model_name", None),
        created_at=session.created_at,
        updated_at=session.updated_at,
        message_count=message_count,
    )


def _session_detail(session: Any) -> ChatSessionDetail:
    messages = list_chat_messages(str(session.id))
    return ChatSessionDetail(
        **_session_summary(session, len(messages)).model_dump(),
        messages=[_message_item(message) for message in messages],
    )


def list_sessions(
    authorization: str | None, user_id: str | None = None
) -> list[ChatSessionSummary]:
    current_user_id = _current_user_id(authorization)
    sessions = list_chat_sessions(current_user_id)
    summaries: list[ChatSessionSummary] = []
    for session in sessions:
        messages = list_chat_messages(str(session.id))
        summaries.append(_session_summary(session, len(messages)))
    return summaries


def create_session(
    authorization: str | None, title: str | None = None
) -> ChatSessionDetail:
    session = create_chat_session(user_id=_current_user_id(authorization), title=title)
    return _session_detail(session)


def get_session(session_id: str, authorization: str | None) -> ChatSessionDetail:
    current_user_id = _current_user_id(authorization)
    session = get_chat_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    _ensure_session_owner(session, current_user_id)
    return _session_detail(session)


def add_turn(
    session_id: str,
    authorization: str | None,
    query: str,
    top_k: int | None = None,
    candidate_k: int | None = None,
) -> ChatTurnResponse:
    current_user_id = _current_user_id(authorization)
    session = get_chat_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    _ensure_session_owner(session, current_user_id)

    add_chat_message(session_id, "user", query)
    retrieval = retrieve_documents(query=query, top_k=top_k, candidate_k=candidate_k)
    add_chat_message(session_id, "assistant", retrieval.answer)
    update_chat_session_model_name(session_id, retrieval.model_name)

    if not session.title:
        rename_chat_session(session_id, query[:80])

    return ChatTurnResponse(session=get_session(session_id), retrieval=retrieval)


def stream_turn(
    session_id: str,
    authorization: str | None,
    query: str,
    top_k: int | None = None,
    candidate_k: int | None = None,
) -> Iterator[bytes]:
    current_user_id = _current_user_id(authorization)
    session = get_chat_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    _ensure_session_owner(session, current_user_id)

    add_chat_message(session_id, "user", query)

    context = build_retrieval_context(query, top_k=top_k, candidate_k=candidate_k)
    cached_result = load_cached_retrieval_result(context.cache_key)
    streamed_answer_parts: list[str] = []

    if cached_result:
        for chunk in _chunk_text(cached_result.answer):
            streamed_answer_parts.append(chunk)
            yield _ndjson_line({"type": "delta", "content": chunk})
        result = cached_result
    else:
        try:
            for chunk in llm_client.stream_chat_completion(
                _build_messages(query, context.ranked_candidates[: context.top_k]),
                model=AI_MODEL,
                temperature=0.2,
            ):
                streamed_answer_parts.append(chunk)
                yield _ndjson_line({"type": "delta", "content": chunk})
        except Exception:
            fallback_answer = _generate_answer(
                query, context.ranked_candidates[: context.top_k]
            )
            streamed_answer_parts = [fallback_answer]
            yield _ndjson_line({"type": "delta", "content": fallback_answer})

        answer = "".join(streamed_answer_parts).strip()
        if not answer:
            answer = "没有检索到可用上下文，暂时无法给出可靠答案。"

        result = RetrievalResult(
            query=query,
            candidate_count=context.candidate_count,
            top_k=context.top_k,
            answer=answer,
            model_name=AI_MODEL,
            chunks=context.top_chunks,
        )
        store_retrieval_result(result, context.cache_key)

    add_chat_message(session_id, "assistant", result.answer)
    update_chat_session_model_name(session_id, result.model_name)

    if not session.title:
        rename_chat_session(session_id, query[:80])

    final_session = get_session(session_id, authorization=authorization)
    yield _ndjson_line(
        {
            "type": "final",
            "session": final_session.model_dump(),
            "retrieval": result.model_dump(),
        }
    )


def remove_session(session_id: str, authorization: str | None) -> bool:
    current_user_id = _current_user_id(authorization)
    session = get_chat_session(session_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Chat session not found")
    _ensure_session_owner(session, current_user_id)
    return delete_chat_session(session_id)
