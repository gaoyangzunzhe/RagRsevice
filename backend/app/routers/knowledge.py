from __future__ import annotations

from fastapi import APIRouter

from ..schemas.retrieval import RetrievalRequest, RetrievalResult
from ..services.document_retrieval_service import retrieve_documents

router = APIRouter(tags=["knowledge"], prefix="/knowledge")


@router.post("/retrieve", response_model=RetrievalResult)
def retrieve_knowledge(payload: RetrievalRequest) -> RetrievalResult:
    return retrieve_documents(
        query=payload.query,
        top_k=payload.top_k,
        candidate_k=payload.candidate_k,
    )
