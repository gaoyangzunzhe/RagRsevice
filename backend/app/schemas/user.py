from pydantic import BaseModel, Field


class RegisterPayload(BaseModel):
    username: str = Field(min_length=1)
    email: str = Field(min_length=1)
    password: str = Field(min_length=1)


class LoginPayload(BaseModel):
    username: str = Field(min_length=1)
    password: str = Field(min_length=1)


class TokenRefreshPayload(BaseModel):
    refresh: str = Field(min_length=1)


class ProfileUpdatePayload(BaseModel):
    phone: str | None = None
    bio: str | None = None
    avatar: str | None = None
