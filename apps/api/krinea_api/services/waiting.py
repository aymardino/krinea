"""What waits for a person in each of their reviews, for the list of reviews."""
from __future__ import annotations

from itertools import groupby

from sqlalchemy import select
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.services import screening as scr
from krinea_core import screening as core


def counts(db: Session, reviews: list[models.Review], user: models.User) -> dict[str, dict[str, int]]:
    """By review: the references the person has decided at each stage (`ta_done`, `ft_done`), the
    reports to assess (`ft_pool`) and the conflicts of the two stages (`conflicts`), counted as
    `screening.summary` counts them. The decisions of all the reviews are read in one pass,
    record after record, and none is kept: a person may have many reviews, and large ones (D-56)."""
    out = {r.id: {"ta_done": 0, "ft_pool": 0, "ft_done": 0, "conflicts": 0} for r in reviews}
    if not out:
        return out
    required = {r.id: scr.required_reviewers(r) for r in reviews}
    D, R = models.Decision, models.Record
    rows = db.execute(select(D.review_id, D.record_id, D.stage, D.reviewer, D.decision, R.pdf_status)
                      .join(R, R.id == D.record_id)
                      .where(D.review_id.in_(list(out)), R.is_duplicate.is_(False))
                      .order_by(D.review_id, D.record_id).execution_options(yield_per=2000))
    for (review_id, _), decisions in groupby(rows, key=lambda d: (d.review_id, d.record_id)):
        n, stages, pdf = out[review_id], {"ta": {}, "ft": {}}, ""
        for d in decisions:
            stages[d.stage][d.reviewer] = d.decision
            pdf = d.pdf_status
        n["ta_done"] += user.id in stages["ta"]
        first = core.consensus(stages["ta"], required[review_id])
        n["conflicts"] += first == "conflict"
        if first == "include" and pdf != "not_retrieved":
            n["ft_pool"] += 1
            n["ft_done"] += user.id in stages["ft"]
            n["conflicts"] += core.consensus(stages["ft"], required[review_id]) == "conflict"
    return out
