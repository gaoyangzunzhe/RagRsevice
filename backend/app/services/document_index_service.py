from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from langchain_core.documents import Document

from ..db.chroma_store import get_chroma_collection
from ..core.config import EMBEDDING_BATCH_SIZE, RAW_DOCS_ROOT
from .document_retrieval_service import clear_retrieval_cache
from ..utils.document_splitter import split_markdown_document


@dataclass(slots=True)
class IndexSummary:
    files_processed: int
    chunks_created: int
    vectors_upserted: int


def iter_markdown_files(root_dir: str | Path = RAW_DOCS_ROOT) -> list[Path]:
    root_path = Path(root_dir)
    return sorted(path for path in root_path.rglob("*.md") if path.is_file())


def _prepare_chunks(file_path: Path) -> list[Document]:
    text = file_path.read_text(encoding="utf-8")
    return split_markdown_document(text)


def index_raw_docs() -> IndexSummary:
    vectorstore = get_chroma_collection()
    markdown_files = iter_markdown_files()

    documents: list[Document] = []
    ids: list[str] = []

    for file_path in markdown_files:
        chunks = _prepare_chunks(file_path)
        for chunk_number, chunk in enumerate(chunks):
            chunk.metadata["source_file"] = file_path.as_posix()
            chunk.metadata["chunk_id"] = f"{file_path.as_posix()}::{chunk_number}"
            documents.append(chunk)
            ids.append(chunk.metadata["chunk_id"])

    vectors_created = 0
    for batch_start in range(0, len(documents), EMBEDDING_BATCH_SIZE):
        batch_docs = documents[batch_start : batch_start + EMBEDDING_BATCH_SIZE]
        batch_ids = ids[batch_start : batch_start + EMBEDDING_BATCH_SIZE]
        try:
            vectorstore.delete(ids=batch_ids)
        except Exception:
            pass
        vectorstore.add_documents(batch_docs, ids=batch_ids)
        vectors_created += len(batch_docs)

    clear_retrieval_cache()

    return IndexSummary(
        files_processed=len(markdown_files),
        chunks_created=len(documents),
        vectors_upserted=vectors_created,
    )
