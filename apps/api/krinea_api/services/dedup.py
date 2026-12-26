"""Duplicate detection for a review, on top of krinea_core.dedup."""
from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy import case, delete, func, or_, select, update
from sqlalchemy.orm import Session, aliased

from krinea_api import models
from krinea_core import biblio, dedup as core

FIELDS = biblio.RECORD_FIELDS


def _import_sources(db: Session, review_id: str) -> dict[str, str]:
    """Source label given at import time, per import (empty when none was typed)."""
    return dict(db.execute(select(models.Import.id, models.Import.source_db)
                           .where(models.Import.review_id == review_id)).all())


def _record_dicts(db: Session, review_id: str) -> list[dict]:
    cols = [getattr(models.Record, f) for f in FIELDS]
    labels = _import_sources(db, review_id)
    rows = db.execute(select(models.Record.id, models.Record.import_id, *cols)
                      .where(models.Record.review_id == review_id).order_by(models.Record.id)).all()
    return [dict(zip(["id", "import_id"] + FIELDS, r)) | {"origin_source": labels.get(r[1]) or ""} for r in rows]


KEEPER_RULES = ("complete", "file", "database")


@dataclass(frozen=True)
class KeepRule:
    """How a review chooses the record to keep among duplicates: by imported file, by
    database, or (both empty) the most complete record."""
    files: tuple[str, ...] = ()
    databases: tuple[str, ...] = ()


def keeper_rule(settings: dict | None) -> str:
    """complete | file | database. A review that saved a source order before the rule existed
    keeps using it."""
    s = settings or {}
    if s.get("keeper_rule") in KEEPER_RULES:
        return s["keeper_rule"]
    return "database" if s.get("source_priority") else "complete"


def priority(review: models.Review) -> KeepRule:
    s = review.settings or {}
    rule = keeper_rule(s)
    if rule == "file":
        return KeepRule(files=tuple(str(f) for f in s.get("file_priority") or [] if str(f)))
    if rule == "database":
        return KeepRule(databases=tuple(str(x).strip() for x in s.get("source_priority") or [] if str(x).strip()))
    return KeepRule()


def _keep(records: list[dict], idxs, rule: KeepRule | None, decided=()) -> int:
    """The record to keep in a group. A review that keeps the most complete record keeps the one
    that already has decisions, if there is one: its gaps are filled from the others anyway, and
    decisions made on a record set aside no longer count. An order of files or of databases is
    the team's own choice and is followed as it is."""
    rule = rule or KeepRule()
    if not rule.files and not rule.databases:
        idxs = [i for i in idxs if records[i].get("id") in decided] or idxs
    return core.choose_keeper(records, idxs, list(rule.databases), list(rule.files))


def decided_records(db: Session, review_id: str) -> set[int]:
    """The records somebody has decided, at either stage."""
    return set(db.scalars(select(models.Decision.record_id).where(models.Decision.review_id == review_id).distinct()))


def _as_dicts(db: Session, *recs: models.Record) -> list[dict]:
    out = []
    for r in recs:
        imp = db.get(models.Import, r.import_id) if r.import_id else None
        out.append({f: getattr(r, f) for f in FIELDS} | {"id": r.id, "import_id": r.import_id,
                                                          "origin_source": imp.source_db if imp else ""})
    return out


def suggested_keep(db: Session, ra: models.Record, rb: models.Record, rule: KeepRule, decided=()) -> int:
    """Id of the record the review's rule would keep in a pair."""
    both = _as_dicts(db, ra, rb)
    return both[_keep(both, [0, 1], rule, decided)]["id"]


def pairs(review_id: str, status: str = "pending"):
    """The pairs of records that wait for an answer or, with another `status`, that got one:
    those whose two records are both in the review, neither of them set aside since."""
    a, b = aliased(models.Record), aliased(models.Record)
    return (select(models.DedupCandidate)
            .join(a, a.id == models.DedupCandidate.record_a).join(b, b.id == models.DedupCandidate.record_b)
            .where(models.DedupCandidate.review_id == review_id, models.DedupCandidate.status == status,
                   a.is_duplicate.is_(False), b.is_duplicate.is_(False)))


def state(db: Session, review_id: str) -> dict:
    """Where the review stands with its duplicates: the pairs to check, those answered
    "different", when the detection last ran, and how many records were imported since, which
    nothing has compared yet."""
    n = {status: int(db.scalar(select(func.count()).select_from(pairs(review_id, status).subquery())) or 0)
         for status in ("pending", "ignored")}
    last = db.scalar(select(func.max(models.ActivityLog.created_at)).where(
        models.ActivityLog.review_id == review_id, models.ActivityLog.kind == "dedup"))
    q = (select(func.count(models.Record.id)).join(models.Import, models.Import.id == models.Record.import_id)
         .where(models.Record.review_id == review_id))
    if last is not None:
        q = q.where(models.Import.created_at > last)
    return {"pairs": n["pending"], "different": n["ignored"], "last_run": last.isoformat() if last else None, "not_compared": int(db.scalar(q) or 0)}


def sources(db: Session, review_id: str) -> list[dict]:
    """Sources present in the review, with how many unique records carry each."""
    counts: dict[str, int] = {}
    names: dict[str, str] = {}
    for (src,) in db.execute(select(models.Record.source_db).where(models.Record.review_id == review_id,
                                                                    models.Record.is_duplicate.is_(False))):
        for s in str(src or "").split(";"):
            s = s.strip()
            if s:
                counts[s.lower()] = counts.get(s.lower(), 0) + 1
                names.setdefault(s.lower(), s)
    return [{"source": names[k], "n": n} for k, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))]


def own_source(source_db: str | None, import_label: str | None) -> str:
    """The source a record was imported with, from its list of sources and the label of its
    import: the one matching the label, otherwise the first listed (a kept record lists its own
    source first, then those of the duplicates merged into it)."""
    tokens = [s.strip() for s in str(source_db or "").split(";") if s.strip()]
    label = (import_label or "").strip().lower()
    return next((t for t in tokens if label and t.lower() == label), tokens[0] if tokens else "")


def records_by_source(db: Session, review_id: str, import_ids=None) -> list[tuple[str | None, str, int]]:
    """How many records each import brought from each database: (import, database, records), an
    empty database for those that name none. A record that absorbed duplicates counts for the
    source it had before (`record_originals`): the names it lists now are also theirs."""
    R, O = models.Record, models.RecordOriginal
    source = case((O.record_id.is_not(None), O.values["source_db"].as_string()), else_=R.source_db)
    q = (select(R.import_id, models.Import.source_db.label("label"), source.label("source"))
         .outerjoin(models.Import, models.Import.id == R.import_id).outerjoin(O, O.record_id == R.id)
         .where(R.review_id == review_id))
    if import_ids:
        q = q.where(R.import_id.in_(import_ids))
    r = q.subquery()
    return [(imp, own_source(src, label), int(n)) for imp, label, src, n in db.execute(
        select(r.c.import_id, r.c.label, r.c.source, func.count()).group_by(r.c.import_id, r.c.label, r.c.source))]


def _own_source(db: Session, rec: models.Record) -> str:
    imp = db.get(models.Import, rec.import_id) if rec.import_id else None
    return own_source(rec.source_db, imp.source_db if imp else "")


def _keep_original(db: Session, keeper_id: int) -> None:
    """Remembers a record's own values before a merge first fills its gaps."""
    if db.get(models.RecordOriginal, keeper_id) is not None:
        return
    row = db.execute(select(models.Record.review_id, *[getattr(models.Record, f) for f in FIELDS])
                     .where(models.Record.id == keeper_id)).first()
    if row:
        db.add(models.RecordOriginal(record_id=keeper_id, review_id=row[0], values=dict(zip(FIELDS, row[1:]))))
        db.flush()


def rebuild(db: Session, rec: models.Record) -> None:
    """A kept record, recomputed from its own values and the duplicates still merged into it;
    back to its own values when none is left. Records merged before originals were kept only
    get their list of sources put right."""
    orig = db.get(models.RecordOriginal, rec.id)
    dups = db.scalars(select(models.Record).where(models.Record.duplicate_of == rec.id)
                      .order_by(models.Record.id)).all()
    if orig is None:
        sources = [_own_source(db, rec)] + [s for d in dups for s in str(d.source_db or "").split(";")]
        rec.source_db = "; ".join(dict.fromkeys(s.strip() for s in sources if s.strip()))
        return
    values = dict(orig.values)
    if dups:
        group = [values] + [{f: getattr(d, f) for f in FIELDS} for d in dups]
        values = core.merge_records(group, 0, list(range(len(group))))
    else:
        db.delete(orig)
    for f in FIELDS:
        if f in values:
            setattr(rec, f, values[f])


@dataclass(frozen=True)
class HandMerge:
    """A pair somebody merged on the page of the duplicates, with the record kept today."""
    candidate: int
    a: int
    b: int
    kept: int
    score: float
    reason: str


def hand_merges(db: Session, review_id: str) -> list[HandMerge]:
    """The merges made by hand that still hold: those restored since are left out."""
    rows = db.scalars(select(models.DedupCandidate).where(models.DedupCandidate.review_id == review_id,
                                                          models.DedupCandidate.status == "merged")
                      .order_by(models.DedupCandidate.id)).all()
    if not rows:
        return []
    into = dict(db.execute(select(models.Record.id, models.Record.duplicate_of).where(
        models.Record.review_id == review_id, models.Record.is_duplicate.is_(True))).all())
    there = set(db.scalars(select(models.Record.id).where(models.Record.review_id == review_id)))

    def kept(rid: int) -> int:
        seen = set()
        while into.get(rid) and rid not in seen:
            seen.add(rid)
            rid = into[rid]
        return rid
    return [HandMerge(c.id, c.record_a, c.record_b, kept(c.record_a), c.score, c.reason) for c in rows
            if {c.record_a, c.record_b} <= there and kept(c.record_a) == kept(c.record_b)]


def reset(db: Session, review_id: str, progress: Callable[[float], None] | None = None, spare=()) -> int:
    """Forgets every merge of the review: duplicates come back, kept records get their own
    values back, pairs to check are cleared. Pairs answered "different" stay answered, and so do
    the merged ones whose candidate ids are in `spare`, which the caller merges again.
    Returns how many records came back. `progress` receives the share of kept records done."""
    keepers = set(db.scalars(select(models.Record.duplicate_of).where(
        models.Record.review_id == review_id, models.Record.is_duplicate.is_(True),
        models.Record.duplicate_of.is_not(None))))
    n = db.execute(update(models.Record).where(models.Record.review_id == review_id,
                                               models.Record.is_duplicate.is_(True))
                   .values(is_duplicate=False, duplicate_of=None, dup_score=None, dup_reason="")).rowcount
    db.execute(update(models.Record).where(models.Record.review_id == review_id)
               .values(duplicate_of=None, dup_score=None, dup_reason=""))
    db.flush()
    with_original = set(db.scalars(select(models.RecordOriginal.record_id)
                                   .where(models.RecordOriginal.review_id == review_id)))
    todo = keepers | with_original
    for k, rid in enumerate(todo, 1):
        rec = db.get(models.Record, rid)
        if rec is not None:
            rebuild(db, rec)
        if progress:
            progress(k / len(todo))
    db.execute(delete(models.DedupCandidate).where(models.DedupCandidate.review_id == review_id,
                                                   models.DedupCandidate.status != "ignored",
                                                   models.DedupCandidate.id.not_in(list(spare))))
    db.flush()
    return int(n or 0)


def mark(db: Session, keeper_id: int, dup_ids: list[int], score: float, reason: str,
         merged: dict | None = None) -> None:
    for d in dup_ids:
        if d == keeper_id:
            continue
        db.execute(update(models.Record).where(models.Record.id == d)
                   .values(is_duplicate=True, duplicate_of=keeper_id, dup_score=score, dup_reason=reason[:200]))
        db.execute(update(models.Record).where(models.Record.duplicate_of == d).values(duplicate_of=keeper_id))
    if merged:
        _keep_original(db, keeper_id)
        db.execute(update(models.Record).where(models.Record.id == keeper_id)
                   .values({f: merged[f] for f in FIELDS if f in merged}))


def run(db: Session, review: models.Review, auto_threshold: float = 95.0,
        review_threshold: float = 85.0, user_id: str | None = None,
        progress: Callable[[float], None] | None = None) -> dict:
    """Detects the review's duplicates again, in one transaction, and keeps what people answered:
    the pairs merged by hand are merged again, with the record they kept, and two records answered
    "different", or restored, are never put together. `progress`, when given, receives the share of
    the work done (0 to 1): undoing the previous merges, comparing titles, then writing the merges,
    the longest part when there are many duplicates."""
    step = progress or (lambda share: None)
    by_hand = hand_merges(db, review.id)
    decided = decided_records(db, review.id)
    counted = decided & set(db.scalars(select(models.Record.id).where(models.Record.review_id == review.id,
                                                                      models.Record.is_duplicate.is_(False))))
    reset(db, review.id, progress=lambda share: step(0.15 * share), spare=[m.candidate for m in by_hand])
    db.flush()
    records = _record_dicts(db, review.id)
    ids = [r["id"] for r in records]
    step(0.15)
    pairs = core.find_duplicates(records, auto_threshold, review_threshold,
                                 on_progress=lambda done, total: step(0.15 + 0.25 * done / max(total, 1)))
    at = {rid: i for i, rid in enumerate(ids)}
    certain = ([core.Pair(min(at[m.a], at[m.b]), max(at[m.a], at[m.b]), m.score, m.reason, True) for m in by_hand]
               + [p for p in pairs if p.certain])
    info = {(p.a, p.b): p for p in reversed(certain)}
    ignored = {(c.record_a, c.record_b) for c in db.scalars(
        select(models.DedupCandidate).where(models.DedupCandidate.review_id == review.id,
                                            models.DedupCandidate.status == "ignored"))}
    groups = core.cluster(certain, len(records), apart=[(at[a], at[b]) for a, b in ignored if a in at and b in at])
    chosen = {at[m.kept] for m in by_hand}
    prio = priority(review)
    removed = undecided = 0
    keeper_of: dict[int, int] = {}
    for k, g in enumerate(groups):
        step(0.4 + 0.55 * k / len(groups))
        keeper = _keep(records, [i for i in g if i in chosen] or g, prio, decided)
        keeper_of.update({i: keeper for i in g})
        # Studies whose decisions no longer count: they were made on a copy now set aside.
        undecided += ids[keeper] not in decided and any(ids[i] in counted for i in g)
        for i in g:
            if i == keeper:
                continue
            pr = info.get((min(i, keeper), max(i, keeper)))
            mark(db, ids[keeper], [ids[i]], pr.score if pr else 100.0, pr.reason if pr else "duplicate group")
            removed += 1
        mark(db, ids[keeper], [], 100.0, "", core.merge_records(records, keeper, g))
    possible = [p for p in pairs if not p.certain]
    # A near match of a record merged away is a near match of the record it was merged into:
    # the pair is asked about the kept record, once, with the best score found.
    best: dict[tuple[int, int], core.Pair] = {}
    for p in possible:
        a, b = keeper_of.get(p.a, p.a), keeper_of.get(p.b, p.b)
        if a == b:
            continue
        key = (min(ids[a], ids[b]), max(ids[a], ids[b]))
        if key not in best or p.score > best[key].score:
            best[key] = p
    step(0.95)
    n_possible = 0
    for (a, b), p in sorted(best.items()):
        if (a, b) in ignored:
            continue
        db.add(models.DedupCandidate(review_id=review.id, record_a=a, record_b=b, score=p.score, reason=p.reason[:200]))
        n_possible += 1
    db.add(models.ActivityLog(review_id=review.id, user_id=user_id, kind="dedup",
                              detail={"removed": removed, "groups": len(groups), "possible": n_possible}))
    db.commit()
    return {"records": len(records), "removed": removed, "groups": len(groups), "possible": n_possible,
            "by_hand": len(by_hand), "undecided": undecided}


def merge_candidate(db: Session, cand: models.DedupCandidate, keep_id: int | None = None,
                    prio: KeepRule | None = None) -> bool:
    """Merges a pair: `keep_id` (one of the two records) is kept when given, otherwise the
    review's rule chooses. The kept record's empty fields are filled from the other one.
    Returns whether `reopen_candidate` can take the merge back exactly: it cannot once the
    record set aside had duplicates of its own, or other pairs to check, which follow the
    record kept."""
    ra, rb = db.get(models.Record, cand.record_a), db.get(models.Record, cand.record_b)
    if not ra or not rb:
        cand.status = "ignored"
        db.commit()
        return False
    both = _as_dicts(db, ra, rb)
    keeper = ([r["id"] for r in both].index(keep_id) if keep_id in (ra.id, rb.id)
              else _keep(both, [0, 1], prio, decided_records(db, cand.review_id)))
    kept, gone = both[keeper]["id"], both[1 - keeper]["id"]
    followed = db.scalar(select(func.count(models.Record.id)).where(models.Record.duplicate_of == gone)) or 0
    merged = core.merge_records(both, keeper, [0, 1])
    mark(db, kept, [gone], cand.score, cand.reason, merged)
    cand.status = "merged"
    followed += _repoint(db, cand, gone=gone, kept=kept)
    db.commit()
    return not followed


def reopen_candidate(db: Session, cand: models.DedupCandidate) -> None:
    """Takes an answer back: the pair waits again, and the record set aside, if any, returns."""
    for rid, other in ((cand.record_a, cand.record_b), (cand.record_b, cand.record_a)):
        rec = db.get(models.Record, rid)
        if cand.status == "merged" and rec is not None and rec.is_duplicate and rec.duplicate_of == other:
            _bring_back(db, rec)
    cand.status = "pending"
    db.commit()


def _repoint(db: Session, done: models.DedupCandidate, gone: int, kept: int) -> int:
    """After `gone` is merged into `kept`, the pending pairs that involved `gone` concern
    `kept`: a third (fourth...) near match is then asked about the kept record. Returns how
    many pairs that was."""
    pending = db.scalars(select(models.DedupCandidate).where(
        models.DedupCandidate.review_id == done.review_id, models.DedupCandidate.status == "pending",
        models.DedupCandidate.id != done.id,
        or_(models.DedupCandidate.record_a == gone, models.DedupCandidate.record_b == gone))).all()
    for c in pending:
        other = c.record_b if c.record_a == gone else c.record_a
        a, b = min(kept, other), max(kept, other)
        existing = None if other == kept else db.scalar(select(models.DedupCandidate).where(
            models.DedupCandidate.record_a == a, models.DedupCandidate.record_b == b))
        if other == kept or existing is not None:
            if existing is not None and existing.status == "pending" and c.score > existing.score:
                existing.score, existing.reason = c.score, c.reason
            db.delete(c)                     # already asked, or already answered (an ignored pair stays ignored)
        else:
            c.record_a, c.record_b = a, b
        db.flush()
    return len(pending)


def ignore_candidate(db: Session, cand: models.DedupCandidate) -> None:
    cand.status = "ignored"
    db.commit()


def _bring_back(db: Session, record: models.Record) -> None:
    keeper_id = record.duplicate_of
    record.is_duplicate, record.duplicate_of, record.dup_score, record.dup_reason = False, None, None, ""
    db.flush()
    keeper = db.get(models.Record, keeper_id) if keeper_id else None
    if keeper is not None:
        rebuild(db, keeper)
    if db.get(models.RecordOriginal, record.id) is not None:     # it had been kept itself, earlier
        rebuild(db, record)


def restore(db: Session, record: models.Record) -> None:
    """Brings one duplicate back; the record it had been merged into is recomputed without it.
    The two then count as answered "different", so that the next detection does not merge them
    again."""
    keeper_id, score, reason = record.duplicate_of, record.dup_score, record.dup_reason
    _bring_back(db, record)
    if keeper_id and db.get(models.Record, keeper_id) is not None:
        a, b = min(record.id, keeper_id), max(record.id, keeper_id)
        cand = db.scalar(select(models.DedupCandidate).where(models.DedupCandidate.record_a == a,
                                                             models.DedupCandidate.record_b == b))
        if cand is None:
            db.add(models.DedupCandidate(review_id=record.review_id, record_a=a, record_b=b, score=score or 0,
                                         reason=reason or "", status="ignored"))
        else:
            cand.status = "ignored"
    db.commit()
