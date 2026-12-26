"""Importing search exports into a review."""
from __future__ import annotations

import logging
from collections import defaultdict

from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.services import storage
from krinea_core import biblio
from krinea_core.dedup import unique_sources

log = logging.getLogger("krinea.imports")

RECORD_FIELDS = biblio.RECORD_FIELDS
# Records written to the database at a time.
BATCH = 1000


def source_name(text: str) -> str:
    """The name of a database as it is stored: on one line, and without the ";" that separates
    the databases of a record."""
    return " ".join(text.replace(";", ",").split()).strip(" ,")[:120]


class ImportFailure(Exception):
    """A file that gave no record: nothing of it is kept. `code` has its sentence in the web app,
    as a refusal has (errors.py), with the `params` it needs; the message is in English."""

    def __init__(self, code: str, message: str, **params):
        super().__init__(message)
        self.failure = {"code": code, "params": params}


def import_file(db: Session, review: models.Review, user: models.User | None, filename: str,
                data, source_db: str = "") -> models.Import:
    """Imports an export, given as its bytes or as a binary file open on it. The records are
    read as the file streams and written BATCH at a time, all in one transaction: an export of
    20,000 records with their cited references never sits whole in memory (D-56). A file that
    cannot be read, or that holds no record, raises an ImportFailure and leaves nothing behind."""
    imp = models.Import(review_id=review.id, filename=filename[:300], format="", source_db=source_db[:120],
                        created_by=user.id if user else None)
    db.add(imp)
    db.flush()
    n, skipped, fmt, batch = 0, 0, "", []
    for r in _read(filename, data):
        fmt = fmt or r.get("_format", "")
        rec = biblio.normalise(r)
        if not rec["title"] and not rec["doi"]:
            skipped += 1
            continue
        if source_db and source_db.lower() not in {s.lower() for s in unique_sources([rec["source_db"]])}:
            rec["source_db"] = source_db
        batch.append({**{f: rec[f] for f in RECORD_FIELDS}, "review_id": review.id, "import_id": imp.id})
        if len(batch) == BATCH:
            db.execute(models.Record.__table__.insert(), batch)
            n, batch = n + len(batch), []
    if batch:
        db.execute(models.Record.__table__.insert(), batch)
        n += len(batch)
    if not n:
        if skipped:
            raise ImportFailure("import_no_titles", f"None of the {skipped} records has a title or a DOI", n=skipped)
        raise ImportFailure("import_empty", "No record was recognised in this file")
    imp.format = fmt
    imp.n_records, imp.n_skipped = n, skipped
    db.add(models.ActivityLog(review_id=review.id, user_id=user.id if user else None, kind="import",
                              detail={"filename": filename, "n": n, "format": fmt}))
    db.commit()
    db.refresh(imp)
    return imp


def _is_text(data) -> bool:
    """Whether a file can be a text export. A document, a PDF or an archive holds null bytes from
    its first lines; read as a table, its bytes would come out as the names of its columns."""
    head = data[:4096] if isinstance(data, bytes) else data.read(4096)
    if not isinstance(data, bytes):
        data.seek(0)
    return b"\0" not in head or head[:2] in (b"\xff\xfe", b"\xfe\xff")


def _read(filename: str, data):
    """The records of a file (biblio.iter_file), what goes wrong while reading it told apart."""
    if not filename.lower().endswith((".xlsx", ".xls")) and not _is_text(data):
        return
    try:
        yield from biblio.iter_file(filename, data)
    except biblio.NoTitleColumn as e:
        raise ImportFailure("import_no_column", str(e), columns=", ".join(c for c in e.columns if c.strip()) or "-") from e
    except Exception as e:                           # noqa: BLE001  (a parser fails in many ways)
        log.warning("import of a file refused: %s: %s", type(e).__name__, e)
        raise ImportFailure("import_unreadable", f"This file cannot be read ({type(e).__name__})") from e


def databases(db: Session, review_id: str) -> dict[str, dict]:
    """For each import, the databases its records come from, the most frequent first, and how many
    of its records name none: the name typed for the file, else what the file itself says (D-57)."""
    from krinea_api.services import dedup as dedup_service
    seen: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for import_id, source, n in dedup_service.records_by_source(db, review_id):
        seen[import_id][source] += n
    return {i: {"databases": sorted((s for s in c if s), key=lambda s: (-c[s], s)), "n_unnamed": c.get("", 0)}
            for i, c in seen.items() if i}


def rename_source(db: Session, review: models.Review, imp: models.Import, name: str) -> None:
    """Names the database of an import, or corrects it, on each record it brought: PRISMA counts
    them for it, and the records they were merged into list it in place of the former name."""
    from krinea_api.services import dedup as dedup_service
    before = imp.source_db
    records = db.scalars(select(models.Record).where(models.Record.import_id == imp.id)).all()
    originals = {o.record_id: o for o in db.scalars(select(models.RecordOriginal).join(
        models.Record, models.Record.id == models.RecordOriginal.record_id).where(models.Record.import_id == imp.id))}
    for r in records:
        original = originals.get(r.id)
        own = dedup_service.own_source(original.values.get("source_db") if original else r.source_db, before)

        def renamed(sources: str | None) -> str:
            return "; ".join([name, *(s for s in unique_sources([sources]) if s.lower() not in (own.lower(), name.lower()))])
        if original:
            original.values = {**original.values, "source_db": renamed(original.values.get("source_db"))}
        r.source_db = renamed(r.source_db)[:200]
    imp.source_db = name
    db.flush()
    for rid in {r.duplicate_of or r.id for r in records}:
        rec = db.get(models.Record, rid)
        if rec is not None and not rec.is_duplicate:
            dedup_service.rebuild(db, rec)
    db.flush()
    # The order of the databases follows a name that no record carries any more.
    order = [str(s) for s in (review.settings or {}).get("source_priority") or []]
    left = {s["source"].lower() for s in dedup_service.sources(db, review.id)}
    if before and before.lower() not in left and before.lower() in {s.lower() for s in order}:
        order = unique_sources(name if s.lower() == before.lower() else s for s in order)
        review.settings = {**review.settings, "source_priority": order}


def contents(db: Session, review: models.Review, imp: models.Import) -> dict:
    """What goes when the import is deleted: its records with the decisions made on them, by
    person, their PDFs and their extractions; and how many duplicates of other files, set aside
    for a record of this one, come back."""
    mine = select(models.Record.id).where(models.Record.import_id == imp.id, models.Record.review_id == review.id)
    D, R = models.Decision, models.Record

    def count(q) -> int:
        return int(db.scalar(q) or 0)
    by = db.execute(select(D.reviewer, models.User.name, models.User.email, func.count())
                    .outerjoin(models.User, models.User.id == D.reviewer)
                    .where(D.record_id.in_(mine)).group_by(D.reviewer, models.User.name, models.User.email)
                    .order_by(func.count().desc())).all()
    return {"records": count(select(func.count()).select_from(mine.subquery())),
            "decisions": sum(n for *_, n in by),
            "reviewers": [{"name": name or email or "", "n": n} for reviewer, name, email, n in by if reviewer != "consensus"],
            "consensus": sum(n for reviewer, *_, n in by if reviewer == "consensus"),
            "pdfs": count(select(func.count(R.id)).where(R.import_id == imp.id, R.pdf_key != "")),
            "extractions": count(select(func.count(models.Extraction.id)).where(models.Extraction.record_id.in_(mine))),
            "returning": count(select(func.count(R.id)).where(
                R.review_id == review.id, R.duplicate_of.in_(mine), R.is_duplicate.is_(True),
                R.import_id != imp.id))}


def delete_import(db: Session, review: models.Review, imp: models.Import) -> int:
    """Deletes the import, its records and their stored PDFs."""
    pdf_keys = db.scalars(select(models.Record.pdf_key).where(models.Record.import_id == imp.id,
                                                              models.Record.review_id == review.id,
                                                              models.Record.pdf_key != "")).all()
    from krinea_api.services import dedup as dedup_service
    # Records of other files that absorbed this file's duplicates are recomputed without them.
    absorbed_by = set(db.scalars(select(models.Record.duplicate_of).where(
        models.Record.import_id == imp.id, models.Record.review_id == review.id,
        models.Record.duplicate_of.is_not(None))))
    n = db.execute(delete(models.Record).where(models.Record.import_id == imp.id,
                                                models.Record.review_id == review.id)).rowcount
    # Duplicates whose keeper vanished become visible again
    keeper_ids = select(models.Record.id).where(models.Record.review_id == review.id)
    orphans = set(db.scalars(select(models.Record.id).where(models.Record.review_id == review.id,
                                                            models.Record.duplicate_of.is_not(None),
                                                            models.Record.duplicate_of.not_in(keeper_ids))))
    db.execute(update(models.Record).where(models.Record.id.in_(orphans))
               .values(is_duplicate=False, duplicate_of=None, dup_score=None, dup_reason=""))
    db.flush()
    for rid in absorbed_by | orphans:
        rec = db.get(models.Record, rid)
        if rec is not None:
            dedup_service.rebuild(db, rec)
    db.delete(imp)
    db.commit()
    storage.delete_pdfs(pdf_keys)
    return n
