"""FastAPI dependencies: database session, current user, review access."""
from __future__ import annotations

import datetime as dt

from fastapi import Depends, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession

from krinea_api import models
from krinea_api.config import get_settings
from krinea_api.db import get_db
from krinea_api.errors import Refusal
from krinea_api.security import token_hash

ROLE_RANK = {"viewer": 0, "reviewer": 1, "admin": 2, "owner": 3}


def _token_from_request(request: Request) -> str | None:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return request.cookies.get(get_settings().cookie_name)


def optional_user(request: Request, db: DBSession = Depends(get_db)) -> models.User | None:
    token = _token_from_request(request)
    if not token:
        return None
    sess = db.scalar(select(models.Session).where(models.Session.token_hash == token_hash(token)))
    if not sess or sess.expires_at < dt.datetime.now(dt.timezone.utc).replace(tzinfo=None):
        return None
    user = db.get(models.User, sess.user_id)
    if not user or not user.is_active:
        return None
    request.state.session_id = sess.id
    return user


def current_user(user: models.User | None = Depends(optional_user)) -> models.User:
    if user is None:
        raise Refusal(status.HTTP_401_UNAUTHORIZED, "not_signed_in", "Not signed in")
    return user


def admin_user(user: models.User = Depends(current_user)) -> models.User:
    """The operator dashboard: only addresses listed in ADMIN_EMAILS."""
    if user.email.lower() not in get_settings().admin_emails:
        raise Refusal(status.HTTP_403_FORBIDDEN, "operators_only", "Administrators only")
    return user


class ReviewAccess:
    """Dependency factory: `Depends(ReviewAccess("reviewer"))` loads the review
    and checks the caller's role is at least the one required."""

    def __init__(self, min_role: str = "viewer"):
        self.min_role = min_role

    def __call__(self, review_id: str, user: models.User = Depends(current_user),
                 db: DBSession = Depends(get_db)) -> tuple[models.Review, models.Membership]:
        review = db.get(models.Review, review_id)
        if not review:
            raise Refusal(404, "review_missing", "Review not found")
        m = db.scalar(select(models.Membership).where(models.Membership.review_id == review_id,
                                                      models.Membership.user_id == user.id))
        if not m:
            raise Refusal(403, "not_a_member", "You are not a member of this review")
        if ROLE_RANK[m.role] < ROLE_RANK[self.min_role]:
            raise Refusal(403, "role_needed", f"This action needs the {self.min_role} role", role=self.min_role)
        return review, m


def log_activity(db: DBSession, review_id: str, user_id: str | None, kind: str, **detail) -> None:
    db.add(models.ActivityLog(review_id=review_id, user_id=user_id, kind=kind, detail=detail))
