"""Open-access PDFs of many studies at once (D-88): which studies are looked up, what is added,
and what is said of those left without a PDF."""
import io
import json
from contextlib import contextmanager

import httpx
import pytest
from tests.conftest import register

from krinea_api.services import open_access
from krinea_core import unpaywall
from krinea_core.unpaywall import Reply

PDF = b"%PDF-1.7 "
# DOI -> the versions open, and whether their site gives the file.
OPEN = {"10.1000/published": [("submittedVersion", True), ("publishedVersion", True)],
        "10.1000/preprint": [("submittedVersion", True)],
        "10.1000/blocked": [("publishedVersion", False)],
        "10.1000/closed": []}


def _get(url: str) -> Reply:
    if url.startswith(unpaywall.API):
        doi = url.removeprefix(unpaywall.API).split("?")[0]
        locs = [{"version": v, "url_for_pdf": f"https://site.org/{doi}/{v}/{int(ok)}"} for v, ok in OPEN[doi]]
        return Reply(200, json.dumps({"oa_locations": locs}).encode())
    return Reply(200, PDF + url.encode(), url) if url.endswith("/1") else Reply(403, b"", url)


@pytest.fixture
def web(monkeypatch):
    box = {"get": _get}

    @contextmanager
    def browser():
        yield lambda url: box["get"](url)
    monkeypatch.setattr(open_access, "browser", browser)
    return box


def _review(client, email, dois):
    """A review whose studies, one by DOI ("" for none), are all included at title and abstract."""
    register(client, email, "Owner")
    rid = client.post("/reviews", json={"title": "Full texts"}).json()["id"]
    ris = "\n".join(f"TY  - JOUR\nTI  - Mini-grid tariff study number {i}\n" + (f"DO  - {d}\n" if d else "") + "ER  - \n"
                    for i, d in enumerate(dois))
    r = client.post(f"/reviews/{rid}/imports", files={"files": ("s.ris", io.BytesIO(ris.encode()), "text/plain")})
    assert r.status_code == 201, r.text
    ids = [x["id"] for x in client.get(f"/reviews/{rid}/records", params={"stage": "ta", "view": "all"}).json()["items"]]
    for rec in ids:
        client.post(f"/reviews/{rid}/records/{rec}/decision", json={"stage": "ta", "decision": "include"})
    return rid, ids


def _oa(client, rid):
    return {r["id"]: r["open_access"] for r in client.get(f"/reviews/{rid}/records", params={"stage": "ft"}).json()["items"]}


def test_a_run_adds_the_published_versions_and_says_what_is_left(client, web):
    rid, (pub, pre, blocked, closed, no_doi, flagged) = _review(client, "oa-run@example.org", [*OPEN, "", "10.1000/flagged"])
    client.post(f"/reviews/{rid}/records/{flagged}/pdf/not-retrieved")
    state = client.get(f"/reviews/{rid}/pdfs/open-access").json()
    assert (state["to_search"], state["no_doi"], state["left"]) == (4, 1, [])

    job = client.post(f"/reviews/{rid}/pdfs/open-access", json={}).json()
    assert job["status"] == "done", job
    r = job["result"]
    assert (r["added"], r["preprint"], r["blocked"], r["none"], r["failed"]) == (1, 1, 1, 1, 0)
    assert r["versions"] == {"published": 1}
    assert client.get(f"/reviews/{rid}/records/{pub}/pdf").content.endswith(b"publishedVersion/1")
    oa = _oa(client, rid)
    assert (oa[pub]["outcome"], oa[pub]["version"], oa[pub]["host"]) == ("added", "published", "site.org")
    assert oa[no_doi] is None

    left = client.get(f"/reviews/{rid}/pdfs/open-access").json()
    assert [(x["id"], x["outcome"]) for x in left["left"]] == [(blocked, "blocked"), (pre, "preprint"), (closed, "none")]
    assert left["to_search"] == 3 and left["left"][0]["url"] == "https://site.org/10.1000/blocked/publishedVersion/0"

    # Preprints asked for: added, and said to be so.
    assert client.post(f"/reviews/{rid}/pdfs/open-access", json={"preprints": True}).json()["result"]["versions"] == {"submitted": 1}
    assert _oa(client, rid)[pre]["version"] == "submitted"


def test_one_record_takes_a_preprint_and_a_pdf_added_by_hand_clears_what_was_found(client, web, pdf_bytes):
    rid, (pre, blocked, none) = _review(client, "oa-one@example.org", ["10.1000/preprint", "10.1000/blocked", ""])
    r = client.post(f"/reviews/{rid}/records/{pre}/pdf/fetch").json()
    assert (r["has_pdf"], r["open_access"]["version"]) == (True, "submitted")
    r = client.post(f"/reviews/{rid}/records/{pre}/pdf", files={"file": ("a.pdf", pdf_bytes, "application/pdf")}).json()
    assert (r["has_pdf"], r["open_access"]) == (True, None)

    r = client.post(f"/reviews/{rid}/records/{blocked}/pdf/fetch").json()
    assert (r["has_pdf"], r["open_access"]["outcome"]) == (False, "blocked")
    client.patch(f"/reviews/{rid}/records/{blocked}", json={"doi": "10.1000/closed"})
    assert _oa(client, rid)[blocked] is None                  # it told of the article of the former DOI
    assert client.post(f"/reviews/{rid}/records/{none}/pdf/fetch").status_code == 400


def test_a_pdf_added_while_the_lookup_runs_is_kept(client, web, pdf_bytes):
    rid, (rec,) = _review(client, "oa-race@example.org", ["10.1000/published"])

    def get(url):
        if not url.startswith(unpaywall.API):
            client.post(f"/reviews/{rid}/records/{rec}/pdf", files={"file": ("mine.pdf", pdf_bytes, "application/pdf")})
        return _get(url)
    web["get"] = get
    assert client.post(f"/reviews/{rid}/pdfs/open-access", json={}).json()["result"]["skipped"] == 1
    assert client.get(f"/reviews/{rid}/records/{rec}/pdf").content == pdf_bytes


def test_a_long_run_goes_on_and_stops_when_unpaywall_does_not_answer(client, web, monkeypatch):
    from krinea_api.services import jobs
    monkeypatch.setattr(jobs, "OPEN_ACCESS_CHUNK", 2)
    OPEN.update({f"10.2000/{i}": [("publishedVersion", True)] for i in range(7)})
    rid, ids = _review(client, "oa-long@example.org", [f"10.2000/{i}" for i in range(7)])
    web["get"] = lambda url: Reply(503, b"")
    r = client.post(f"/reviews/{rid}/pdfs/open-access", json={}).json()["result"]
    assert (r["failed"], r["done"], r["stopped"]) == (5, 5, True) and "503" in r["error"]
    web["get"] = _get
    r = client.post(f"/reviews/{rid}/pdfs/open-access", json={}).json()["result"]
    assert (r["added"], r["done"], r["total"], r["stopped"]) == (7, 7, 7, False)


def test_only_reviewers_start_a_run_and_deleting_the_review_deletes_what_was_found(client, client2, web):
    rid, _ = _review(client, "oa-role@example.org", ["10.1000/closed"])
    register(client2, "oa-stranger@example.org")
    assert client2.post(f"/reviews/{rid}/pdfs/open-access", json={}).status_code in (403, 404)
    client.post(f"/reviews/{rid}/pdfs/open-access", json={})
    assert client.delete(f"/reviews/{rid}").status_code == 200


def test_addresses_of_the_hosts_own_network_are_refused():
    with open_access.browser() as get:
        for url in ("http://127.0.0.1:1/x.pdf", "http://169.254.169.254/latest", "http://[::1]/x"):
            with pytest.raises(httpx.RequestError, match="public"):
                get(url)


def test_a_pdf_behind_a_redirect_and_a_cookie_is_read_whole(monkeypatch):
    """The real client, against a site of our own."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    class Site(BaseHTTPRequestHandler):
        def do_GET(self):
            seen = "seen=1" in (self.headers.get("Cookie") or "")
            body = PDF * 200_000 if seen else b""
            self.send_response(200 if seen else 302)
            if not seen:
                self.send_header("Set-Cookie", "seen=1")
                self.send_header("Location", "/file.pdf")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass
    site = HTTPServer(("127.0.0.1", 0), Site)
    threading.Thread(target=site.serve_forever, daemon=True).start()
    monkeypatch.setattr(open_access, "_public_only", lambda request: None)
    monkeypatch.setenv("NO_PROXY", "127.0.0.1")
    url = f"http://127.0.0.1:{site.server_port}"
    try:
        with open_access.browser() as get:
            r = get(url + "/article")
            assert (r.status, len(r.content), r.url) == (200, len(PDF) * 200_000, url + "/file.pdf")
            monkeypatch.setattr(unpaywall, "MAX_BYTES", 1000)
            with pytest.raises(ValueError):
                get(url + "/article")
    finally:
        site.shutdown()
