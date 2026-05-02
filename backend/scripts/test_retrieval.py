from __future__ import annotations

from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.services.document_retrieval_service import retrieve_documents


def main() -> None:
    result = retrieve_documents(
        query="FastAPI 里如何组织用户服务、路由和数据库配置？",
        top_k=3,
        candidate_k=10,
    )
    print(f"query={result.query}")
    print(f"candidate_count={result.candidate_count}")
    print(f"top_k={result.top_k}")
    for chunk in result.chunks:
        print(
            f"- rank={chunk.rank} rerank={chunk.rerank_score:.6f} "
            f"distance={chunk.vector_distance:.6f} source={chunk.source_file}"
        )
        print(chunk.content[:400].replace("\n", " "))
        print()


if __name__ == "__main__":
    main()
