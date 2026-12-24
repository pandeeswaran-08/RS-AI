from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import UserLogin, UserRegister


def register_user(
    db: Session,
    *,
    payload: UserRegister,
    settings: Settings,
) -> tuple[User, str]:
    """Create a new active user with a bcrypt-hashed password and issue a JWT."""
    normalized_email = str(payload.email).strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        full_name=payload.full_name,
        email=normalized_email,
        password_hash=hash_password(payload.password),
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=user.id, settings=settings)
    return user, token


def authenticate_user(
    db: Session,
    *,
    payload: UserLogin,
    settings: Settings,
) -> tuple[User, str]:
    """Validate email/password credentials and return the user plus signed JWT."""
    normalized_email = str(payload.email).strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This user account is inactive.",
        )

    token = create_access_token(subject=user.id, settings=settings)
    return user, token


def update_user_profile(db: Session, *, user: User, full_name: str) -> User:
    """Update the authenticated user's display name."""
    user.full_name = full_name
    db.add(user)
    db.commit()
    db.refresh(user)
    return user
