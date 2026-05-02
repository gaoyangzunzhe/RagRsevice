from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from .retrieval import RetrievalRequest, RetrievalResult


class ChatMessageItem(BaseModel):
    id: str
    role: str
    content: str
    created_at: datetime


class ChatSessionSummary(BaseModel):
    id: str
    user_id: str | None = None
    title: str | None = None
    model_name: str | None = None
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class ChatSessionDetail(ChatSessionSummary):
    messages: list[ChatMessageItem] = Field(default_factory=list)


class CreateChatSessionPayload(BaseModel):
    user_id: str | None = None
    title: str | None = None


class ChatTurnRequest(RetrievalRequest):
    user_id: str | None = None


class ChatTurnResponse(BaseModel):
    session: ChatSessionDetail
    retrieval: RetrievalResult


class DeleteChatSessionResponse(BaseModel):
    deleted: bool
