"""Which open copy of an article is taken, and what is said when none can be (D-88)."""
import json

import pytest

from krinea_core import unpaywall
from krinea_core.unpaywall import Reply, find_pdf

PDF = b"%PDF-1.7 "


def loc(version, pdf="", page="", **kw):
    return {"version": version, "url_for_pdf": pdf or None, "url_for_landing_page": page or None, "url": pdf or page, **kw}


def web(locations, pages=None, status=200, **data):
    """A `get` that answers for Unpaywall and for the sites given, and says which it was asked."""
    asked = []

    def get(url):
        if url.startswith(unpaywall.API):
            return Reply(status, json.dumps({"oa_locations": locations, "best_oa_location": (locations or [None])[0], **data}).encode())
        asked.append(url)
        r = (pages or {}).get(url, 403)
        if isinstance(r, Exception):
            raise r
        return Reply(r, b"", url) if isinstance(r, int) else Reply(200, r, url)
    get.asked = asked
    return get


PREPRINT = loc("submittedVersion", "https://arxiv.org/pdf/1")
ACCEPTED = loc("acceptedVersion", "https://hal.science/1.pdf")
PUBLISHED = loc("publishedVersion", "https://www.publisher.org/1.pdf")


def test_the_published_version_is_taken_first_whatever_the_order():
    get = web([PREPRINT, ACCEPTED, PUBLISHED], {p["url"]: PDF + v for p, v in
                                                ((PREPRINT, b"s"), (ACCEPTED, b"a"), (PUBLISHED, b"p"))})
    f = find_pdf("https://doi.org/10.1/X", "me@example.org", get)
    assert (f.outcome, f.copy.version, f.copy.host, f.pdf) == ("added", "published", "publisher.org", PDF + b"p")
    assert get.asked == [PUBLISHED["url"]]


def test_a_site_that_refuses_leads_to_the_accepted_manuscript():
    f = find_pdf("10.1/x", "me@example.org", web([PUBLISHED, ACCEPTED], {PUBLISHED["url"]: TimeoutError(), ACCEPTED["url"]: PDF}))
    assert (f.outcome, f.copy.version) == ("added", "accepted")


def test_a_preprint_is_left_out_unless_wanted():
    get = web([PREPRINT], {PREPRINT["url"]: PDF})
    f = find_pdf("10.1/x", "me@example.org", get, preprints=False)
    assert (f.outcome, f.pdf, f.copy.url, get.asked) == ("preprint", None, PREPRINT["url"], [])
    f = find_pdf("10.1/x", "me@example.org", get)
    assert (f.outcome, f.copy.version) == ("added", "submitted")


def test_a_published_version_no_site_gives_is_said_blocked_not_a_preprint():
    get = web([PREPRINT, PUBLISHED], {PREPRINT["url"]: PDF})
    f = find_pdf("10.1/x", "me@example.org", get, preprints=False)
    assert (f.outcome, f.copy.version, f.copy.url) == ("blocked", "published", PUBLISHED["url"])
    assert find_pdf("10.1/x", "me@example.org", get).copy.version == "submitted"


def test_a_study_that_is_a_preprint_is_not_left_out():
    f = find_pdf("10.1101/x", "me@example.org", web([PREPRINT], {PREPRINT["url"]: PDF}, genre="posted-content"), preprints=False)
    assert (f.outcome, f.copy.version) == ("added", "posted")


@pytest.mark.parametrize("tag", ['<meta name="citation_pdf_url" content="/files/1.pdf?a=1&amp;b=2">',
                                 "<META content='https://j.org/files/1.pdf?a=1&b=2' name='citation_pdf_url' />"])
def test_the_pdf_is_found_from_the_page_of_the_article(tag):
    page = "https://j.org/article/1"
    get = web([loc("publishedVersion", page=page)], {page: f"<html><head>{tag}</head>".encode(), "https://j.org/files/1.pdf?a=1&b=2": PDF})
    assert find_pdf("10.1/x", "me@example.org", get).pdf == PDF


def test_a_page_that_leads_to_itself_ends():
    page = "https://j.org/article/1"
    get = web([loc("publishedVersion", page=page)], {page: b'<meta name="citation_pdf_url" content="/article/1">'})
    assert find_pdf("10.1/x", "me@example.org", get).outcome == "blocked"
    assert get.asked == [page]


def test_no_open_copy_and_no_answer_are_told_apart():
    assert find_pdf("10.1/x", "me@example.org", web([])).outcome == "none"
    assert find_pdf("10.1/x", "me@example.org", web([], status=404)).outcome == "none"
    with pytest.raises(unpaywall.LookupFailed) as e:
        find_pdf("10.1/x", "me@example.org", web([], status=429))
    assert "me@example.org" not in str(e.value)
    with pytest.raises(ValueError):
        find_pdf("not a doi", "me@example.org", web([]))


def test_a_doi_of_arxiv_goes_to_arxiv():
    get = web([], {"https://arxiv.org/pdf/2305.10601": PDF}, status=404)
    f = find_pdf("10.48550/arXiv.2305.10601", "me@example.org", get, preprints=False)
    assert (f.outcome, f.copy.version, f.copy.host) == ("added", "posted", "arxiv.org")
