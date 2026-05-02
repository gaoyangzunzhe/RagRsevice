from __future__ import annotations

from fastapi import APIRouter, Header, Query
from fastapi.responses import StreamingResponse

from ..schemas.chat import (
    ChatSessionDetail,
    ChatSessionSummary,
    DeleteChatSessionResponse,
    ChatTurnRequest,
    ChatTurnResponse,
    CreateChatSessionPayload,
)
from ..services.chat_service import (
    add_turn,
    create_session,
    get_session,
    list_sessions,
    remove_session,
    stream_turn,
)

router = APIRouter(tags=["chat"], prefix="/chat")


@router.get("/sessions", response_model=list[ChatSessionSummary])
def get_sessions(
    user_id: str | None = Query(default=None),
    authorization: str | None = Header(default=None),
):
    return list_sessions(authorization=authorization, user_id=user_id)


@router.post("/sessions", response_model=ChatSessionDetail, status_code=201)
def post_session(
    payload: CreateChatSessionPayload,
    authorization: str | None = Header(default=None),
):
    return create_session(authorization=authorization, title=payload.title)


@router.get("/sessions/{session_id}", response_model=ChatSessionDetail)
def fetch_session(session_id: str, authorization: str | None = Header(default=None)):
    return get_session(session_id, authorization=authorization)


@router.post("/sessions/{session_id}/turns", response_model=ChatTurnResponse)
def post_turn(
    session_id: str,
    payload: ChatTurnRequest,
    authorization: str | None = Header(default=None),
):
    return add_turn(
        session_id=session_id,
        authorization=authorization,
        query=payload.query,
        top_k=payload.top_k,
        candidate_k=payload.candidate_k,
    )


@router.post("/sessions/{session_id}/turns/stream")
def post_turn_stream(
    session_id: str,
    payload: ChatTurnRequest,
    authorization: str | None = Header(default=None),
):
    return StreamingResponse(
        stream_turn(
            session_id=session_id,
            authorization=authorization,
            query=payload.query,
            top_k=payload.top_k,
            candidate_k=payload.candidate_k,
        ),
        media_type="application/x-ndjson",
    )


@router.delete("/sessions/{session_id}", response_model=DeleteChatSessionResponse)
def delete_session(
    session_id: str,
    authorization: str | None = Header(default=None),
):
    deleted = remove_session(session_id, authorization=authorization)
    return DeleteChatSessionResponse(deleted=deleted)
