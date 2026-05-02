from __future__ import annotations

from langchain_core.embeddings import Embeddings

from .embedding_client import EmbeddingClient


class DashScopeEmbeddings(Embeddings):
    def __init__(self) -> None:
        self._client = EmbeddingClient()

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return self._client.embed_texts(texts)

    def embed_query(self, text: str) -> list[float]:
        return self._client.embed_texts([text])[0]
