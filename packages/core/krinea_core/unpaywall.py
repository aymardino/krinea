"""Open-access PDF lookup through Unpaywall (needs a contact e-mail, as their API asks).

Unpaywall lists every open copy of an article and says which version each one is. The version of
record is tried first, then the accepted manuscript, and a preprint only when it is wanted: its
text, numbers included, can differ from the article a review cites (D-88)."""
from __future__ import annotations

import html
import http.cookiejar
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass

API = "https://api.unpaywall.org/v2/"
USER_AGENT = "Krinea/1.0 (research; https://github.com/aymardino/krinea)"
# The versions, in the order they are tried. "posted" is a preprint that is the study itself: the
# reference cites the preprint. "unknown": Unpaywall does not say.
VERSIONS = ("published", "posted", "accepted", "unknown", "submitted")
_VERSION = {"publishedVersion": "published", "acceptedVersion": "accepted", "submittedVersion": "submitted"}
MAX_BYTES = 50_000_000                    # the largest PDF taken: it is held in memory (D-56)
MAX_TRIES = 6                             # addresses tried for one article


class LookupFailed(RuntimeError):
    """Unpaywall itself did not answer: nothing is known about the article."""


@dataclass(frozen=True)
class Reply:
    status: int
    content: bytes
    url: str = ""                         # after redirects


# Fetches an address, whatever the status; raises when there is no answer.
Get = Callable[[str], Reply]


@dataclass(frozen=True)
class Copy:
    """An open copy of an article: its version and where it is."""
    version: str
    pdf_url: str
    page_url: str
    host: str = ""
    license: str = ""

    @property
    def url(self) -> str:
        return self.pdf_url or self.page_url


@dataclass(frozen=True)
class Found:
    """What a lookup gave. `outcome`:
    - "added": `pdf` holds the file, and `copy` says which version it is;
    - "blocked": `copy` is open to read, but no site gave the file to a program;
    - "preprint": only a preprint is open, and it was not wanted;
    - "none": no open copy."""
    outcome: str
    copy: Copy | None = None
    pdf: bytes | None = None


def bare_doi(doi: str) -> str:
    doi = re.sub(r"^(https?://)?(dx\.)?doi\.org/", "", (doi or "").strip().lower())
    return doi if doi.startswith("10.") and "/" in doi else ""


def copies(data: dict) -> list[Copy]:
    """The open copies in an answer of Unpaywall, best version first; among those of one version,
    those with a direct link to the PDF first, else in the order of Unpaywall."""
    own = data.get("genre") in ("posted-content", "preprint")
    out: list[Copy] = []
    for loc in [data.get("best_oa_location"), *(data.get("oa_locations") or [])]:
        if not loc:
            continue
        version = _VERSION.get(loc.get("version") or "", "unknown")
        if own and version in ("submitted", "unknown"):
            version = "posted"
        pdf_url = loc.get("url_for_pdf") or ""
        page = loc.get("url_for_landing_page") or loc.get("url") or ""
        if not (pdf_url or page):
            continue
        host = urllib.parse.urlsplit(pdf_url or page).hostname or ""
        copy = Copy(version, pdf_url, page, host.removeprefix("www."), loc.get("license") or "")
        if copy not in out:
            out.append(copy)
    return sorted(out, key=lambda c: (VERSIONS.index(c.version), not c.pdf_url))


def _arxiv(doi: str) -> list[Copy]:
    """The copy behind a DOI of arXiv, which Unpaywall does not know: the study is the preprint."""
    prefix = "10.48550/arxiv."
    if not doi.startswith(prefix):
        return []
    paper = urllib.parse.quote(doi.removeprefix(prefix), safe="/")
    return [Copy("posted", f"https://arxiv.org/pdf/{paper}", f"https://arxiv.org/abs/{paper}", "arxiv.org")]


_META = re.compile(rb"<meta\b[^>]*\bcitation_pdf_url\b[^>]*>", re.I)
_CONTENT = re.compile(r"""\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')""", re.I)


def pdf_link(page: bytes, base: str) -> str:
    """The PDF an article's page declares for search engines (`citation_pdf_url`), or ""."""
    tag = _META.search(page)
    content = _CONTENT.search(tag.group(0).decode("utf-8", "replace")) if tag else None
    if not content:
        return ""
    url = urllib.parse.urljoin(base, html.unescape(content.group(1) or content.group(2) or "").strip())
    return url if url.startswith(("http://", "https://")) else ""


def _download(copy: Copy, get: Get, tried: set[str]) -> bytes | None:
    """The PDF of a copy: from its link, else from the link its page declares."""
    todo = [u for u in (copy.pdf_url, copy.page_url) if u]
    while todo and len(tried) < MAX_TRIES:
        url = todo.pop(0)
        if url in tried:
            continue
        tried.add(url)
        try:
            r = get(url)
        except Exception:                 # noqa: BLE001  (a site that does not answer: the next copy)
            continue
        if r.status >= 400:
            continue
        if r.content.startswith(b"%PDF"):
            return r.content
        link = pdf_link(r.content, r.url or url)
        if link:
            todo.insert(0, link)
    return None


def find_pdf(doi: str, email: str, get: Get, preprints: bool = True) -> Found:
    """Look an article up and download its best open version. With `preprints`, a preprint is
    taken when no better version can be had. Raises ValueError without a valid DOI, and
    LookupFailed when Unpaywall does not answer."""
    doi = bare_doi(doi)
    if not doi:
        raise ValueError("Doesn't look like a valid DOI (expected '10.xxxx/yyyy').")
    every = _arxiv(doi) or _ask(doi, email, get)
    better = [c for c in every if c.version != "submitted"]
    tried: set[str] = set()
    for copy in every if preprints else better:
        pdf = _download(copy, get, tried)
        if pdf:
            return Found("added", copy, pdf)
    if better:
        return Found("blocked", better[0])
    if every:
        return Found("blocked" if preprints else "preprint", every[0])
    return Found("none")


def _ask(doi: str, email: str, get: Get) -> list[Copy]:
    """The open copies Unpaywall lists for a DOI, best version first."""
    try:
        r = get(f"{API}{urllib.parse.quote(doi, safe='/')}?email={urllib.parse.quote(email)}")
        if r.status == 404:               # a DOI Unpaywall does not know
            return []
        if r.status != 200:
            raise LookupFailed(f"HTTP {r.status}")
        data = json.loads(r.content)
    except LookupFailed as e:
        raise LookupFailed(f"Unpaywall lookup failed: {e}") from None
    except Exception as e:                # noqa: BLE001  (its address holds the e-mail: only the kind)
        raise LookupFailed(f"Unpaywall lookup failed: {type(e).__name__}") from None
    return copies(data)


def _urllib_get() -> Get:
    """A `Get` that keeps cookies from one address to the next, as some publishers need."""
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def get(url: str) -> Reply:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT,
                                                   "Accept": "application/pdf,application/json,text/html,*/*"})
        try:
            with opener.open(req, timeout=30) as resp:
                content = resp.read(MAX_BYTES + 1)
                if len(content) > MAX_BYTES:
                    raise ValueError("File too large")
                return Reply(resp.status, content, resp.url)
        except urllib.error.HTTPError as e:
            return Reply(e.code, b"", url)
    return get


def fetch_pdf_by_doi(doi: str, email: str, dest_dir: str) -> str:
    """Download the best open version of an article into `dest_dir` and return its path. Raises
    with a clear message when there is none or it cannot be downloaded (the caller then asks
    for the PDF). Articles behind a paywall are not accessible this way."""
    found = find_pdf(doi, email, _urllib_get())
    if found.outcome == "none":
        raise FileNotFoundError(f"No open-access copy available for DOI {bare_doi(doi)}. "
                                "You'll need to upload the PDF manually.")
    if found.pdf is None:
        raise RuntimeError(f"An open-access copy exists, but its site did not give the file: {found.copy.url}")
    out_path = os.path.join(dest_dir, re.sub(r"[^A-Za-z0-9._-]", "_", bare_doi(doi)) + ".pdf")
    with open(out_path, "wb") as f:
        f.write(found.pdf)
    return out_path
