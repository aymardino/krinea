"""AI suggestions, data extraction and the job endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session as DBSession, defer

from krinea_api import models, schemas
from krinea_api.db import get_db
from krinea_api.errors import Refusal
from krinea_api.deps import ReviewAccess, current_user, log_activity
from krinea_api.routers.records import queue_records
from krinea_api.services import ai as ai_service
from krinea_api.services import extractions
from krinea_api.services import jobs as job_service
from krinea_api.services import screening as scr
from krinea_core import extraction_schema
from krinea_core import screening as core_screening

router = APIRouter(tags=["ai"])

# Most records one AI screening run takes: more than any review holds. A long run does not hold
# up other jobs, as it goes back in line every jobs.AI_CHUNK records.
AI_MAX_RUN = 20000


def _ai_targets(db: DBSession, review: models.Review, user: models.User,
                body: schemas.AIScreenIn) -> tuple[list[int], int]:
    """The records an AI screening run takes, in order (D-40), and how many were left out for
    want of a PDF. With `queue`: the list as the page shows it, whole and not only the part
    loaded there, from the record on screen and going round to the top, without the records the
    member decided or (unless `redo`) those with a suggestion. Otherwise the ids sent (records
    of the stage only), or every pending record without a suggestion. In full-text screening only
    the records with a PDF are taken (D-44)."""
    if body.stage not in ("ta", "ft"):
        raise HTTPException(400, "stage must be ta or ft")
    limit = max(1, min(body.limit, AI_MAX_RUN))
    have = set(db.scalars(select(models.AISuggestion.record_id).where(models.AISuggestion.review_id == review.id,
                                                                     models.AISuggestion.stage == body.stage)))
    if body.queue is not None:
        q = body.queue
        rows, c, st = queue_records(db, review, user.id, body.stage, q.view, q.search, "", q.label, q.import_id,
                                    "", "", q.kw, q.kw_mode, q.sort)
        ids = [r.id for r in rows]
        if body.start_id in ids:
            at = ids.index(body.start_id)
            ids = ids[at:] + ids[:at]
        mine = {rid for rid, decs in c["decisions"][st].items() if user.id in decs}
        skip = mine if body.redo else mine | have
        ids = [rid for rid in ids if rid not in skip]
    else:
        c = scr.compute(db, review)
        ids = body.record_ids
        if ids is None:
            status = c["ta_status"] if body.stage == "ta" else c["ft_status"]
            ids = [rid for rid in scr.pool_ids(c, body.stage) if rid not in have and status.get(rid) == "pending"]
        else:
            pool = set(scr.pool_ids(c, body.stage))
            ids = [rid for rid in ids if rid in pool]          # never another review's records
    no_pdf = 0
    if body.stage == "ft" and ids:
        with_pdf = set(db.scalars(select(models.Record.id).where(models.Record.review_id == review.id,
                                                                 models.Record.pdf_key != "")))
        kept = [rid for rid in ids if rid in with_pdf]
        no_pdf, ids = len(ids) - len(kept), kept
    return ids[:limit], no_pdf


@router.post("/reviews/{review_id}/ai/screen/preview")
def ai_screen_preview(body: schemas.AIScreenIn, access=Depends(ReviewAccess("reviewer")),
                      user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    """What a run with these settings would do: how many records of the list it could take
    (`available`), how many the next run takes (`next`), and in full-text screening how many
    have no PDF and are left out (`no_pdf`)."""
    review, _ = access
    ids, no_pdf = _ai_targets(db, review, user, body.model_copy(update={"limit": AI_MAX_RUN}))
    return {"available": len(ids), "next": min(len(ids), max(1, min(body.limit, AI_MAX_RUN))), "no_pdf": no_pdf}


@router.post("/reviews/{review_id}/ai/screen", response_model=schemas.JobOut)
def ai_screen(body: schemas.AIScreenIn, access=Depends(ReviewAccess("reviewer")),
              user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    review, _ = access
    ids, _no_pdf = _ai_targets(db, review, user, body)
    try:                                            # fail fast when no key is usable
        provider, _model = ai_service.provider_and_model(review, "screening", body.provider, body.model)
        ai_service.resolve_key(db, user, provider)
    except ai_service.AIUnavailable as e:
        raise Refusal(402, "ai_key_needed", str(e))
    # What the reviewer typed for this run (D-66) goes with its records only: the job and the
    # activity log keep it, the review does not.
    note = core_screening.run_instructions(body.instructions)
    log_activity(db, review.id, user.id, "ai_screen", n=len(ids), stage=body.stage,
                 **({"instructions": note} if note else {}))
    db.commit()
    return job_service.enqueue(db, "ai_screen", {"record_ids": ids, "stage": body.stage, "provider": body.provider,
                                                 "model": body.model, "instructions": note}, review.id, user.id)


@router.get("/reviews/{review_id}/ai/suggestions")
def suggestions(stage: str = "ta", access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    rows = db.scalars(select(models.AISuggestion).where(models.AISuggestion.review_id == review.id,
                                                        models.AISuggestion.stage == stage)).all()
    return [{"record_id": s.record_id, "decision": s.decision, "reason": s.reason, "rationale": s.rationale,
             "confidence": s.confidence, "model": s.model, "created_at": s.created_at} for s in rows]


# ── Extraction ───────────────────────────────────────────────────────────────────
def _names(db: DBSession, ids) -> dict[str, str]:
    ids = {i for i in ids if i}
    if not ids:
        return {}
    return {uid: name or email for uid, name, email in
            db.execute(select(models.User.id, models.User.name, models.User.email).where(models.User.id.in_(ids)))}


def _ex_out(ex: models.Extraction, fields: list[dict], files: list[str], work: models.ExtractionWork | None,
            names: dict[str, str], provider: str, with_text: bool = False, versions=()) -> schemas.ExtractionOut:
    """An extraction, checked against the fields that apply to its study: those of every study
    and those of the searches it belongs to (`files`, D-48). Its choice values are written as
    the options are, those saved in lower case before D-53 included. The checks are those of the
    values on screen: a correction under way (`pending`) over the verified ones. A study where
    the AI failed and nobody typed anything has nothing to check yet."""
    values = extraction_schema.canonical(fields, ex.values or {})
    pending = dict(work.pending or {}) if work and ex.status == "verified" else {}
    typed = sorted({*extractions.typed_fields(ex, fields), *pending})
    shown = {**values, **pending}
    empty = ex.status == "failed" and not any(str(v or "").strip() for v in shown.values())
    checks = {} if empty else extraction_schema.check(extraction_schema.fields_for(fields, files), shown,
                                                      ex.quotes or {}, typed)
    return schemas.ExtractionOut(
        record_id=ex.record_id, status=ex.status, model=ex.model, values=values, quotes=ex.quotes or {},
        ai_values=extraction_schema.canonical(fields, ex.ai_values or {}),
        text_extracted=(ex.text_extracted or "") if with_text else "", error=ex.error, created_at=ex.created_at,
        verified_at=ex.verified_at, verified_by=names.get(ex.verified_by or "", ""),
        flags={k: [c["severity"], extraction_schema.check_message(c)] for k, c in checks.items()}, checks=checks,
        version=work.version if work else 0, typed=typed, pending=pending,
        edited_at=work.edited_at if work else None, edited_by=names.get((work.edited_by if work else "") or "", ""),
        failure=extractions.failure_of(ex, work, provider),
        versions=[schemas.ExtractionVersionOut(id=v.id, status=v.status, saved_by=names.get(v.saved_by or "", ""),
                                               saved_at=v.saved_at, replaced_at=v.replaced_at) for v in versions])


def _one_out(db: DBSession, review: models.Review, ex: models.Extraction, with_text: bool = False) -> schemas.ExtractionOut:
    rec = db.get(models.Record, ex.record_id)
    work = db.get(models.ExtractionWork, ex.record_id)
    versions = db.scalars(select(models.ExtractionVersion).where(models.ExtractionVersion.record_id == ex.record_id)
                          .order_by(models.ExtractionVersion.id.desc())).all()
    names = _names(db, [ex.verified_by, work.edited_by if work else None, *(v.saved_by for v in versions)])
    return _ex_out(ex, extraction_schema.from_json(review.extraction_schema or []),
                   scr.record_files(db, review, rec) if rec is not None else [], work, names,
                   ai_service.provider_and_model(review, "extraction", None, None)[0], with_text, versions)


def _extraction(db: DBSession, review: models.Review, record_id: int) -> models.Extraction:
    ex = extractions.find(db, record_id)
    if ex is None or ex.review_id != review.id:
        raise Refusal(404, "extraction_missing", "No extraction for this record")
    return ex


def _typed_in(db: DBSession, review: models.Review, record_id: int, fields: list[dict], values: dict) -> dict[str, str]:
    """The values sent for a record of the review: those of the fields a person fills in, with
    the choices written as the options are."""
    rec = db.get(models.Record, record_id)
    if not rec or rec.review_id != review.id:
        raise Refusal(404, "record_missing", "Record not found")
    names = {f["name"] for f in fields if f["kind"] not in extraction_schema.AUTO_KINDS}   # Krinea fills those in
    return extraction_schema.canonical(fields, {k: ("" if v is None else str(v)) for k, v in values.items() if k in names})


def _same_version(db: DBSession, record_id: int, version: int | None) -> None:
    """Refuses to write over what somebody else, or the AI, changed since the form was read."""
    work = db.get(models.ExtractionWork, record_id)
    if version is not None and version != (work.version if work else 0):
        raise Refusal(409, "extraction_changed", "This extraction changed since it was read")


@router.post("/reviews/{review_id}/extraction/run", response_model=schemas.JobOut)
def run_extraction(body: schemas.ExtractionRunIn, access=Depends(ReviewAccess("reviewer")),
                   user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    """Drafts of the AI: for the studies given, or for every study with a PDF that has none yet or
    where the AI failed. Studies that a person verified, or whose draft holds values a person
    typed, are left alone unless `replace` says they were asked; when nothing else is left to do,
    the run is refused."""
    review, _ = access
    c = scr.compute(db, review)
    ids = body.record_ids
    if ids is None:
        have = set(db.scalars(select(models.Extraction.record_id).where(models.Extraction.review_id == review.id,
                                                                       models.Extraction.status != "failed")))
        with_pdf = set(db.scalars(select(models.Record.id).where(models.Record.review_id == review.id,
                                                                 models.Record.pdf_key != "")))
        ids = [rid for rid in c["extract_pool"] if rid in with_pdf and rid not in have]
    else:
        pool = set(c["extract_pool"])
        ids = [rid for rid in ids if rid in pool]          # never another review's records
        if ids and not body.replace:
            fields = extraction_schema.from_json(review.extraction_schema or [])
            theirs = {e.record_id for e in db.scalars(select(models.Extraction).options(defer(models.Extraction.text_extracted))
                                                      .where(models.Extraction.record_id.in_(ids)))
                      if extractions.is_somebodys(e, fields)}
            left = [rid for rid in ids if rid not in theirs]
            if not left:
                raise Refusal(409, "extraction_replaces", "These studies hold values that a person verified or typed; "
                              "send replace=true to put a new draft in their place", n=len(theirs))
            ids = left
    try:
        provider, _model = ai_service.provider_and_model(review, "extraction", body.provider, body.model)
        ai_service.resolve_key(db, user, provider)
    except ai_service.AIUnavailable as e:
        raise Refusal(402, "ai_key_needed", str(e))
    log_activity(db, review.id, user.id, "extraction_run", n=len(ids))
    db.commit()
    return job_service.enqueue(db, "extract", {"record_ids": ids, "provider": body.provider, "model": body.model},
                               review.id, user.id)


@router.get("/reviews/{review_id}/extraction", response_model=list[schemas.ExtractionOut])
def list_extractions(access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    fields = extraction_schema.from_json(review.extraction_schema or [])
    # Without the texts of the papers, which are long and which this list does not give (D-56).
    rows = db.scalars(select(models.Extraction).where(models.Extraction.review_id == review.id)
                      .options(defer(models.Extraction.text_extracted)).order_by(models.Extraction.record_id)).all()
    works = {w.record_id: w for w in db.scalars(select(models.ExtractionWork)
                                                .where(models.ExtractionWork.review_id == review.id))}
    names = _names(db, [*(e.verified_by for e in rows), *(w.edited_by for w in works.values())])
    files = scr.files_by_record(db, review)
    provider = ai_service.provider_and_model(review, "extraction", None, None)[0]
    return [_ex_out(e, fields, files.get(e.record_id, []), works.get(e.record_id), names, provider) for e in rows]


@router.get("/reviews/{review_id}/extraction/{record_id}", response_model=schemas.ExtractionOut)
def get_extraction(record_id: int, access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    return _one_out(db, review, _extraction(db, review, record_id), with_text=True)


@router.patch("/reviews/{review_id}/extraction/{record_id}", response_model=schemas.ExtractionOut)
def save_extraction(record_id: int, body: schemas.ExtractionSaveIn, access=Depends(ReviewAccess("reviewer")),
                    user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    """Saves the fields a person typed, and only those, without verifying anything: two people on
    the same study do not erase each other's fields. The answer is the extraction as it now is."""
    review, _ = access
    fields = extraction_schema.from_json(review.extraction_schema or [])
    values = _typed_in(db, review, record_id, fields, body.values)
    ex = extractions.save_typed(db, review, user, record_id, fields, values)
    return _one_out(db, review, ex)


@router.put("/reviews/{review_id}/extraction/{record_id}", response_model=schemas.ExtractionOut)
def verify_extraction(record_id: int, body: schemas.ExtractionVerifyIn, access=Depends(ReviewAccess("reviewer")),
                      user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    """The values of a study, all of them, as a person checked them. With `version`, the one the
    form was read at, it is refused when somebody else changed the study since."""
    review, _ = access
    fields = extraction_schema.from_json(review.extraction_schema or [])
    values = _typed_in(db, review, record_id, fields, body.values)
    _same_version(db, record_id, body.version)
    asked = {f["name"] for f in fields if f["kind"] not in extraction_schema.AUTO_KINDS}
    quotes = {k: str(v or "") for k, v in body.quotes.items() if k in asked}
    ex = extractions.verify(db, review, user, record_id, values, quotes, body.seconds)
    log_activity(db, review.id, user.id, "extraction_verified", record_id=record_id)
    db.commit()
    return _one_out(db, review, ex)


@router.delete("/reviews/{review_id}/extraction/{record_id}/pending", response_model=schemas.ExtractionOut)
def drop_correction(record_id: int, access=Depends(ReviewAccess("reviewer")), db: DBSession = Depends(get_db)):
    """Gives up what was typed over verified values and not verified yet."""
    review, _ = access
    ex = _extraction(db, review, record_id)
    extractions.drop_pending(db, ex)
    return _one_out(db, review, ex)


@router.post("/reviews/{review_id}/extraction/{record_id}/restore", response_model=schemas.ExtractionOut)
def restore_extraction(record_id: int, body: schemas.ExtractionRestoreIn, access=Depends(ReviewAccess("reviewer")),
                       db: DBSession = Depends(get_db)):
    """Goes back to values that a new draft or a correction replaced."""
    review, _ = access
    ex = _extraction(db, review, record_id)
    _same_version(db, record_id, body.version)
    kept = db.get(models.ExtractionVersion, body.version_id)
    if kept is None or kept.record_id != record_id:
        raise Refusal(404, "extraction_version_missing", "These values are no longer kept")
    extractions.restore(db, ex, kept)
    return _one_out(db, review, ex)


@router.delete("/reviews/{review_id}/extraction/{record_id}", response_model=schemas.Ok)
def delete_extraction(record_id: int, access=Depends(ReviewAccess("reviewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    ex = extractions.find(db, record_id)
    if ex is not None and ex.review_id == review.id:
        extractions.forget(db, ex)
    return schemas.Ok()


# ── Jobs ─────────────────────────────────────────────────────────────────────────
@router.get("/jobs/{job_id}", response_model=schemas.JobOut)
def get_job(job_id: str, user: models.User = Depends(current_user), db: DBSession = Depends(get_db)):
    job = db.get(models.Job, job_id)
    if not job:
        raise Refusal(404, "job_missing", "Job not found")
    if job.review_id:
        m = db.scalar(select(models.Membership).where(models.Membership.review_id == job.review_id,
                                                      models.Membership.user_id == user.id))
        if not m:
            raise Refusal(403, "not_your_job", "Not your job")
    return job


@router.get("/reviews/{review_id}/jobs", response_model=list[schemas.JobOut])
def review_jobs(access=Depends(ReviewAccess("viewer")), db: DBSession = Depends(get_db)):
    review, _ = access
    return db.scalars(select(models.Job).where(models.Job.review_id == review.id)
                      .order_by(models.Job.created_at.desc()).limit(20)).all()
