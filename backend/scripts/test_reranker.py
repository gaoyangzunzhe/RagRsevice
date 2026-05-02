from pathlib import Path
import sys

PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from backend.app.clients.reranker_client import RerankerClient
from backend.app.core.config import RERANKER_MODEL_PATH


def main() -> None:
    client = RerankerClient(RERANKER_MODEL_PATH)
    query = "什么是 FastAPI 代理 Django 用户服务的最佳方式？"
    passages = [
        "FastAPI 只负责转发请求，业务落在 Django 中。",
        "建议把所有逻辑都写在一个文件里。",
        "可以把路由、服务、客户端分层拆开。",
    ]

    print(f"model_path={RERANKER_MODEL_PATH}")
    print("ranking:")
    for item in client.rank(query, passages):
        print(f"- score={item['score']:.6f} | {item['passage']}")


if __name__ == "__main__":
    main()
