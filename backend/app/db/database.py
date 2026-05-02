from collections.abc import Generator

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from ..core.config import (
    SESSION_DATABASE_SERVER_URL,
    SESSION_DATABASE_URL,
    SESSION_DB_NAME,
    SESSION_DB_CONNECT_TIMEOUT,
    SESSION_DB_READ_TIMEOUT,
    SESSION_DB_WRITE_TIMEOUT,
)


class Base(DeclarativeBase):
    pass


connect_args = {
    "connect_timeout": SESSION_DB_CONNECT_TIMEOUT,
    "read_timeout": SESSION_DB_READ_TIMEOUT,
    "write_timeout": SESSION_DB_WRITE_TIMEOUT,
}

engine = create_engine(
    SESSION_DATABASE_URL,
    pool_pre_ping=True,
    future=True,
    connect_args=connect_args,
)
server_engine = create_engine(
    SESSION_DATABASE_SERVER_URL,
    pool_pre_ping=True,
    future=True,
    connect_args=connect_args,
)
SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)


def get_db_session() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from ..models.session import ChatMessage, ChatSession  # noqa: F401

    with server_engine.begin() as connection:
        connection.execute(
            text(
                f"CREATE DATABASE IF NOT EXISTS `{SESSION_DB_NAME}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        )
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        columns = {
            column["name"]
            for column in inspect(connection).get_columns("chat_sessions")
        }
        if "last_model_name" not in columns:
            connection.execute(
                text(
                    "ALTER TABLE chat_sessions ADD COLUMN last_model_name VARCHAR(128) NULL"
                )
            )
