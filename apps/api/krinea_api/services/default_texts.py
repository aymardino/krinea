"""The exclusion reasons and the extraction form a review starts with, put in another language
once the review exists. Only the words nobody changed are touched."""
from __future__ import annotations

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_core import extraction_schema
from krinea_core import screening as core


def _answers(value, names: dict[str, str]):
    """A recorded answer (or several, "a, b") with its new name; a correction typed by hand stays."""
    if not isinstance(value, str) or not value:
        return value
    given = value.split(", ")
    return ", ".join(names[a] for a in given) if all(a in names for a in given) else value


def translate(db: Session, review: models.Review, locale: str) -> int:
    """Puts the default words of a review in a language: its list of reasons, its form, and the
    decisions, suggestions and extractions that name them, so that one reason is not counted
    under two names. What was decided, by whom and when does not change, and the history of the
    decisions (D-73) keeps the words of the day. Returns the number of decisions renamed."""
    other = core.default_reasons("en" if locale == "fr" else "fr")
    names = {was: core.translate_reason(was, locale) for was in other}
    crit = core.criteria_with_defaults(review.criteria or {}, locale)
    crit["exclusion_reasons"] = list(dict.fromkeys(names.get(r, r) for r in crit["exclusion_reasons"]))
    review.criteria = crit
    decided = 0
    for was, now in names.items():
        for model in (models.Decision, models.AISuggestion, models.LearnedScore):
            done = db.execute(update(model).where(model.review_id == review.id, model.reason == was).values(reason=now))
            if model is models.Decision:
                decided += done.rowcount or 0

    fields, renamed = extraction_schema.translate_schema(extraction_schema.from_json(review.extraction_schema or []), locale)
    review.extraction_schema = fields
    if renamed:
        for ex in db.scalars(select(models.Extraction).where(models.Extraction.review_id == review.id)):
            for part in ("values", "ai_values"):
                was = dict(getattr(ex, part) or {})
                now = {k: _answers(v, renamed[k]) if k in renamed else v for k, v in was.items()}
                if now != was:
                    setattr(ex, part, now)
    review.settings = {**(review.settings or {}), "locale": locale}
    return decided
