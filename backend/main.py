from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import logging

try:
    from app.core.config import FRONTEND_ORIGINS
    from app.db.database import init_db
    from app.routers.chat import router as chat_router
    from app.middleware.rate_limit import RedisRateLimitMiddleware
    from app.routers.knowledge import router as knowledge_router
    from app.routers.user import router as user_router
except ImportError:
    from backend.app.core.config import FRONTEND_ORIGINS
    from backend.app.db.database import init_db
    from backend.app.routers.chat import router as chat_router
    from backend.app.middleware.rate_limit import RedisRateLimitMiddleware
    from backend.app.routers.knowledge import router as knowledge_router
    from backend.app.routers.user import router as user_router

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RedisRateLimitMiddleware)
app.include_router(user_router, prefix="/users", tags=["users"])
app.include_router(knowledge_router)
app.include_router(chat_router)

logger = logging.getLogger(__name__)


@app.on_event("startup")
def startup_event() -> None:
    try:
        init_db()
    except Exception as exc:  # pragma: no cover - startup should stay available
        logger.warning("Session database init skipped: %s", exc)
