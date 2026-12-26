"""What the overview of a review needs besides its counts to say what comes next: where it stands
with its duplicates, what each stage still needs from the person who looks, the PDFs to find and
the extractions to do."""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.services import dedup


def complete(db: Session, review: models.Review, user: models.User | None, computed: dict, not_retrieved: set[int],
             out: dict) -> dict:
    """Adds to the summary of a review (`screening.summary`), from what it has already computed:

    - `dedup`: the pairs to check, those answered "different", when the detection last ran and
      the records it has not compared (`dedup.state`);
    - `stages.{ta,ft}.my_needed`: the records nobody can settle without this person: they still
      wait for a decision and this person has not given theirs. `my_left` also counts those the
      others have settled, which one may still read;
    - `pdfs.missing`: the reports still to assess that have no PDF;
    - `extraction.todo` and `to_verify`: the included studies without an extraction, or whose
      extraction failed, and those whose extraction nobody has checked."""
    out["dedup"] = dedup.state(db, review.id)
    for stage, status, pool in (("ta", computed["ta_status"], computed["unique_ids"]),
                                ("ft", computed["ft_status"], computed["ft_pool"])):
        decisions = computed["decisions"][stage]
        out["stages"][stage]["my_needed"] = sum(
            1 for rid in pool if status[rid] == "pending" and (stage == "ta" or rid not in not_retrieved)
            and (user is None or user.id not in decisions.get(rid, {})))
    unread = {rid for rid in computed["ft_pool"] if computed["ft_status"][rid] == "pending"} - not_retrieved
    if unread:
        unread -= set(db.scalars(select(models.Record.id).where(models.Record.review_id == review.id,
                                                                models.Record.pdf_key != "")))
    out["pdfs"]["missing"] = len(unread)
    done = dict(db.execute(select(models.Extraction.record_id, models.Extraction.status)
                           .where(models.Extraction.review_id == review.id)).all())
    states = [done.get(rid, "") for rid in computed["extract_pool"]]
    out["extraction"]["todo"] = sum(s in ("", "failed") for s in states)
    out["extraction"]["to_verify"] = states.count("draft")
    return out
