"""PRISMA 2020 counts for a review."""
from __future__ import annotations

from collections import Counter, defaultdict

from sqlalchemy import select
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.services import dedup
from krinea_api.services import screening as scr
from krinea_core import prisma as core


def counts(db: Session, review: models.Review, import_ids: list[str] | None = None, role: str = "owner") -> dict:
    """The PRISMA 2020 counts of the review. With imported files given, those of their searches
    alone (D-57): the records they imported are identified, the unique records that count for
    them (`scr.in_file`) go to screening, and the difference is the duplicates removed.

    A box counts work that is done: the records screened are those included or excluded, the
    reports assessed those included or excluded on their full text. What is left has counts of
    its own (`ta_` and `ft_` pending, maybe, conflict), so that nothing leaves the sum: the
    diagram is provisional while one of them is not zero (`prisma.unsettled` in krinea_core).

    `role` is that of the person who reads: to a blind reviewer the conflicts count as pending, as
    in the summary of the review (`screening.sight`, D-76)."""
    c = scr.compute(db, review)
    files = [f for f in (import_ids or []) if f]
    unique = c["unique_ids"]
    if files:
        counted = set(db.scalars(select(models.Record.id).where(
            models.Record.review_id == review.id, models.Record.is_duplicate.is_(False), scr.in_files(review, files))))
        unique = [rid for rid in unique if rid in counted]
    # Each record counts once, for the source it was imported with: a kept record also lists
    # the sources of the duplicates merged into it, which count through their own records.
    by_source: dict[str, int] = defaultdict(int)
    for _, source, n in dedup.records_by_source(db, review.id, files):
        by_source[source or core.UNNAMED] += n
    identified = sum(by_source.values())
    kept = set(unique)
    not_retrieved_ids = set(db.scalars(select(models.Record.id).where(
        models.Record.review_id == review.id, models.Record.pdf_status == "not_retrieved")))
    ta, ft = c["ta_status"], c["ft_status"]
    sought = [rid for rid in c["ft_pool"] if rid in kept]
    not_retrieved = [rid for rid in sought if rid in not_retrieved_ids]
    retrieved = [rid for rid in sought if rid not in not_retrieved_ids]
    at_ta = Counter(ta[rid] for rid in unique)
    at_ft = Counter(ft.get(rid, "pending") for rid in retrieved)
    if scr.sight(review, role) == "own":
        for at in (at_ta, at_ft):
            at["pending"] += at.pop("conflict", 0)
    reasons = Counter(scr.first_reason(c["decisions"]["ft"].get(rid, {})) or core.NO_REASON
                      for rid in retrieved if ft.get(rid) == "exclude")
    return {
        "identified": identified,
        "by_source": dict(sorted(by_source.items())),
        "duplicates_removed": identified - len(unique),
        "automation_excluded": 0,
        "other_removed": 0,
        "screened": at_ta["include"] + at_ta["exclude"],
        "ta_excluded": at_ta["exclude"],
        "ta_pending": at_ta["pending"],
        "ta_maybe": at_ta["maybe"],
        "ta_conflict": at_ta["conflict"],
        "sought": len(sought),
        "not_retrieved": len(not_retrieved),
        "assessed": at_ft["include"] + at_ft["exclude"],
        "ft_excluded": at_ft["exclude"],
        "ft_excluded_reasons": dict(reasons.most_common()),
        "ft_pending": at_ft["pending"],
        "ft_maybe": at_ft["maybe"],
        "ft_conflict": at_ft["conflict"],
        "included": at_ft["include"],
        "reports_included": at_ft["include"],
    }
