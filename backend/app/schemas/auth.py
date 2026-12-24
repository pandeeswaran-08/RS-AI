from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.user import UserRead


class UserRegister(BaseModel):
    """Payload for registering a new researcher account."""

    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)


class UserLogin(BaseModel):
    """Payload for logging in with email and password."""

    model_config = ConfigDict(str_strip_whitespace=True)

    email: EmailStr
    password: str = Field(..., min_length=1, max_length=128)


class TokenData(BaseModel):
    """Authentication response payload containing JWT bearer token and user info."""

    access_token: str
    token_type: str = "bearer"
    user: UserRead
