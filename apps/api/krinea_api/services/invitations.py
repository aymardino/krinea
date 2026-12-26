"""Invitations to a review: one pending invitation per address, whose link can be made again.

Only the hash of a link is stored, so a link is known once, when it is made: it goes out by
e-mail and is given to the person who invites, who can send it another way."""
from __future__ import annotations

import logging
import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.errors import Refusal
from krinea_api.security import expires_in, new_token, token_hash
from krinea_api.services import email as email_service

log = logging.getLogger("krinea.invitations")
DAYS = 14


def is_open(inv: models.Invitation) -> bool:
    return inv.accepted_at is None and inv.expires_at >= models.now()


def by_token(db: Session, token: str) -> models.Invitation:
    inv = db.scalar(select(models.Invitation).where(models.Invitation.token_hash == token_hash(token)))
    if not inv:
        raise Refusal(400, "invitation_invalid", "This invitation is unknown: it was withdrawn or replaced by a new link")
    return inv


def check_open(inv: models.Invitation) -> None:
    if inv.accepted_at:
        raise Refusal(400, "invitation_used", "This invitation has already been accepted")
    if not is_open(inv):
        raise Refusal(400, "invitation_expired", "This invitation has expired", days=DAYS)


def membership(db: Session, review_id: str, user: models.User | None) -> models.Membership | None:
    if user is None:
        return None
    return db.scalar(select(models.Membership).where(models.Membership.review_id == review_id,
                                                     models.Membership.user_id == user.id))


def renew(inv: models.Invitation, by: models.User) -> str:
    """A new link for an invitation, for another fourteen days: the one sent before stops working."""
    token = new_token()
    inv.token_hash, inv.expires_at, inv.invited_by, inv.created_at = token_hash(token), expires_in(days=DAYS), by.id, models.now()
    return token


def make(db: Session, review: models.Review, email: str, role: str, by: models.User) -> tuple[models.Invitation, str]:
    """The invitation of an address, and its link. Inviting an address again, with another role
    for instance, replaces its pending invitation instead of adding one."""
    inv = db.scalar(select(models.Invitation).where(models.Invitation.review_id == review.id,
                                                    models.Invitation.email == email,
                                                    models.Invitation.accepted_at.is_(None)))
    if inv:
        inv.role = role
        return inv, renew(inv, by)
    token = new_token()
    inv = models.Invitation(review_id=review.id, email=email, role=role, token_hash=token_hash(token),
                            invited_by=by.id, expires_at=expires_in(days=DAYS))
    db.add(inv)
    return inv, token


def link(base: str, locale: str, token: str) -> str:
    return f"{base}{'/fr' if locale == 'fr' else ''}/invite/{token}"


def language(db: Session, email: str, fallback: str) -> str:
    """The language to write to an address in: that of its account if it has one, else the one
    the person who invites is reading."""
    user = db.scalar(select(models.User).where(models.User.email == email))
    if user and user.locale in ("en", "fr"):
        return user.locale
    return fallback if fallback in ("en", "fr") else "en"


def send(inv: models.Invitation, review: models.Review, by: models.User, url: str, locale: str) -> bool:
    """Whether the e-mail went out. When it did not, the invitation stands: its link can be sent
    by hand."""
    # In a subject, a title or a name is one line.
    title, inviter = (re.sub(r"\s+", " ", s).strip() for s in (review.title, by.name or by.email))
    try:
        email_service.send_invitation(inv.email, inviter, title, inv.role, url, locale, DAYS)
    except email_service.EmailError as e:
        log.error("invitation to %s not sent: %s", inv.email, e)
        return False
    return True


def accept(db: Session, inv: models.Invitation, user: models.User) -> models.Membership:
    m = membership(db, inv.review_id, user)
    if not m:
        m = models.Membership(review_id=inv.review_id, user_id=user.id, role=inv.role)
        db.add(m)
    inv.accepted_at = models.now()
    return m


def pending_for(db: Session, user: models.User) -> list[models.Invitation]:
    """The invitations sent to the address of an account and not answered yet, to reviews the
    person is not in."""
    mine = select(models.Membership.review_id).where(models.Membership.user_id == user.id)
    rows = db.scalars(select(models.Invitation).where(
        models.Invitation.email == user.email.lower(), models.Invitation.accepted_at.is_(None),
        models.Invitation.expires_at >= models.now(), models.Invitation.review_id.not_in(mine))
        .order_by(models.Invitation.created_at.desc())).all()
    return list({i.review_id: i for i in reversed(rows)}.values())[::-1]        # one per review, the last sent
