import json
from typing import Any

from fastapi import HTTPException
from fastapi.responses import JSONResponse

from ..clients.django_user_service import DjangoUserServiceClient, ProxyResult
from ..core.config import DJANGO_USER_SERVICE_BASE_URL
from ..schemas.user import (
    LoginPayload,
    ProfileUpdatePayload,
    RegisterPayload,
    TokenRefreshPayload,
)

client = DjangoUserServiceClient()


def _model_dump(payload: Any) -> dict[str, Any]:
    if hasattr(payload, "model_dump"):
        return payload.model_dump(exclude_none=True)
    return payload.dict(exclude_none=True)


def _to_json_response(result: ProxyResult) -> JSONResponse:
    text = result.body.decode("utf-8") if result.body else ""
    if "application/json" in result.content_type:
        if not text:
            return JSONResponse(status_code=result.status_code, content={})
        try:
            return JSONResponse(
                status_code=result.status_code, content=json.loads(text)
            )
        except json.JSONDecodeError:
            return JSONResponse(
                status_code=result.status_code, content={"detail": text}
            )
    return JSONResponse(
        status_code=result.status_code,
        content={"detail": text or "Unexpected response from Django user service"},
    )


def get_service_overview() -> dict[str, Any]:
    return {
        "service": "user-proxy",
        "django_base_url": DJANGO_USER_SERVICE_BASE_URL,
        "endpoints": [
            "POST /users/register",
            "POST /users/login",
            "POST /users/refresh",
            "GET /users/me",
            "PATCH /users/me",
        ],
    }


def register_user(payload: RegisterPayload) -> JSONResponse:
    return _to_json_response(client.register(_model_dump(payload)))


def login_user(payload: LoginPayload) -> JSONResponse:
    return _to_json_response(client.login(_model_dump(payload)))


def refresh_token(payload: TokenRefreshPayload) -> JSONResponse:
    return _to_json_response(client.refresh(_model_dump(payload)))


def get_profile(authorization: str | None) -> JSONResponse:
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header is required")
    return _to_json_response(client.get_profile(authorization))


def update_profile(
    payload: ProfileUpdatePayload, authorization: str | None
) -> JSONResponse:
    if not authorization:
        raise HTTPException(status_code=401, detail="Authorization header is required")
    return _to_json_response(client.update_profile(_model_dump(payload), authorization))
