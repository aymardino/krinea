"""Database-backed job queue (D-17). Long operations run in the worker: a process of its own
(`python -m krinea_api.worker`) or, with EMBEDDED_WORKER=1, a thread of the API (D-63). In
development and tests they run inline so nothing else is needed."""
from __future__ import annotations

import logging
import threading
import time
import traceback

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.config import get_settings
from krinea_api.db import session_factory
from krinea_api.services import maintenance

log = logging.getLogger("krinea.jobs")


def enqueue(db: Session, kind: str, payload: dict, review_id: str | None = None,
            user_id: str | None = None) -> models.Job:
    job = models.Job(kind=kind, payload=payload, review_id=review_id, user_id=user_id)
    db.add(job)
    db.commit()
    db.refresh(job)
    if get_settings().inline_jobs:
        run_job(job.id)
        db.refresh(job)
    return job


def _progress(db: Session, job: models.Job, done: int, total: int, result: dict | None = None) -> None:
    job.progress = round(done / total, 4) if total else 1.0
    if result is not None:
        job.result = result
    db.commit()


def _side_progress(db: Session, job: models.Job, every: float = 0.5):
    """Progress of a job whose work is one transaction (duplicate detection), written through a
    separate session so that nothing of the work is committed before all of it is. At most one
    write every `every` seconds. SQLite takes one writer at a time and would make that write
    wait for the whole transaction: there the job reports no intermediate step."""
    if db.get_bind().dialect.name == "sqlite":
        return None
    job_id, last = job.id, [float("-inf")]

    def report(share: float) -> None:
        now = time.monotonic()
        if now - last[0] < every:
            return
        last[0] = now
        side = session_factory()()
        try:
            side.execute(update(models.Job).where(models.Job.id == job_id)
                         .values(progress=round(max(0.0, min(share, 0.99)), 4)))
            side.commit()
        except Exception:                            # noqa: BLE001  (a progress bar is best effort)
            side.rollback()
        finally:
            side.close()
    return report


def _run_dedup(db: Session, job: models.Job) -> dict:
    from krinea_api.services import dedup
    review = db.get(models.Review, job.review_id)
    p = job.payload or {}
    return dedup.run(db, review, float(p.get("auto_threshold", 95)), float(p.get("review_threshold", 85)),
                     user_id=job.user_id, progress=_side_progress(db, job))


# Failures that every following record would hit as well: the run stops at the first one.
AI_FATAL = {"nokey", "key", "model", "credit", "quota"}
# Records an AI screening run handles per turn of the worker; a longer run goes back in line in
# between, so that the jobs queued meanwhile (anybody's) do not wait for its end (D-40).
AI_CHUNK = 50


class Requeue:
    """What a runner returns when it has done its share of a long job: the job goes back to the
    end of the queue with this result, and the runner takes it up from there next time."""

    def __init__(self, result: dict):
        self.result = result


def _screen_one(db: Session, review: models.Review, user: models.User, rec: models.Record, stage: str,
                provider: str, model: str, instructions: str = "") -> tuple[str, str] | None:
    """None once the suggestion is saved, else (kind, message) with kind as in
    `llm.error_kind`, or "nokey". A rate limit is waited out, three times at most, before it
    counts as a failure. The message never contains the key."""
    from krinea_api.services import ai
    from krinea_core import llm
    attempt = 0
    while True:
        try:
            ai.screen_record(db, review, user, rec, stage, provider, model, instructions)
            return None
        except ai.AIUnavailable as e:
            db.rollback()
            return "nokey", str(e)
        except ai.NoFullText as e:                   # left aside, the AI not asked
            db.rollback()
            return "notext", str(e)
        except Exception as e:                       # noqa: BLE001  (reported to the user)
            db.rollback()
            wait = llm.retry_after(e)
            if wait is None or attempt >= 3:
                message = f"{type(e).__name__}: {e}"
                try:
                    key, _source = ai.resolve_key(db, user, provider)
                    message = message.replace(key, "[key]") if key else message
                except ai.AIUnavailable:
                    pass
                return llm.error_kind(e), message
            attempt += 1
            time.sleep(wait)


def _run_ai_screen(db: Session, job: models.Job) -> dict | Requeue:
    """Suggestions for the job's records, in the order sent (the page sends the record on
    screen first), AI_CHUNK records per turn. A failure that every following record would hit
    too (key refused, model not available, quota, credit) stops the run at once, as do five
    failures in a row; the result says what happened (`error_kind`, `error`) and is kept up to
    date as the run goes, so the page can show each suggestion as it comes. `done` is where the
    next turn starts. In full-text screening, a record without readable full text is left aside
    (`skipped`): the AI is not asked, and the run goes on (D-44). `instructions` is what the
    reviewer typed for this run (D-66): sent with each of its records, and repeated in the
    result so the page can show it and offer it again."""
    from krinea_api.services import ai
    review = db.get(models.Review, job.review_id)
    user = db.get(models.User, job.user_id)
    p = job.payload or {}
    ids = list(p.get("record_ids") or [])
    stage = p.get("stage", "ta")
    note = str(p.get("instructions") or "")
    provider, model = ai.provider_and_model(review, "screening", p.get("provider"), p.get("model"))
    out = {"stage": stage, "provider": provider, "model": model, "instructions": note,
           "total": len(ids), "ok": 0, "failed": 0,
           "skipped": 0, "error_kind": "", "error": "", "errors": [], "stopped": False, "done": 0, "streak": 0}
    out.update({k: v for k, v in (job.result or {}).items()                 # a later turn of the run
                if k in ("ok", "failed", "skipped", "error_kind", "error", "errors", "done", "streak")})
    start = int(out["done"])
    for i in range(start, len(ids)):
        if i - start >= AI_CHUNK:
            return Requeue(out)
        rid = ids[i]
        rec = db.get(models.Record, rid)
        if rec and rec.review_id == job.review_id:
            failure = _screen_one(db, review, user, rec, stage, provider, model, note)
            if failure is None:
                out["ok"], out["streak"] = out["ok"] + 1, 0
            elif failure[0] == "notext":
                out["skipped"] += 1
            else:
                kind, message = failure
                out["failed"], out["streak"] = out["failed"] + 1, out["streak"] + 1
                out["error_kind"], out["error"] = kind, message[:800]
                out["errors"] = [*out["errors"], f"#{rid}: {message[:300]}"][-5:]
                out["stopped"] = kind in AI_FATAL or out["streak"] >= 5
        out["done"] = i + 1
        _progress(db, job, i + 1, len(ids), dict(out))
        if out["stopped"]:
            break
    return out


def _run_extract(db: Session, job: models.Job) -> dict:
    from krinea_api.services import ai
    review = db.get(models.Review, job.review_id)
    user = db.get(models.User, job.user_id)
    p = job.payload or {}
    ids = list(p.get("record_ids") or [])
    ok, failed = 0, 0
    for i, rid in enumerate(ids, 1):
        rec = db.get(models.Record, rid)
        if not rec or rec.review_id != job.review_id:
            continue
        ex = ai.extract_record(db, review, user, rec, p.get("provider"), p.get("model"))
        ok += ex.status == "draft"
        failed += ex.status == "failed"
        _progress(db, job, i, len(ids), {"ok": ok, "failed": failed})
    return {"ok": ok, "failed": failed, "total": len(ids)}


# Records an open-access run looks up per turn of the worker: a few seconds each, up to a minute
# or more when the sites are slow.
OPEN_ACCESS_CHUNK = 10


def _run_open_access(db: Session, job: models.Job) -> dict | Requeue:
    """Open-access PDFs for the job's records (D-88). The result counts them by outcome, and the
    PDFs added by version. Five lookups in a row without an answer from Unpaywall end the run:
    it is down, or turns the service away."""
    from krinea_api.services import open_access
    from krinea_core import unpaywall
    user = db.get(models.User, job.user_id)
    p = job.payload or {}
    ids = list(p.get("record_ids") or [])
    out = {"total": len(ids), "done": 0, "added": 0, "blocked": 0, "preprint": 0, "none": 0, "skipped": 0,
           "failed": 0, "versions": {}, "streak": 0, "error": "", "stopped": False, **(job.result or {})}
    start = int(out["done"])
    with open_access.browser() as get:
        for i in range(start, len(ids)):
            if i - start >= OPEN_ACCESS_CHUNK:
                return Requeue(out)
            try:
                outcome, version = open_access.look_up(db, ids[i], open_access.contact(user), get,
                                                       bool(p.get("preprints")))
                out[outcome], out["streak"] = out[outcome] + 1, 0
                if outcome == "added":
                    out["versions"] = {**out["versions"], version: out["versions"].get(version, 0) + 1}
            except unpaywall.LookupFailed as e:
                db.rollback()
                out["failed"], out["streak"], out["error"] = out["failed"] + 1, out["streak"] + 1, str(e)[:300]
                out["stopped"] = out["streak"] >= 5
            out["done"] = i + 1
            _progress(db, job, i + 1, len(ids), dict(out))
            if out["stopped"]:
                break
    return out


def _run_learn(db: Session, job: models.Job) -> dict:
    from krinea_api.services import learned
    return learned.run(db, job.review_id, job.user_id)


RUNNERS = {"dedup": _run_dedup, "ai_screen": _run_ai_screen, "extract": _run_extract, "learn": _run_learn,
           "open_access": _run_open_access}


def run_job(job_id: str) -> None:
    """Run a job, or its next turn when the job is long: a runner that answers Requeue puts it
    back at the end of the queue (created_at is the place in line), unless jobs run inline, where
    no worker would come back to it and the turns follow each other at once."""
    db: Session = session_factory()()
    try:
        job = db.get(models.Job, job_id)
        if not job or job.status not in ("queued", "running"):
            return
        job.status, job.started_at = "running", job.started_at or models.now()
        db.commit()
        try:
            result = RUNNERS[job.kind](db, job)
            while isinstance(result, Requeue) and get_settings().inline_jobs:
                job.result = result.result
                db.commit()
                result = RUNNERS[job.kind](db, job)
            if isinstance(result, Requeue):
                job.status, job.result, job.created_at = "queued", result.result, models.now()
                db.commit()
                return
            job.status, job.result, job.progress = "done", result, 1.0
        except Exception as e:                       # noqa: BLE001
            db.rollback()
            job = db.get(models.Job, job_id)
            job.status, job.error = "failed", f"{type(e).__name__}: {e}"
            log.error("job %s failed\n%s", job_id, traceback.format_exc())
        job.finished_at = models.now()
        db.commit()
    finally:
        db.close()


INTERRUPTED = "Interrupted: the worker restarted. Run it again."


def fail_interrupted(db: Session) -> int:
    """Jobs still marked running when no worker runs them (the worker was stopped by a deploy
    or a crash) would never end, and pages following them would wait forever: they are marked
    failed. Returns how many."""
    n = db.execute(update(models.Job).where(models.Job.status == "running")
                   .values(status="failed", error=INTERRUPTED, finished_at=models.now())).rowcount
    db.commit()
    return int(n or 0)


def claim_next(db: Session) -> str | None:
    """The id of the oldest queued job, marked running, or None when nothing waits. The claim
    is one UPDATE that wins only while the job is still queued: two loops alive at the same
    time (the instance a deploy replaces, or a worker service not yet stopped next to an
    embedded worker) never run the same job."""
    job_id = db.scalar(select(models.Job.id).where(models.Job.status == "queued")
                       .order_by(models.Job.created_at).limit(1))
    if job_id is None:
        return None
    won = db.execute(update(models.Job).where(models.Job.id == job_id, models.Job.status == "queued")
                     .values(status="running")).rowcount
    db.commit()
    return job_id if won else None


# After a failure to read the queue (the database restarting), the loop waits this long.
RETRY_SECONDS = 10.0


def worker_loop(poll_seconds: float = 2.0, sweep_after: float = 120.0, stop: threading.Event | None = None) -> None:
    """`python -m krinea_api.worker`, or a thread of the API (`start_embedded_worker`) — picks
    queued jobs one at a time and, at most once an hour, purges old sign-in tokens and expired
    sessions. There is a single worker (D-17): once it has been up for `sweep_after` seconds,
    long enough for the instance it replaced to be gone, the jobs that instance left running
    are marked failed (once, between two jobs). A queue that cannot be read is read again
    `RETRY_SECONDS` later: the loop does not end with a database that restarts. `stop` ends
    the loop between two jobs."""
    log.info("worker started")
    last_purge: float | None = None
    started, swept = time.monotonic(), False
    while not (stop is not None and stop.is_set()):
        pause = poll_seconds
        try:
            last_purge = maintenance.purge_if_due(last_purge)
            db: Session = session_factory()()
            try:
                if not swept and time.monotonic() - started >= sweep_after:
                    n = fail_interrupted(db)
                    swept = True
                    if n:
                        log.warning("%d interrupted job(s) marked failed", n)
                job_id = claim_next(db)
            finally:
                db.close()
            if job_id:
                run_job(job_id)
                pause = 0.0
        except Exception:                            # noqa: BLE001  (the queue outlives a database restart)
            log.error("worker: the queue could not be read, trying again\n%s", traceback.format_exc())
            pause = RETRY_SECONDS
        if pause:
            stop.wait(pause) if stop is not None else time.sleep(pause)


def mode() -> str:
    """Where jobs run: "inline" (inside the request that starts them), "embedded" (the worker
    loop in a thread of the API, D-63) or "worker" (a worker process of its own)."""
    s = get_settings()
    return "inline" if s.inline_jobs else "embedded" if s.embedded_worker else "worker"


_embedded: threading.Thread | None = None


def start_embedded_worker() -> bool:
    """Run the worker loop in a thread of this process, once (EMBEDDED_WORKER=1, D-63): the
    deployment then needs no worker service. The API must be a single process, as the worker
    is a single one (D-17). False when the loop already runs."""
    global _embedded
    if _embedded is not None and _embedded.is_alive():
        return False
    _embedded = threading.Thread(target=worker_loop, name="krinea-worker", daemon=True)
    _embedded.start()
    return True
