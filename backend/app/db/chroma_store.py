from __future__ import annotations

from pathlib import Path

from langchain_chroma import Chroma

from ..clients.embedding_adapter import DashScopeEmbeddings
from ..core.config import CHROMA_COLLECTION_NAME, CHROMA_PERSIST_DIR


def ensure_chroma_directory() -> Path:
    persist_dir = Path(CHROMA_PERSIST_DIR)
    persist_dir.mkdir(parents=True, exist_ok=True)
    return persist_dir


def get_chroma_vectorstore() -> Chroma:
    persist_dir = ensure_chroma_directory()
    return Chroma(
        collection_name=CHROMA_COLLECTION_NAME,
        persist_directory=str(persist_dir),
        embedding_function=DashScopeEmbeddings(),
    )


def get_chroma_collection() -> Chroma:
    return get_chroma_vectorstore()
