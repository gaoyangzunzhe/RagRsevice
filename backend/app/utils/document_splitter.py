from __future__ import annotations

from langchain_core.documents import Document
from langchain_text_splitters import (
    MarkdownHeaderTextSplitter,
    RecursiveCharacterTextSplitter,
)

from ..core.config import MARKDOWN_CHUNK_OVERLAP, MARKDOWN_CHUNK_SIZE

HEADER_LEVELS = [
    ("#", "h1"),
    ("##", "h2"),
    ("###", "h3"),
    ("####", "h4"),
    ("#####", "h5"),
    ("######", "h6"),
]


def split_markdown_document(
    text: str,
    chunk_size: int = MARKDOWN_CHUNK_SIZE,
    overlap: int = MARKDOWN_CHUNK_OVERLAP,
) -> list[Document]:
    header_splitter = MarkdownHeaderTextSplitter(headers_to_split_on=HEADER_LEVELS)
    sections = header_splitter.split_text(text)
    recursive_splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=overlap,
        separators=["\n\n", "\n", " ", ""],
    )

    docs: list[Document] = []
    for section_index, section in enumerate(sections):
        section_text = section.page_content.strip()
        if not section_text:
            continue

        headings = [
            str(section.metadata.get(level)).strip()
            for _, level in HEADER_LEVELS
            if section.metadata.get(level)
        ]
        section_path = " / ".join(headings)
        section_chunks = recursive_splitter.split_text(section_text)

        for chunk_index, chunk_text in enumerate(section_chunks):
            docs.append(
                Document(
                    page_content=chunk_text.strip(),
                    metadata={
                        "section_index": section_index,
                        "section_path": section_path or None,
                        "chunk_index": chunk_index,
                    },
                )
            )

    return docs
