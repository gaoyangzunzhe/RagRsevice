from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp

from ..core.config import RATE_LIMIT_REQUESTS_PER_WINDOW, RATE_LIMIT_WINDOW_SECONDS
from ..core.redis import get_redis_client


class RedisRateLimitMiddleware(BaseHTTPMiddleware):
    def __init__(self, app: ASGIApp) -> None:
        super().__init__(app)

    async def dispatch(self, request: Request, call_next):
        if self._should_skip(request.url.path):
            return await call_next(request)

        client_ip = self._get_client_ip(request)
        redis_client = get_redis_client()
        rate_limit_key = f"rate_limit:{client_ip}:{request.url.path}"

        try:
            current_count = redis_client.incr(rate_limit_key)
            if current_count == 1:
                redis_client.expire(rate_limit_key, RATE_LIMIT_WINDOW_SECONDS)

            if current_count > RATE_LIMIT_REQUESTS_PER_WINDOW:
                return JSONResponse(
                    status_code=429,
                    content={
                        "detail": "Too many requests",
                        "limit": RATE_LIMIT_REQUESTS_PER_WINDOW,
                        "window_seconds": RATE_LIMIT_WINDOW_SECONDS,
                    },
                    headers={"Retry-After": str(RATE_LIMIT_WINDOW_SECONDS)},
                )
        except Exception:
            return await call_next(request)

        return await call_next(request)

    @staticmethod
    def _get_client_ip(request: Request) -> str:
        forwarded_for = request.headers.get("x-forwarded-for")
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
        if request.client and request.client.host:
            return request.client.host
        return "unknown"

    @staticmethod
    def _should_skip(path: str) -> bool:
        return path.startswith(("/docs", "/redoc", "/openapi.json", "/static"))
