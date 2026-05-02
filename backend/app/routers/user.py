from fastapi import APIRouter, Header

from ..schemas.user import (
    LoginPayload,
    ProfileUpdatePayload,
    RegisterPayload,
    TokenRefreshPayload,
)
from ..services.user_service import (
    get_profile,
    get_service_overview,
    login_user,
    refresh_token,
    register_user,
    update_profile,
)

router = APIRouter(tags=["user"])


@router.get("/")
def user_service_index():
    return get_service_overview()


@router.post("/register", status_code=201)
def register(payload: RegisterPayload):
    return register_user(payload)


@router.post("/login")
def login(payload: LoginPayload):
    return login_user(payload)


@router.post("/refresh")
def refresh(payload: TokenRefreshPayload):
    return refresh_token(payload)


@router.get("/me")
def me(authorization: str | None = Header(default=None)):
    return get_profile(authorization)


@router.patch("/me")
def update_me(
    payload: ProfileUpdatePayload, authorization: str | None = Header(default=None)
):
    return update_profile(payload, authorization)
