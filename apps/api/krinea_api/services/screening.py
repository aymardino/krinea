"""Screening status, summaries and keyword counts for a review."""
from __future__ import annotations

import datetime as dt
import re
import threading
import time
from collections import OrderedDict, defaultdict
from collections.abc import Iterable, Iterator

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.deps import ROLE_RANK
from krinea_api.services import progress
from krinea_core import screening as core

STAGES = ("ta", "ft")


def is_blind(review: models.Review, role: str) -> bool:
    """Whether a member with this role sees only their own decisions: every role below admin,
    in a blind review."""
    return bool((review.settings or {}).get("blind", True)) and ROLE_RANK[role] < ROLE_RANK["admin"]


def sight(review: models.Review, role: str) -> str:
    """Whose decisions a member with this role sees. In a blind review, "own" below admin: their
    own and nothing else, not even that a colleague disagrees; "after" for the admins, who
    settle the disagreements: the others' once they have decided themselves, or once the record
    has all the decisions it needs. "all" when the review is not blind."""
    if not (review.settings or {}).get("blind", True):
        return "all"
    return "own" if is_blind(review, role) else "after"


def labels_of(text: str) -> set[str]:
    """The labels of a record, lower-cased ("SQ1; costs" gives {"sq1", "costs"})."""
    return {x.strip().lower() for x in re.split(r"[;,]", text or "") if x.strip()}


def required_reviewers(review: models.Review) -> int:
    try:
        return max(1, int((review.settings or {}).get("required_reviewers", 1)))
    except (TypeError, ValueError):
        return 1


def decisions_by_record(db: Session, review_id: str, record_id: int | None = None,
                        ) -> dict[str, dict[int, dict[str, models.Decision]]]:
    """{stage: {record_id: {reviewer: decision}}} for the whole review, or for one of its
    records. Each decision is a row with the columns read from it (stage, reviewer, decision,
    reason, note, seconds, date), much lighter than a mapped object: the whole review is read
    at nearly every request (D-56)."""
    out: dict[str, dict[int, dict[str, models.Decision]]] = {s: defaultdict(dict) for s in STAGES}
    D = models.Decision
    q = select(D.record_id, D.stage, D.reviewer, D.user_id, D.decision, D.reason, D.note,
               D.seconds, D.decided_at).where(D.review_id == review_id)
    for d in db.execute(q if record_id is None else q.where(D.record_id == record_id)):
        out[d.stage][d.record_id][d.reviewer] = d
    return out


def status_of(decs: dict[str, models.Decision], required: int) -> str:
    return core.consensus({k: v.decision for k, v in decs.items()}, required)


def unique_ids(db: Session, review_id: str) -> list[int]:
    return list(db.scalars(select(models.Record.id).where(models.Record.review_id == review_id,
                                                           models.Record.is_duplicate.is_(False))
                           .order_by(models.Record.id)))


def compute(db: Session, review: models.Review, only: models.Record | None = None) -> dict:
    """Everything the screening views need, computed once:
    pools, statuses per stage, decisions, per-record reasons.

    With `only`, the same for that record alone, read from its own decisions: what an answer
    about one record needs (a decision made, a PDF added), without reading the whole review
    each time. The status of a record depends on its own decisions and on nothing else."""
    required = required_reviewers(review)
    if only is not None:
        decs = decisions_by_record(db, review.id, only.id)
        ids = [] if only.is_duplicate else [only.id]
    else:
        decs = decisions_by_record(db, review.id)
        ids = unique_ids(db, review.id)
    ta_status = {rid: status_of(decs["ta"].get(rid, {}), required) for rid in ids}
    ft_pool = [rid for rid in ids if ta_status[rid] == "include"]
    ft_status = {rid: status_of(decs["ft"].get(rid, {}), required) for rid in ft_pool}
    extract_pool = [rid for rid in ft_pool if ft_status[rid] == "include"]
    return {"required": required, "decisions": decs, "unique_ids": ids, "ta_status": ta_status,
            "ft_pool": ft_pool, "ft_status": ft_status, "extract_pool": extract_pool}


def pool_ids(computed: dict, stage: str) -> list[int]:
    return {"ta": computed["unique_ids"], "ft": computed["ft_pool"], "extract": computed["extract_pool"]}[stage]


def first_reason(decs: dict[str, models.Decision]) -> str:
    if "consensus" in decs and decs["consensus"].reason:
        return decs["consensus"].reason
    for d in decs.values():
        if d.decision == "exclude" and d.reason:
            return d.reason
    return ""


def summary(db: Session, review: models.Review, user: models.User | None) -> dict:
    c = compute(db, review)
    total = db.scalar(select(func.count(models.Record.id)).where(models.Record.review_id == review.id)) or 0
    n_unique = len(c["unique_ids"])
    out = {"records": int(total), "duplicates": int(total - n_unique), "unique": n_unique,
           "required_reviewers": c["required"], "stages": {}}
    members = {m.user_id: m for m in db.scalars(select(models.Membership).where(models.Membership.review_id == review.id))}
    users = {u.id: u for u in db.scalars(select(models.User).where(models.User.id.in_(list(members))))} if members else {}
    # Reports flagged not retrievable are not assessed (PRISMA counts them apart): they leave
    # the full-text pool, its progress and what is left to screen (D-46).
    not_retrieved = set(db.scalars(select(models.Record.id).where(models.Record.review_id == review.id,
                                                                  models.Record.pdf_status == "not_retrieved")))
    # A blind reviewer is not told how many conflicts there are either: the number going up just
    # after a decision of theirs would say what the other one was. They count as pending.
    own_only = user is not None and user.id in members and sight(review, members[user.id].role) == "own"
    for stage in STAGES:
        pool = pool_ids(c, stage)
        if stage == "ft":
            pool = [rid for rid in pool if rid not in not_retrieved]
        status = c["ta_status"] if stage == "ta" else c["ft_status"]
        counts = defaultdict(int)
        for rid in pool:
            counts["pending" if own_only and status[rid] == "conflict" else status[rid]] += 1
        per_reviewer = defaultdict(lambda: {"include": 0, "maybe": 0, "exclude": 0, "seconds": 0.0})
        for rid in pool:
            for reviewer, d in c["decisions"][stage].get(rid, {}).items():
                if reviewer == "consensus":
                    continue
                per_reviewer[reviewer][d.decision] += 1
                per_reviewer[reviewer]["seconds"] += float(d.seconds or 0)
        reviewers = []
        for uid, m in members.items():
            r = per_reviewer.get(uid, {"include": 0, "maybe": 0, "exclude": 0, "seconds": 0.0})
            done = r["include"] + r["maybe"] + r["exclude"]
            reviewers.append({"user_id": uid, "name": users[uid].name if uid in users else "",
                              "email": users[uid].email if uid in users else "", "role": m.role,
                              "done": done, "left": max(0, len(pool) - done), "seconds": round(r["seconds"]),
                              **{k: r[k] for k in ("include", "maybe", "exclude")}})
        # What a consensus has settled needs nobody's decision any more.
        spared = sum(1 for rid in pool if "consensus" in (d := c["decisions"][stage].get(rid, {}))
                     and user is not None and user.id not in d)
        mine = per_reviewer.get(user.id) if user else None
        my_done = (mine["include"] + mine["maybe"] + mine["exclude"]) if mine else 0
        out["stages"][stage] = {
            "pool": len(pool), **{k: counts.get(k, 0) for k in ("pending", "include", "maybe", "exclude", "conflict")},
            "my_done": my_done, "my_left": max(0, len(pool) - my_done - spared),
            "my_seconds": round(mine["seconds"]) if mine else 0, "reviewers": reviewers,
            "not_retrieved": sum(1 for rid in pool_ids(c, stage) if rid in not_retrieved) if stage == "ft" else 0,
        }
    ex = db.execute(select(models.Extraction.status, func.count()).where(models.Extraction.review_id == review.id)
                    .group_by(models.Extraction.status)).all()
    out["extraction"] = {"pool": len(c["extract_pool"]), **{s: int(n) for s, n in ex}}
    out["pdfs"] = {
        "available": int(db.scalar(select(func.count()).where(models.Record.review_id == review.id,
                                                               models.Record.pdf_status == "available")) or 0),
        "not_retrieved": int(db.scalar(select(func.count()).where(models.Record.review_id == review.id,
                                                                   models.Record.pdf_status == "not_retrieved")) or 0),
    }
    return progress.complete(db, review, user, c, not_retrieved, out)


def _kw_regex(kw: str) -> re.Pattern:
    parts = [re.escape(p) for p in kw.split("*")]
    body = r"\w*".join(parts)
    return re.compile((rf"\b{body}\b" if not kw.endswith("*") else rf"\b{body}"), re.I)


# Counting the keywords of a review means testing each one on every record: 60 keywords on
# 10,000 records are 600,000 searches, and `_kw_regex` reads a whole abstract for each. Most
# of them are spared: a record that does not hold the plain text of a keyword cannot mention
# it, and looking for plain text in a lower-cased copy of the record is far quicker. What is
# left is decided by a pattern that says the same as `_kw_regex`, written so that the engine
# jumps to the plain text instead of trying every position.
#
# Lower-casing is safe for that on nearly every text: it keeps the length of a text and what
# counts as a word character, and an ASCII letter matches the same characters either way.
# The exceptions are the three characters below (İ and ı match "i" when case is ignored, ſ
# matches "s", and str.lower() does not turn them into those letters): a text that holds one
# is tested with `_kw_regex` alone. tests/test_keyword_counts.py checks all of this against
# every character.
_NO_SHORTCUT = ("\u0130", "\u0131", "\u017f")


def _kw_plain(kw: str) -> str:
    """The longest run of ASCII characters of a keyword, wildcards aside, lower-cased ("" if
    it has none): text a record must hold to mention the keyword."""
    runs = [run for part in kw.split("*") for run in re.findall(r"[\x00-\x7f]+", part)]
    return max(runs, key=len, default="").lower()


def _kw_lower_regex(kw: str) -> re.Pattern | None:
    """For a keyword written in ASCII, the pattern that finds it in a lower-cased text
    exactly where `_kw_regex` finds it in the text itself; None for any other keyword, which
    keeps `_kw_regex`. The pattern starts with the plain text of the keyword and then looks
    back for the word boundary (`foo(?<=\\bfoo)` says what `\\bfoo` says)."""
    if not kw.isascii():
        return None
    first, *rest = (re.escape(p) for p in kw.lower().split("*"))
    head = rf"{first}(?<=\b{first})" if first else r"\b"
    body = head + "".join(rf"\w*{p}" for p in rest)
    return re.compile(body if kw.endswith("*") else rf"{body}\b")


def found_in_import(review_id: str, import_id: str):
    """Records found by a search (an imported file): its own records, and the records its
    duplicates were merged into."""
    merged_into = (select(models.Record.duplicate_of)
                   .where(models.Record.review_id == review_id, models.Record.import_id == import_id,
                          models.Record.is_duplicate.is_(True), models.Record.duplicate_of.is_not(None)))
    return or_(models.Record.import_id == import_id, models.Record.id.in_(merged_into))


def by_kept_file(review: models.Review) -> bool:
    """Whether each record belongs to one file only, that of the copy kept among duplicates:
    when the review keeps duplicates by file order (one file per search; D-42)."""
    return (review.settings or {}).get("keeper_rule") == "file"


def in_file(review: models.Review, import_id: str):
    """The records that count for an imported file: those kept from it when the review keeps
    duplicates by file order, else every record the file found, merged duplicates included."""
    if by_kept_file(review):
        return models.Record.import_id == import_id
    return found_in_import(review.id, import_id)


def in_files(review: models.Review, import_ids: list[str]):
    """The records that count for any of these imported files (`in_file`)."""
    return or_(*(in_file(review, f) for f in import_ids))


def record_files(db: Session, review: models.Review, record: models.Record) -> list[str]:
    """The searches (imported files) a record belongs to: the file of the copy kept under the
    file order (D-42), else every file that found it, merged duplicates included."""
    files = [record.import_id] if record.import_id else []
    if not by_kept_file(review):
        files += list(db.scalars(select(models.Record.import_id).where(
            models.Record.review_id == review.id, models.Record.is_duplicate.is_(True),
            models.Record.duplicate_of == record.id, models.Record.import_id.is_not(None))))
    return list(dict.fromkeys(files))


def files_by_record(db: Session, review: models.Review) -> dict[int, list[str]]:
    """`record_files` for every record of the review, in one query."""
    kept_only = by_kept_file(review)
    out: dict[int, list[str]] = defaultdict(list)
    rows = db.execute(select(models.Record.id, models.Record.import_id, models.Record.is_duplicate,
                             models.Record.duplicate_of).where(models.Record.review_id == review.id)).all()
    for rid, imp, dup, keeper in sorted(rows, key=lambda row: bool(row[2])):      # kept copies first
        target = (None if kept_only or keeper is None else keeper) if dup else rid
        if imp and target is not None and imp not in out[target]:
            out[target].append(imp)
    return out


def search_keywords(review: models.Review) -> dict[str, dict[str, list[str]]]:
    """Highlight keywords that belong to one search (imported file), by import id."""
    raw = (review.criteria or {}).get("search_keywords") or {}
    return {str(k): {"include": list(v.get("include") or []), "exclude": list(v.get("exclude") or [])}
            for k, v in raw.items() if isinstance(v, dict)}


def keyword_filter(kws: list[str], mode: str = "all"):
    """A test on a record: does its title, abstract or keywords mention all of `kws` (or at
    least one, with mode "any")? Keywords match as they are counted: whole words, * as a
    wildcard, so a keyword shown with 90 records filters those 90."""
    rxs = [_kw_regex(k) for k in core.parse_keywords(kws)]
    test = any if mode == "any" else all

    def match(rec: models.Record) -> bool:
        text = f"{rec.title or ''}\n{rec.abstract or ''}\n{rec.keywords or ''}"
        return test(rx.search(text) for rx in rxs)
    return match


def _counts(texts: Iterable[str], kws: list[str]) -> list[dict]:
    """How many of `texts` mention each keyword, in one pass over them: what `_kw_regex`
    would count, reached by the shortcut described above it."""
    tests = [(_kw_plain(kw), _kw_lower_regex(kw), _kw_regex(kw)) for kw in kws]
    n = [0] * len(kws)
    for t in texts:
        if any(ch in t for ch in _NO_SHORTCUT):
            for i, (_, _, rx) in enumerate(tests):
                if rx.search(t):
                    n[i] += 1
            continue
        low = t.lower()
        for i, (plain, rx_low, rx) in enumerate(tests):
            if plain in low and (rx_low.search(low) if rx_low else rx.search(t)):
                n[i] += 1
    return [{"keyword": kw, "n": k} for kw, k in zip(kws, n)]


def _texts(db: Session, q) -> Iterator[str]:
    """The title, abstract and keywords of each record of `q`, read in batches."""
    for t, a, k in db.execute(q.execution_options(yield_per=2000)):
        yield f"{t or ''}\n{a or ''}\n{k or ''}"


# The counts are kept between requests, in this process: the screening pages ask for them at
# every visit, and they only change with the records or with the keywords. Each entry holds
# the counts of one set of records (the unique records of a review, or those of one of its
# searches) with a stamp of that set; a keyword added later is the only one counted.
_KEPT: OrderedDict[tuple[str, str], tuple[tuple, float, dict[str, int]]] = OrderedDict()
_KEPT_LOCK = threading.Lock()
_KEPT_BUSY: defaultdict[tuple[str, str], threading.Lock] = defaultdict(threading.Lock)
_KEPT_MAX = 200             # sets of records, the least recently asked for dropped first
_KEPT_SECONDS = 3600        # a safety net: a stamp cannot see an edit that keeps every length
_KEPT_DROPS = 0             # times counts were dropped: a count begun before a drop is not kept


def _stamp(db: Session, where: list) -> tuple:
    """What tells one state of a set of records from another, read in one light query: how
    many they are, which ones (the sum of their ids) and how long their texts are. Imports,
    deletions, merges of duplicates (which also fill the gaps of the record kept) and their
    restorations all change it, whichever process makes them."""
    R = models.Record
    length = sum(func.coalesce(func.length(col), 0) for col in (R.title, R.abstract, R.keywords))
    return tuple(db.execute(select(func.count(R.id), func.coalesce(func.sum(R.id), 0),
                                   func.coalesce(func.sum(length), 0)).where(*where)).one())


def _kept_counts(db: Session, key: tuple[str, str], where: list, kws: list[str]) -> list[dict]:
    """`_counts` of `kws` over the records of `where`, from the counts kept under `key` when
    those records are as they were; only the keywords not counted yet are counted. One count at
    a time for a set of records: a request that comes during a count waits for it and finds
    it kept, instead of counting the same thing beside it."""
    with _KEPT_LOCK:
        busy = _KEPT_BUSY[key]
    with busy:
        return _kept_counts_now(db, key, where, kws)


def _kept_counts_now(db: Session, key: tuple[str, str], where: list, kws: list[str]) -> list[dict]:
    stamp = _stamp(db, where)
    with _KEPT_LOCK:
        kept = _KEPT.get(key)
        fresh = bool(kept) and kept[0] == stamp and time.monotonic() - kept[1] < _KEPT_SECONDS
        known = dict(kept[2]) if fresh else {}
        since = kept[1] if fresh else time.monotonic()
        drops = _KEPT_DROPS
    missing = list(dict.fromkeys(kw for kw in kws if kw not in known))
    if missing:
        R = models.Record
        texts = _texts(db, select(R.title, R.abstract, R.keywords).where(*where))
        known.update((c["keyword"], c["n"]) for c in _counts(texts, missing))
    with _KEPT_LOCK:
        if drops == _KEPT_DROPS:
            _KEPT[key] = (stamp, since, {kw: known[kw] for kw in kws})
            _KEPT.move_to_end(key)
            while len(_KEPT) > _KEPT_MAX:
                _KEPT.popitem(last=False)
    return [{"keyword": kw, "n": known[kw]} for kw in kws]


def forget_keyword_counts(review_id: str) -> None:
    """Drops the counts kept for a review: for a change of its records that their stamp may
    not see (a title or an abstract edited to the same length)."""
    global _KEPT_DROPS
    with _KEPT_LOCK:
        _KEPT_DROPS += 1
        for key in [k for k in _KEPT if k[0] == review_id]:
            del _KEPT[key]


def keyword_counts(db: Session, review: models.Review, import_id: str = "") -> dict:
    """How many unique records mention each highlight keyword (title + abstract + keywords).
    With `import_id`, the keywords of that search are also counted, over its own records."""
    crit = core.criteria_with_defaults(review.criteria or {})
    inc = core.parse_keywords(crit["highlight_include"])
    exc = core.parse_keywords(crit["highlight_exclude"])
    own = search_keywords(review).get(import_id, {}) if import_id else {}
    s_inc, s_exc = core.parse_keywords(own.get("include") or []), core.parse_keywords(own.get("exclude") or [])
    out: dict = {"include": [], "exclude": []}
    unique = [models.Record.review_id == review.id, models.Record.is_duplicate.is_(False)]
    if inc or exc:
        counts = _kept_counts(db, (review.id, ""), unique, inc + exc)
        out = {"include": counts[:len(inc)], "exclude": counts[len(inc):]}
    if import_id:
        # The records of a search depend on how the review keeps its duplicates (D-42).
        key = (review.id, f"{import_id}:{int(by_kept_file(review))}")
        counts = (_kept_counts(db, key, unique + [in_file(review, import_id)], s_inc + s_exc)
                  if (s_inc or s_exc) else [])
        out["search"] = {"include": counts[:len(s_inc)], "exclude": counts[len(s_inc):]}
    return out


def activity(db: Session, review_id: str, limit: int = 30) -> list[dict]:
    rows = db.execute(select(models.ActivityLog, models.User.name, models.User.email)
                      .join(models.User, models.User.id == models.ActivityLog.user_id, isouter=True)
                      .where(models.ActivityLog.review_id == review_id)
                      .order_by(models.ActivityLog.created_at.desc()).limit(limit)).all()
    return [{"kind": a.kind, "detail": a.detail, "at": a.created_at.isoformat(), "user": name or email or ""}
            for a, name, email in rows]


def throughput(db: Session, review_id: str, days: int = 30) -> list[dict]:
    since = dt.datetime.now(dt.timezone.utc).replace(tzinfo=None) - dt.timedelta(days=days)
    rows = db.execute(select(models.Decision.decided_at, models.Decision.reviewer, models.Decision.stage)
                      .where(models.Decision.review_id == review_id, models.Decision.decided_at >= since)).all()
    per_day: dict[str, dict] = defaultdict(lambda: defaultdict(int))
    for at, reviewer, stage in rows:
        per_day[at.date().isoformat()][f"{stage}:{reviewer}"] += 1
    return [{"day": day, **dict(v)} for day, v in sorted(per_day.items())]
