"""Open-access PDFs (D-88): the lookup of one record or of many, and what it found, kept with the
record so that the pages say which version a PDF is and what is still to be had by hand."""
from __future__ import annotations

import ipaddress
import socket
import time
from collections.abc import Iterator
from contextlib import contextmanager

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from krinea_api import models
from krinea_api.config import get_settings
from krinea_api.services import storage
from krinea_core import unpaywall

SECONDS_A_FILE = 60.0                     # a site that sends its file slower than this is left


def _public_only(request: httpx.Request) -> None:
    """Refuses an address inside the host's own network: links come from other sites' pages.
    Called for each request, redirects included."""
    try:
        found = socket.getaddrinfo(request.url.host, None)
    except OSError:
        return                            # unknown here: the request itself fails, or a proxy knows it
    if any(not ipaddress.ip_address(a[4][0].split("%")[0]).is_global for a in found):
        raise httpx.RequestError("Not a public address", request=request)


@contextmanager
def browser() -> Iterator[unpaywall.Get]:
    """What fetches the pages and the PDFs of a run, cookies kept from one address to the next."""
    with httpx.Client(timeout=20, follow_redirects=True, event_hooks={"request": [_public_only]},
                      headers={"User-Agent": unpaywall.USER_AGENT,
                               "Accept": "application/pdf,application/json,text/html,*/*"}) as client:
        def get(url: str) -> unpaywall.Reply:
            started, parts, size = time.monotonic(), [], 0
            with client.stream("GET", url) as r:
                for part in r.iter_bytes():
                    parts.append(part)
                    size += len(part)
                    if size > unpaywall.MAX_BYTES or time.monotonic() - started > SECONDS_A_FILE:
                        raise ValueError("File too large or too slow")
                return unpaywall.Reply(r.status_code, b"".join(parts), str(r.url))
        yield get


def to_find(db: Session, review_id: str, pool: list[int]) -> tuple[list[int], int]:
    """The records of the full-text pool to look up: no PDF, not flagged not retrievable, with a
    DOI. Those never looked up come first, then those looked up longest ago, so that a run cut
    short goes on where it stopped. Also how many are left out for want of a DOI."""
    if not pool:
        return [], 0
    rows = db.execute(select(models.Record.id, models.Record.doi, models.OpenAccess.at)
                      .outerjoin(models.OpenAccess, models.OpenAccess.record_id == models.Record.id)
                      .where(models.Record.review_id == review_id, models.Record.pdf_key == "",
                             models.Record.pdf_status != "not_retrieved")).all()
    wanted = set(pool)
    rows = [r for r in rows if r.id in wanted]
    with_doi = [r for r in rows if unpaywall.bare_doi(r.doi)]
    with_doi.sort(key=lambda r: (r.at is not None, r.at.timestamp() if r.at else 0.0, r.id))
    return [r.id for r in with_doi], len(rows) - len(with_doi)


def look_up(db: Session, record_id: int, email: str, get: unpaywall.Get, preprints: bool) -> tuple[str, str]:
    """Look one record up, keep what was found, and return (outcome, version). "skipped" when
    the record went, or was given a PDF or flagged by someone while the lookup ran."""
    doi = db.scalar(select(models.Record.doi).where(models.Record.id == record_id))
    db.commit()                           # no transaction is held while the sites answer
    if not unpaywall.bare_doi(doi or ""):
        return "skipped", ""              # gone, or its DOI was changed since the run started
    found = unpaywall.find_pdf(doi, email, get, preprints)
    rec = db.get(models.Record, record_id, populate_existing=True)
    if rec is None or rec.pdf_key or rec.pdf_status == "not_retrieved" or rec.doi != doi:
        return "skipped", ""
    if found.pdf:
        rec.pdf_key = storage.save_pdf(rec.review_id, rec.id, found.pdf, f"{unpaywall.bare_doi(doi).replace('/', '_')}.pdf")
        rec.pdf_status = "available"
    oa = rec.open_access or models.OpenAccess(review_id=rec.review_id)
    copy = found.copy
    oa.outcome, oa.at = found.outcome, models.now()
    oa.version, oa.url, oa.host = (copy.version, copy.url, copy.host[:200]) if copy else ("", "", "")
    rec.open_access = oa
    db.commit()
    return oa.outcome, oa.version


def contact(user: models.User) -> str:
    """The address Unpaywall asks for: that of the service, else that of the person searching."""
    return get_settings().unpaywall_email or user.email


def shown(rec: models.Record) -> dict | None:
    """What the pages show of the last lookup: the version of the PDF it added, or why there is
    none. Nothing once the PDF went or came from elsewhere."""
    oa = rec.open_access
    if oa is None or (oa.outcome == "added") != bool(rec.pdf_key):
        return None
    return {"outcome": oa.outcome, "version": oa.version, "url": oa.url, "host": oa.host}
