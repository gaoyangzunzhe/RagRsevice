from pathlib import Path
import os
from urllib.parse import quote_plus

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

DJANGO_USER_SERVICE_BASE_URL = os.getenv(
    "DJANGO_USER_SERVICE_BASE_URL", "http://127.0.0.1:8000"
).rstrip("/")
DJANGO_AUTH_BASE_URL = f"{DJANGO_USER_SERVICE_BASE_URL}/api/auth"

AI_API_KEY = os.getenv("AI_API_KEY", os.getenv("DEEPSEEK_API_KEY", ""))
AI_BASE_URL = os.getenv(
    "AI_BASE_URL", os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com")
).rstrip("/")
AI_MODEL = os.getenv("AI_MODEL", os.getenv("DEEPSEEK_MODEL", "deepseek-v4-flash"))

# Backward-compatible aliases for older environment files.
DEEPSEEK_API_KEY = AI_API_KEY
DEEPSEEK_BASE_URL = AI_BASE_URL
DEEPSEEK_MODEL = AI_MODEL

SESSION_DB_HOST = os.getenv("SESSION_DB_HOST", "localhost")
SESSION_DB_PORT = int(os.getenv("SESSION_DB_PORT", "3306"))
SESSION_DB_NAME = os.getenv("SESSION_DB_NAME", "rag_service_session")
SESSION_DB_USER = os.getenv("SESSION_DB_USER", "root")
SESSION_DB_PASSWORD = os.getenv("SESSION_DB_PASSWORD", "")
SESSION_DB_CONNECT_TIMEOUT = int(os.getenv("SESSION_DB_CONNECT_TIMEOUT", "5"))
SESSION_DB_READ_TIMEOUT = int(os.getenv("SESSION_DB_READ_TIMEOUT", "5"))
SESSION_DB_WRITE_TIMEOUT = int(os.getenv("SESSION_DB_WRITE_TIMEOUT", "5"))
SESSION_DATABASE_URL = os.getenv("SESSION_DATABASE_URL") or (
    f"mysql+pymysql://{quote_plus(SESSION_DB_USER)}:{quote_plus(SESSION_DB_PASSWORD)}"
    f"@{SESSION_DB_HOST}:{SESSION_DB_PORT}/{SESSION_DB_NAME}?charset=utf8mb4"
)
SESSION_DATABASE_SERVER_URL = os.getenv("SESSION_DATABASE_SERVER_URL") or (
    f"mysql+pymysql://{quote_plus(SESSION_DB_USER)}:{quote_plus(SESSION_DB_PASSWORD)}"
    f"@{SESSION_DB_HOST}:{SESSION_DB_PORT}/?charset=utf8mb4"
)

EMBEDDING_API_KEY = os.getenv("EMBEDDING_API_KEY", "")
EMBEDDING_BASE_URL = os.getenv(
    "EMBEDDING_BASE_URL", "https://dashscope.aliyuncs.com/compatible-mode/v1"
).rstrip("/")
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "text-embedding-v4")

RERANKER_MODEL_PATH = os.getenv(
    "RERANKER_MODEL_PATH", r"D:\hugging_face\models\qwen3-Reranker-0.6B"
)

RAW_DOCS_ROOT = os.getenv("RAW_DOCS_ROOT", str(BASE_DIR / "raw_docs"))
CHROMA_PERSIST_DIR = os.getenv(
    "CHROMA_PERSIST_DIR", str(BASE_DIR / "storage" / "chroma")
)
CHROMA_COLLECTION_NAME = os.getenv("CHROMA_COLLECTION_NAME", "raw_docs_embeddings")
EMBEDDING_BATCH_SIZE = int(os.getenv("EMBEDDING_BATCH_SIZE", "8"))
MARKDOWN_CHUNK_SIZE = int(os.getenv("MARKDOWN_CHUNK_SIZE", "1200"))
MARKDOWN_CHUNK_OVERLAP = int(os.getenv("MARKDOWN_CHUNK_OVERLAP", "150"))
RETRIEVAL_CANDIDATE_K = int(os.getenv("RETRIEVAL_CANDIDATE_K", "20"))
RETRIEVAL_TOP_K = int(os.getenv("RETRIEVAL_TOP_K", "5"))
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
RATE_LIMIT_REQUESTS_PER_WINDOW = int(os.getenv("RATE_LIMIT_REQUESTS_PER_WINDOW", "60"))
RATE_LIMIT_WINDOW_SECONDS = int(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "60"))
RETRIEVAL_CACHE_TTL_SECONDS = int(os.getenv("RETRIEVAL_CACHE_TTL_SECONDS", "300"))
FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "FRONTEND_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
