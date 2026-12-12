"""Reviews, members, invitations, settings, summaries."""
from __future__ import annotations

import io

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from fastapi.responses import Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session as DBSession

from krinea_api import models, schemas
from krinea_api.config import get_settings
from krinea_api.urls import public_base_url
from krinea_api.db import get_db
from krinea_api.deps import ROLE_RANK, ReviewAccess, current_user, log_activity
from krinea_api.security import expires_in, new_token, token_hash
from krinea_api.services import dedup as dedup_service
from krinea_api.services import email as email_service
from krinea_api.services import screening as scr
from krinea_api.services import storage
from krinea_core import extraction_schema, llm
from krinea_core import screening as core_screening

router = APIRouter(prefix="/reviews", tags=["reviews"])

DEFAULT_SETTINGS = {"required_reviewers": 1, "blind": True, "ai_provider": llm.DEFAULT_PROVIDER,
                    "ai_model_screening": "", "ai_model_extraction": "", "keeper_rule": "complete",
                    "file_priority": [], "source_priority": [],
                    "dedup_auto_threshold": 95, "dedup_review_threshold": 85}


def _threshold(value, default: float) -> float:
    """A duplicate threshold (title similarity, %), kept between 50 and 100."""
    try:
        return max(50.0, min(100.0, float(value)))
    except (TypeError, ValueError):
        return float(default)


def _clean_priority(value) -> list[str]:
    """Source order for duplicates: distinct, non-empty names (case-insensitive), at most 30."""
    out: list[str] = []
    for s in value if isinstance(value, list) else []:
        s = str(s).strip()[:120]
        if s and s.lower() not in {o.lower() for o in out}:
            out.append(s)
    return out[:30]


def _members(db: DBSession, review_id: str) -> list[schemas.MemberOut]:
    rows = db.execute(select(models.Membership, models.User).join(models.User, models.User.id == models.Membership.user_id)
                      .where(models.Membership.review_id == review_id).order_by(models.Membership.created_at)).all()
    return [schemas.MemberOut(user_id=u.id, email=u.email, name=u.name, role=m.role, created_at=m.created_at)
            for m, u in rows]


def review_out(db: DBSession, review: models.Review, role: str, with_counts: bool = True,
               user: models.User | None = None) -> schemas.ReviewOut:
    return schemas.ReviewOut(
        id=review.id, title=review.title, description=review.description, question=review.question,
        review_type=review.review_type, criteria=core_screening.criteria_with_defaults(review.criteria or {}),
        settings={**DEFAULT_SETTINGS, **(review.settings or {}), "keeper_rule": dedup_service.keeper_rule(review.settings)},
        extraction_schema=extraction_schema.from_json(review.extraction_schema or []),
        is_archived=review.is_archived, created_at=review.created_at, updated_at=review.updated_at,
        my_role=role, members=_members(db, review.id),
        counts=scr.summary(db, review, user) if with_counts else {})


@router.get("", response_model=list[schemas.ReviewSummary])
def list_reviews(user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    rows = db.execute(select(models.Review, models.Membership.role)
                      .join(models.Membership, models.Membership.review_id == models.Review.id)
                      .where(models.Membership.user_id == user.id).order_by(models.Review.updated_at.desc())).all()
    out = []
    for review, role in rows:
        n_records = db.scalar(select(func.count()).where(models.Record.review_id == review.id,
                                                          models.Record.is_duplicate.is_(False))) or 0
        n_members = db.scalar(select(func.count()).where(models.Membership.review_id == review.id)) or 1
        my_done = db.scalar(select(func.count()).where(models.Decision.review_id == review.id,
                                                        models.Decision.reviewer == user.id,
                                                        models.Decision.stage == "ta")) or 0
        out.append(schemas.ReviewSummary(id=review.id, title=review.title, review_type=review.review_type,
                                         my_role=role, is_archived=review.is_archived, updated_at=review.updated_at,
                                         n_records=int(n_records), n_members=int(n_members),
                                         progress=round(min(1.0, my_done / n_records), 3) if n_records else 0.0))
    return out


@router.post("", response_model=schemas.ReviewOut, status_code=201)
def create_review(body: schemas.ReviewCreate, user: models.User = Depends(current_user),
                  db: DBSession = Depends(get_db)):
    review = models.Review(owner_id=user.id, title=body.title.strip(), description=body.description,
                           question=body.question, review_type=body.review_type,
                           criteria=core_screening.criteria_with_defaults({}), settings=dict(DEFAULT_SETTINGS),
                           extraction_schema=[dict(f) for f in extraction_schema.DEFAULT_SCHEMA])
    db.add(review)
    db.flush()
    db.add(models.Membership(review_id=review.id, user_id=user.id, role="owner"))
    log_activity(db, review.id, user.id, "review_created", title=review.title)
    db.commit()
    return review_out(db, review, "owner", user=user)


@router.get("/templates/extraction")
def extraction_templates():
    out = {"default": extraction_schema.DEFAULT_SCHEMA}
    try:
        out["energy"] = extraction_schema.energy_template()
    except Exception:            # noqa: BLE001 — the legacy module is optional
        pass
    return out


def _search_names(db: DBSession, review_id: str) -> dict[str, str]:
    return dict(db.execute(select(models.Import.id, models.Import.filename).where(models.Import.review_id == review_id)).all())


@router.post("/{review_id}/extraction-schema/import")
async def import_extraction_schema(file: UploadFile = File(...), access=Depends(ReviewAccess("admin")),
                                   db: DBSession = Depends(get_db)):
    """Read an extraction form from a CSV or Excel file (D-51): one row per field, columns Key,
    Label, Kind, Options, Instruction for the AI, Required, Searches, Condition (English or French
    names; the "fields" sheet of an extraction export works too). Nothing is saved: the page shows
    the form read, and the reviewer saves it. Searches are file names of the review; a condition
    reads `key = answer | answer` (D-62)."""
    review, _ = access
    data = await file.read()
    if len(data) > 5 * 1024 * 1024:
        raise HTTPException(413, "The file is larger than 5 MB")
    warnings: list[str] = []
    try:
        if (file.filename or "").lower().endswith((".xlsx", ".xls")):
            fields = extraction_schema.from_excel(data, warnings)
        else:
            text = next((data.decode(enc) for enc in ("utf-8-sig", "cp1252") if _decodes(data, enc)), data.decode("latin-1"))
            fields = extraction_schema.from_csv(text, warnings)
    except Exception as e:       # noqa: BLE001 — a file that cannot be read is the user's to fix
        raise HTTPException(400, f"This file cannot be read as CSV or Excel: {e}")
    if not fields:
        raise HTTPException(400, "No field found: the first row must hold the column names (Key, Label, Kind...)")
    by_name = {name.lower(): iid for iid, name in _search_names(db, review.id).items()}
    ids = set(by_name.values())
    for f in fields:
        known = []
        for s in f.pop("searches", []):
            iid = s if s in ids else by_name.get(s.lower())
            if iid:
                known.append(iid)
            else:
                warnings.append(f"Field '{f['name']}': no imported file is named '{s}'")
        if known:
            f["searches"] = list(dict.fromkeys(known))
    warnings += extraction_schema.validate_schema(fields)
    return {"fields": fields, "warnings": warnings}


def _decodes(data: bytes, encoding: str) -> bool:
    try:
        data.decode(encoding)
        return True
    except UnicodeDecodeError:
        return False


@router.get("/{review_id}/extraction-schema.{fmt}")
def export_extraction_schema(fmt: str, access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    """The review's extraction form as CSV or Excel, searches by file name: a copy to keep, or a
    model to fill in and import again (D-51)."""
    review, _ = access
    fields = extraction_schema.from_json(review.extraction_schema or [])
    names = _search_names(db, review.id)
    text = extraction_schema.to_csv(fields, names)
    if fmt == "csv":
        return Response(text, media_type="text/csv",
                        headers={"Content-Disposition": 'attachment; filename="extraction-form.csv"'})
    if fmt != "xlsx":
        raise HTTPException(400, "fmt must be csv or xlsx")
    import pandas as pd
    import csv as _csv
    rows = list(_csv.reader(io.StringIO(text)))
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as xl:
        pd.DataFrame(rows[1:], columns=rows[0]).to_excel(xl, sheet_name="fields", index=False)
    return Response(buf.getvalue(), media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    headers={"Content-Disposition": 'attachment; filename="extraction-form.xlsx"'})


@router.get("/{review_id}", response_model=schemas.ReviewOut)
def get_review(access=Depends(ReviewAccess("viewer")), user: models.User = Depends(current_user),
               db: DBSession = Depends(get_db)):
    review, m = access
    return review_out(db, review, m.role, user=user)


@router.patch("/{review_id}", response_model=schemas.ReviewOut)
def update_review(body: schemas.ReviewUpdate, access=Depends(ReviewAccess("admin")),
                  user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    review, m = access
    for f in ("title", "description", "question", "review_type", "is_archived"):
        v = getattr(body, f)
        if v is not None:
            setattr(review, f, v.strip() if isinstance(v, str) and f == "title" else v)
    if body.criteria is not None:
        changes = dict(body.criteria)
        if "ai_instructions" in changes:                # instructions for the AI at screening (D-65)
            note = str(changes["ai_instructions"] or "").strip()
            if len(note) > core_screening.AI_INSTRUCTIONS_MAX:
                raise HTTPException(422, "The instructions for the AI are limited to "
                                         f"{core_screening.AI_INSTRUCTIONS_MAX} characters.")
            changes["ai_instructions"] = note
        review.criteria = core_screening.criteria_with_defaults({**(review.criteria or {}), **changes})
    if body.settings is not None:
        current = {**DEFAULT_SETTINGS, **(review.settings or {}), "keeper_rule": dedup_service.keeper_rule(review.settings)}
        merged = {**current, **body.settings}
        if "keeper_rule" not in body.settings:          # an order sent on its own means using it
            if body.settings.get("file_priority"):
                merged["keeper_rule"] = "file"
            elif body.settings.get("source_priority"):
                merged["keeper_rule"] = "database"
        merged["required_reviewers"] = max(1, min(5, int(merged.get("required_reviewers") or 1)))
        merged["source_priority"] = _clean_priority(merged.get("source_priority"))
        if merged.get("keeper_rule") not in dedup_service.KEEPER_RULES:
            merged["keeper_rule"] = current["keeper_rule"]
        own = set(db.scalars(select(models.Import.id).where(models.Import.review_id == review.id)))
        files = merged.get("file_priority") if isinstance(merged.get("file_priority"), list) else []
        merged["file_priority"] = list(dict.fromkeys(str(f) for f in files if str(f) in own))
        for key in ("dedup_auto_threshold", "dedup_review_threshold"):
            merged[key] = _threshold(merged.get(key), DEFAULT_SETTINGS[key])
        review.settings = merged
    if body.extraction_schema is not None:
        fields = [extraction_schema.normalise_field(f) for f in body.extraction_schema
                  if str(f.get("name") or f.get("label") or "").strip()]
        errors = extraction_schema.validate_schema(fields)
        if errors:
            raise HTTPException(422, "; ".join(errors))
        review.extraction_schema = fields
    log_activity(db, review.id, user.id, "review_updated")
    db.commit()
    return review_out(db, review, m.role, user=user)


@router.delete("/{review_id}", response_model=schemas.Ok)
def delete_review(access=Depends(ReviewAccess("owner")), db: DBSession = Depends(get_db)):
    review, _ = access
    review_id = review.id
    db.delete(review)
    db.commit()
    storage.delete_review_pdfs(review_id)      # the rows are gone: the full texts go too
    return schemas.Ok()


@router.get("/{review_id}/summary")
def summary(access=Depends(ReviewAccess("viewer")), user: models.User = Depends(current_user),
            db: DBSession = Depends(get_db)):
    review, _ = access
    return scr.summary(db, review, user)


@router.get("/{review_id}/keywords")
def keywords(import_id: str = "", access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    return scr.keyword_counts(db, review, import_id)


@router.get("/{review_id}/activity")
def activity(access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    return {"items": scr.activity(db, review.id), "throughput": scr.throughput(db, review.id)}


# ── Members ──────────────────────────────────────────────────────────────────────
@router.get("/{review_id}/members", response_model=list[schemas.MemberOut])
def members(access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    return _members(db, review.id)


@router.patch("/{review_id}/members/{user_id}", response_model=list[schemas.MemberOut])
def set_role(user_id: str, body: schemas.RoleIn, access=Depends(ReviewAccess("admin")),
             db: DBSession = Depends(get_db)):
    review, me = access
    if body.role not in ("admin", "reviewer", "viewer"):
        raise HTTPException(400, "role must be admin, reviewer or viewer")
    m = db.scalar(select(models.Membership).where(models.Membership.review_id == review.id,
                                                  models.Membership.user_id == user_id))
    if not m:
        raise HTTPException(404, "Member not found")
    if m.role == "owner":
        raise HTTPException(400, "The owner's role cannot be changed")
    m.role = body.role
    db.commit()
    return _members(db, review.id)


@router.delete("/{review_id}/members/{user_id}", response_model=list[schemas.MemberOut])
def remove_member(user_id: str, access=Depends(ReviewAccess("viewer")), user: models.User = Depends(current_user),
                  db: DBSession = Depends(get_db)):
    review, me = access
    if user_id != user.id and ROLE_RANK[me.role] < ROLE_RANK["admin"]:
        raise HTTPException(403, "Only admins remove other members")
    m = db.scalar(select(models.Membership).where(models.Membership.review_id == review.id,
                                                  models.Membership.user_id == user_id))
    if not m:
        raise HTTPException(404, "Member not found")
    if m.role == "owner":
        raise HTTPException(400, "The owner cannot leave the review; transfer it first")
    db.delete(m)
    db.commit()
    return _members(db, review.id)


# ── Invitations ──────────────────────────────────────────────────────────────────
def _invite_out(inv: models.Invitation, token: str | None = None, base: str = "") -> schemas.InvitationOut:
    s = get_settings()
    return schemas.InvitationOut(id=inv.id, email=inv.email, role=inv.role, created_at=inv.created_at,
                                 expires_at=inv.expires_at, accepted_at=inv.accepted_at,
                                 accept_url=f"{base or s.base_url}/invite/{token}" if token and s.debug else None)


@router.post("/{review_id}/invitations", response_model=schemas.InvitationOut, status_code=201)
def invite(body: schemas.InviteIn, request: Request, access=Depends(ReviewAccess("admin")),
           user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    review, _ = access
    email = body.email.lower().strip()
    existing = db.scalar(select(models.Membership).join(models.User).where(models.Membership.review_id == review.id,
                                                                            models.User.email == email))
    if existing:
        raise HTTPException(409, "This person is already a member")
    token = new_token()
    inv = models.Invitation(review_id=review.id, email=email, role=body.role, token_hash=token_hash(token),
                            invited_by=user.id, expires_at=expires_in(days=14))
    db.add(inv)
    log_activity(db, review.id, user.id, "invited", email=email, role=body.role)
    db.commit()
    base = public_base_url(request)
    url = f"{base}/invite/{token}"
    email_service.send_invitation(email, user.name or user.email, review.title, body.role, url, user.locale)
    return _invite_out(inv, token, base)


@router.get("/{review_id}/invitations", response_model=list[schemas.InvitationOut])
def invitations(access=Depends(ReviewAccess("admin")), db: DBSession = Depends(get_db)):
    review, _ = access
    rows = db.scalars(select(models.Invitation).where(models.Invitation.review_id == review.id,
                                                      models.Invitation.accepted_at.is_(None))
                      .order_by(models.Invitation.created_at.desc())).all()
    return [_invite_out(i) for i in rows]


@router.delete("/{review_id}/invitations/{inv_id}", response_model=schemas.Ok)
def revoke_invitation(inv_id: str, access=Depends(ReviewAccess("admin")), db: DBSession = Depends(get_db)):
    review, _ = access
    inv = db.get(models.Invitation, inv_id)
    if inv and inv.review_id == review.id:
        db.delete(inv)
        db.commit()
    return schemas.Ok()


@router.post("/invitations/accept", response_model=schemas.ReviewOut)
def accept_invitation(body: schemas.TokenIn, user: models.User = Depends(current_user),
                      db: DBSession = Depends(get_db)):
    inv = db.scalar(select(models.Invitation).where(models.Invitation.token_hash == token_hash(body.token)))
    if not inv or inv.accepted_at or inv.expires_at < models.now():
        raise HTTPException(400, "This invitation is invalid or has expired")
    review = db.get(models.Review, inv.review_id)
    m = db.scalar(select(models.Membership).where(models.Membership.review_id == review.id,
                                                  models.Membership.user_id == user.id))
    if not m:
        m = models.Membership(review_id=review.id, user_id=user.id, role=inv.role)
        db.add(m)
    inv.accepted_at = models.now()
    log_activity(db, review.id, user.id, "joined", role=inv.role)
    db.commit()
    return review_out(db, review, m.role, user=user)


@router.get("/invitations/{token}/preview")
def invitation_preview(token: str, db: DBSession = Depends(get_db)):
    inv = db.scalar(select(models.Invitation).where(models.Invitation.token_hash == token_hash(token)))
    if not inv or inv.accepted_at or inv.expires_at < models.now():
        raise HTTPException(400, "This invitation is invalid or has expired")
    review = db.get(models.Review, inv.review_id)
    inviter = db.get(models.User, inv.invited_by)
    return {"review_title": review.title, "role": inv.role, "email": inv.email,
            "inviter": (inviter.name or inviter.email) if inviter else ""}
