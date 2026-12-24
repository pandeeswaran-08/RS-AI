from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.database.connection import get_db
from app.schemas.auth import TokenData, UserLogin, UserRegister
from app.schemas.common import ApiResponse
from app.schemas.user import UserRead
from app.services import auth_service
from app.utils.response import success_payload

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=ApiResponse[TokenData],
    status_code=status.HTTP_201_CREATED,
    summary="Register a new researcher account",
)
def register(
    payload: UserRegister,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Create a user account with bcrypt hashing and return an access token."""
    user, token = auth_service.register_user(db, payload=payload, settings=settings)
    data = TokenData(
        access_token=token,
        user=UserRead.model_validate(user),
    )
    return success_payload(data=data, message="Account registered successfully")


@router.post(
    "/login",
    response_model=ApiResponse[TokenData],
    summary="Authenticate and obtain a JWT access token",
)
def login(
    payload: UserLogin,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    """Verify credentials and return a signed JWT access token."""
    user, token = auth_service.authenticate_user(db, payload=payload, settings=settings)
    data = TokenData(
        access_token=token,
        user=UserRead.model_validate(user),
    )
    return success_payload(data=data, message="Signed in successfully")
