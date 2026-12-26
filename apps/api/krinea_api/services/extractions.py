"""The extraction of a study between the AI, which drafts it, and the people who type, correct
and verify it. Three rules hold here, whatever asks for the change:

- what a person typed is saved as a draft and never lost: a draft of the AI that ends after a
  person typed in a field leaves that field alone;
- verified values stay in place while they are being corrected (`pending`), and are only
  replaced when a person says so;
- values a person had verified or typed and that others replace are kept (`ExtractionVersion`),
  so that one can go back to them.
"""
from __future__ import annotations

import datetime as dt
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_core import extraction_schema, llm

log = logging.getLogger("krinea.extraction")

# What stops the AI on one study, besides the kinds of llm.error_kind: no key, no PDF, a PDF gone
# from storage, one that does not open, one without text (a scan), and an answer with holes.
KINDS = ("nokey", "key", "model", "quota", "credit", "network", "output", "nopdf", "pdflost", "unreadable", "scan",
         "incomplete", "other")


def stamp(at: dt.datetime) -> str:
    """A time as JSON keeps it, always as long: two of them compare as the times do."""
    return at.isoformat(timespec="microseconds")


def find(db: Session, record_id: int) -> models.Extraction | None:
    return db.scalar(select(models.Extraction).where(models.Extraction.record_id == record_id))


def work_of(db: Session, ex: models.Extraction) -> models.ExtractionWork:
    """The work that goes with an extraction; created on its first change."""
    w = db.get(models.ExtractionWork, ex.record_id)
    if w is None:
        w = models.ExtractionWork(record_id=ex.record_id, review_id=ex.review_id, version=0, edited={}, pending={}, failure={})
        db.add(w)
    return w


def typed_fields(ex: models.Extraction, fields: list[dict] | None = None) -> list[str]:
    """The fields whose value is a person's: not the one the AI wrote."""
    values, ai = ex.values or {}, ex.ai_values or {}
    if fields is not None:                           # a choice written another way is the same choice (D-53)
        values, ai = extraction_schema.canonical(fields, values), extraction_schema.canonical(fields, ai)
    return [k for k in {**ai, **values} if str(values.get(k) or "").strip() != str(ai.get(k) or "").strip()]


def is_somebodys(ex: models.Extraction | None, fields: list[dict] | None = None) -> bool:
    """Whether replacing these values would lose the work of a person."""
    return ex is not None and (ex.status == "verified" or bool(typed_fields(ex, fields)))


def _keep(db: Session, ex: models.Extraction, w: models.ExtractionWork) -> None:
    """Keeps values about to be replaced, when they are the work of a person."""
    if not is_somebodys(ex):
        return
    done = ex.status == "verified"
    db.add(models.ExtractionVersion(
        review_id=ex.review_id, record_id=ex.record_id, status=ex.status if done else "draft", model=ex.model,
        values=dict(ex.values or {}), quotes=dict(ex.quotes or {}), ai_values=dict(ex.ai_values or {}),
        pending=dict(w.pending or {}), saved_by=ex.verified_by if done else w.edited_by,
        saved_at=ex.verified_at if done else (w.edited_at or ex.created_at)))


def save_typed(db: Session, review: models.Review, user: models.User, record_id: int, fields: list[dict],
               values: dict) -> models.Extraction:
    """Saves what a person typed, field by field, without verifying anything. On a study not
    started, or where the AI failed, it starts a draft; over verified values it is kept beside
    them until they are verified again."""
    ex = find(db, record_id)
    if ex is None:
        ex = models.Extraction(review_id=review.id, record_id=record_id, model="manual", status="draft",
                               values={}, quotes={}, ai_values={}, created_at=models.now())
        db.add(ex)
    w = work_of(db, ex)
    if ex.status == "verified":
        verified = extraction_schema.canonical(fields, ex.values or {})
        w.pending = {k: v for k, v in {**(w.pending or {}), **values}.items() if v != str(verified.get(k) or "")}
    else:
        ex.values = {**(ex.values or {}), **values}
        if ex.status == "failed":                    # from here on, a draft filled in by hand
            ex.status, ex.error, w.failure = "draft", "", {}
    at = models.now()
    w.edited = {**(w.edited or {}), **{k: stamp(at) for k in values}}
    w.edited_by, w.edited_at, w.version = user.id, at, w.version + 1
    db.commit()
    return ex


def verify(db: Session, review: models.Review, user: models.User, record_id: int, values: dict, quotes: dict,
           seconds: float | None = None) -> models.Extraction:
    """Values a person has checked. Those of a former check, when they change, are kept."""
    ex = find(db, record_id)
    if ex is None:
        ex = models.Extraction(review_id=review.id, record_id=record_id, model="manual", ai_values={})
        db.add(ex)
    w = work_of(db, ex)
    w.pending = {}                                   # the correction under way is what is being verified
    if ex.status == "verified" and (ex.values or {}) != values:
        _keep(db, ex, w)
    ex.values, ex.quotes = values, quotes or (ex.quotes or {})
    ex.status, ex.error, ex.verified_at, ex.verified_by, ex.seconds = "verified", "", models.now(), user.id, seconds
    w.edited, w.failure, w.version = {}, {}, w.version + 1
    return ex


def drop_pending(db: Session, ex: models.Extraction) -> None:
    """Gives up a correction under way: the verified values were never touched."""
    w = work_of(db, ex)
    w.pending, w.edited, w.version = {}, {}, w.version + 1
    db.commit()


def restore(db: Session, ex: models.Extraction, kept: models.ExtractionVersion) -> None:
    """Goes back to values that were replaced; those they replace in turn are kept as well."""
    w = work_of(db, ex)
    _keep(db, ex, w)
    ex.status, ex.model = kept.status, kept.model
    ex.values, ex.quotes, ex.ai_values = dict(kept.values), dict(kept.quotes), dict(kept.ai_values)
    ex.verified_by, ex.verified_at = (kept.saved_by, kept.saved_at) if kept.status == "verified" else (None, None)
    ex.error, w.failure, w.edited, w.pending = "", {}, {}, dict(kept.pending or {})
    if kept.status != "verified":
        w.edited_by, w.edited_at = kept.saved_by, kept.saved_at
    w.version += 1
    db.delete(kept)
    db.commit()


def forget(db: Session, ex: models.Extraction) -> None:
    """Deletes an extraction; values that were a person's are kept."""
    w = work_of(db, ex)
    _keep(db, ex, w)
    db.delete(w)
    db.delete(ex)
    db.commit()


# ── What the AI writes ───────────────────────────────────────────────────────────
def settled_since(db: Session, record_id: int, asked_at: dt.datetime) -> bool:
    """Whether a person verified the study after the AI was asked for it: it is then left alone,
    as nobody was asked whether to replace those values."""
    ex = find(db, record_id)
    if ex is None:
        return False
    db.refresh(ex)
    return ex.status == "verified" and ex.verified_at is not None and ex.verified_at > asked_at


def save_draft(db: Session, review: models.Review, record_id: int, draft, asked_at: dt.datetime) -> bool:
    """Writes a draft of the AI (`ai.Draft`). Read again just before, as minutes may have passed
    since the AI was asked: a study verified meanwhile is left alone (False), and a field typed
    meanwhile keeps what the person typed."""
    if settled_since(db, record_id, asked_at):
        return False
    ex = find(db, record_id)
    if ex is None:
        ex = models.Extraction(review_id=review.id, record_id=record_id, values={}, quotes={}, ai_values={})
        db.add(ex)
    w = work_of(db, ex)
    db.flush()
    db.refresh(w)
    _keep(db, ex, w)
    since = stamp(asked_at)
    typed = {k: at for k, at in (w.edited or {}).items() if at >= since}
    theirs = {**(ex.values or {}), **(w.pending or {})}
    ex.values = {**draft.values, **{k: theirs[k] for k in typed if k in theirs}}
    ex.quotes, ex.ai_values, ex.text_extracted = draft.quotes, dict(draft.values), draft.text
    ex.model, ex.status, ex.error, ex.created_at = draft.model, "draft", "", models.now()
    ex.verified_by = ex.verified_at = None
    w.edited, w.pending, w.failure, w.version = typed, {}, {}, w.version + 1
    if draft.missing:
        # An answer cut off by the output limit loses its last fields: say so rather than leave
        # them empty as if the text said nothing.
        n, of = len(draft.missing), draft.asked
        ex.error = (f"The AI did not answer {n} of the {of} fields ({', '.join(draft.missing[:5])}"
                    f"{', ...' if n > 5 else ''}); its answer may have been cut off: extract again")
        w.failure = {"kind": "incomplete", "detail": "", "provider": draft.provider, "model": draft.model,
                     "at": stamp(models.now()), "fields": draft.missing, "of": of}
    db.commit()
    return True


def save_failure(db: Session, review: models.Review, record_id: int, kind: str, detail: str, provider: str,
                 model: str) -> None:
    """Why the AI could not draft a study. One that has values keeps them and its status: only a
    study with nothing to show is marked as failed."""
    log.warning("extraction of record %s failed (%s, %s/%s): %s", record_id, kind, provider, model, detail)
    ex = find(db, record_id)
    if ex is None:
        ex = models.Extraction(review_id=review.id, record_id=record_id, values={}, quotes={}, ai_values={})
        db.add(ex)
        ex.status = "failed"
    else:
        db.refresh(ex)
    if ex.status != "verified" and not any(str(v or "").strip() for v in (ex.values or {}).values()):
        ex.status, ex.error, ex.model, ex.created_at = "failed", detail, model, models.now()
    w = work_of(db, ex)
    w.failure = {"kind": kind, "detail": detail[:2000], "provider": provider, "model": model, "at": stamp(models.now())}
    w.version += 1
    db.commit()


# ── What the pages read ──────────────────────────────────────────────────────────
def _kind_of(error: str) -> str:
    """The kind of a failure stored as text only, before kinds were kept."""
    low = error.lower()
    for sign, kind in (("the ai did not answer", "incomplete"), ("aiunavailable", "nokey"), ("no longer stored", "pdflost"),
                       ("no pdf on file", "nopdf"), ("too short", "scan"), ("filedataerror", "unreadable")):
        if sign in low:
            return kind
    return llm.error_kind(RuntimeError(error))


def failure_of(ex: models.Extraction, w: models.ExtractionWork | None, provider: str) -> dict | None:
    """The last failure of the AI on a study, or None. `provider` is the one of the review, for
    the failures that did not keep theirs."""
    if w is not None and w.failure:
        return dict(w.failure)
    if ex.error and ex.status != "verified":
        return {"kind": _kind_of(ex.error), "detail": ex.error, "provider": provider, "model": ex.model}
    return None
