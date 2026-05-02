from __future__ import annotations

from typing import Iterable

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..db.database import SessionLocal
from ..models.session import ChatMessage, ChatSession


def _session_scope() -> Session:
    return SessionLocal()


def create_chat_session(
    user_id: str | None = None, title: str | None = None
) -> ChatSession:
    with _session_scope() as db:
        chat_session = ChatSession(user_id=user_id, title=title)
        db.add(chat_session)
        db.commit()
        db.refresh(chat_session)
        return chat_session


def get_chat_session(session_id: str) -> ChatSession | None:
    with _session_scope() as db:
        return db.get(ChatSession, session_id)


def list_chat_sessions(user_id: str | None = None) -> list[ChatSession]:
    with _session_scope() as db:
        statement = select(ChatSession).order_by(ChatSession.updated_at.desc())
        if user_id is not None:
            statement = statement.where(ChatSession.user_id == user_id)
        return list(db.scalars(statement).all())


def rename_chat_session(session_id: str, title: str | None) -> ChatSession | None:
    with _session_scope() as db:
        chat_session = db.get(ChatSession, session_id)
        if chat_session is None:
            return None
        chat_session.title = title
        db.commit()
        db.refresh(chat_session)
        return chat_session


def update_chat_session_model_name(
    session_id: str, model_name: str | None
) -> ChatSession | None:
    with _session_scope() as db:
        chat_session = db.get(ChatSession, session_id)
        if chat_session is None:
            return None
        chat_session.last_model_name = model_name
        db.commit()
        db.refresh(chat_session)
        return chat_session


def delete_chat_session(session_id: str) -> bool:
    with _session_scope() as db:
        chat_session = db.get(ChatSession, session_id)
        if chat_session is None:
            return False
        db.delete(chat_session)
        db.commit()
        return True


def add_chat_message(session_id: str, role: str, content: str) -> ChatMessage:
    with _session_scope() as db:
        chat_message = ChatMessage(session_id=session_id, role=role, content=content)
        db.add(chat_message)
        db.commit()
        db.refresh(chat_message)
        return chat_message


def list_chat_messages(session_id: str) -> list[ChatMessage]:
    with _session_scope() as db:
        statement = (
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at.asc())
        )
        return list(db.scalars(statement).all())


def clear_chat_messages(session_id: str) -> int:
    with _session_scope() as db:
        result = db.execute(
            delete(ChatMessage).where(ChatMessage.session_id == session_id)
        )
        db.commit()
        return int(result.rowcount or 0)
