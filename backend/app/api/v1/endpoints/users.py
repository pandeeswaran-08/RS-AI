from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.database.connection import get_db
from app.models.user import User
from app.schemas.common import ApiResponse
from app.schemas.user import UserRead, UserUpdate
from app.services import auth_service
from app.utils.response import success_payload

router = APIRouter(prefix="/users", tags=["Users"])


@router.get(
    "/me",
    response_model=ApiResponse[UserRead],
    summary="Get authenticated researcher profile",
)
def get_current_user_profile(
    current_user: User = Depends(get_current_user),
):
    """Return the authenticated user's profile."""
    return success_payload(
        data=UserRead.model_validate(current_user),
        message="User profile retrieved successfully",
    )


@router.put(
    "/me",
    response_model=ApiResponse[UserRead],
    summary="Update authenticated researcher profile",
)
def update_current_user_profile(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update the authenticated user's full name."""
    updated = auth_service.update_user_profile(
        db,
        user=current_user,
        full_name=payload.full_name,
    )
    return success_payload(
        data=UserRead.model_validate(updated),
        message="User profile updated successfully",
    )
