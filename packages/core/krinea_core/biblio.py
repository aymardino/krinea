"""
biblio.py — Import and export of bibliographic search results.

Reads RIS (.ris, .txt), BibTeX (.bib), PubMed/MEDLINE (.nbib, .txt), Web of
Science plain text (.txt), CSV/TSV (Scopus, Web of Science, Google Scholar,
Zotero, Mendeley exports…) and Excel (.xlsx), and normalises everything to one
flat record dict so that deduplication and screening never need to know where
a record came from.

    import biblio
    records = biblio.parse_file("scopus.ris", open("scopus.ris", "rb").read())
    records[0]["title"], records[0]["doi"], records[0]["abstract"]

Writes RIS and CSV for the records you want to export (e.g. included studies).
Only pandas is needed, and only for CSV/Excel inputs.

`iter_file` reads a file as it streams, a record at a time: an export of 20,000 records with
their cited references never sits whole in memory (D-56).
"""
from __future__ import annotations

import codecs
import csv
import io
import re
import unicodedata
from collections.abc import Iterable, Iterator

RECORD_FIELDS = ["title", "abstract", "authors", "year", "journal", "volume", "issue",
                 "pages", "doi", "url", "keywords", "pmid", "publisher", "type",
                 "language", "source_db", "raw_id"]

_DOI_RE = re.compile(r"10\.\d{4,9}/[^\s\"'<>]+", re.I)
_YEAR_RE = re.compile(r"(?<!\d)(1[89]\d{2}|20\d{2})(?!\d)")
_WEB_RE = re.compile(r"https?://[^\s\"'<>]+", re.I)
# A handle said to be one (`hdl:`, the address of its resolver), and a bare one, told by its
# prefix: digits and dots, or four digits and more.
_HANDLE_RE = re.compile(r"^(?:hdl:\s*|(?:https?://)?(?:hdl\.)?handle\.net/)(\d[\d.]*/\S+)$", re.I)
_BARE_HANDLE_RE = re.compile(r"^((?:\d{4,}|\d+(?:\.\d+)+)/\S+)$")
# A web address typed without its scheme: a host name ending in letters, then a path.
_SITE_RE = re.compile(r"^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?::\d+)?/\S+$", re.I)


# ── Field helpers ────────────────────────────────────────────────────────────────
def clean_doi(value) -> str:
    """Extract a bare, lower-case DOI from any string (URL, 'doi:' prefix, free text)."""
    m = _DOI_RE.search(str(value or ""))
    if not m:
        return ""
    doi = m.group(0).rstrip(".,;:")
    # A trailing ')' only belongs to the DOI if it closes a '(' inside it
    while doi.endswith(")") and doi.count("(") < doi.count(")"):
        doi = doi[:-1]
    return doi.lower()


def find_dois(text) -> list[str]:
    """Every DOI of a text, bare and lower-case, in order of appearance, each once."""
    out: list[str] = []
    for m in _DOI_RE.finditer(str(text or "")):
        doi = clean_doi(m.group(0))
        if doi and doi not in out:
            out.append(doi)
    return out


def doi_url(value) -> str:
    """The https://doi.org/ link of a DOI given in any form, or "" when there is none."""
    doi = clean_doi(value)
    return f"https://doi.org/{doi}" if doi else ""


def web_link(value) -> str:
    """The first web address (http or https) of the link of a citation, which can hold several,
    or something else (a path on a disk, the `internal-pdf://` of a reference manager); "" when
    it holds none."""
    m = _WEB_RE.search(str(value or ""))
    return m.group(0).rstrip(".,;") if m else ""


def study_link(doi, url) -> str:
    """Where a reader finds a study: the https://doi.org/ link of its DOI or, without a DOI, the
    web address its citation holds; "" when it has neither."""
    return doi_url(doi) or web_link(url)


def doi_or_link(value) -> tuple[str, str]:
    """What a reviewer typed to say where a study is, sorted: (bare DOI, "") when it holds a
    DOI, ("", web address) for a handle or another address, ("", "") when it is neither. A
    handle (`hdl:20.500.1/23`, `hdl.handle.net/20.500.1/23` or the bare `20.500.1/23`) becomes
    its address at hdl.handle.net; an address typed without its scheme gets https."""
    v = " ".join(str(value or "").split())
    # A handle is read before a DOI is looked for: the DOIs are the handles of prefix 10.
    handle = _HANDLE_RE.match(v) or _BARE_HANDLE_RE.match(v)
    if handle and not handle.group(1).startswith("10."):
        return "", f"https://hdl.handle.net/{handle.group(1)}"
    m = _DOI_RE.search(v)
    # "10.1234/5" at the end of a longer number (an identifier "2010.1234/5") is no DOI.
    if m and not (m.start() and (v[m.start() - 1].isdigit() or v[m.start() - 1] == ".")):
        return clean_doi(m.group(0)), ""
    if " " in v:
        return "", ""
    if _WEB_RE.fullmatch(v):
        return "", v.rstrip(".,;") if "." in v.split("/")[2] else ""
    return "", f"https://{v}".rstrip(".,;") if _SITE_RE.match(v) else ""


def clean_year(value) -> str:
    m = _YEAR_RE.search(str(value or ""))
    return m.group(1) if m else ""


def _clean_text(s) -> str:
    s = str(s or "")
    s = "".join(c for c in s if c >= " " or c in "\t\n")
    return " ".join(s.split())


def split_list(value) -> list[str]:
    """Split a '; '-joined field (authors, keywords) back into a list."""
    return [x.strip() for x in str(value or "").split(";") if x.strip()]


def _join(items) -> str:
    seen, out = set(), []
    for it in items:
        it = _clean_text(it)
        if it and it.lower() not in seen:
            seen.add(it.lower())
            out.append(it)
    return "; ".join(out)


def normalise(rec: dict) -> dict:
    """Return a record with every RECORD_FIELDS key, cleaned values, bare DOI."""
    out = {f: "" for f in RECORD_FIELDS}
    for k, v in rec.items():
        if k not in out:
            continue
        out[k] = _join(v) if isinstance(v, (list, tuple)) else _clean_text(v)
    out["doi"] = clean_doi(out["doi"]) or clean_doi(out["url"])
    out["year"] = clean_year(out["year"])
    out["pmid"] = re.sub(r"\D", "", out["pmid"])[:12]
    return out


def _first(d: dict, *tags) -> str:
    for t in tags:
        for v in d.get(t, []):
            if v.strip():
                return v.strip()
    return ""


def _all(d: dict, *tags) -> list[str]:
    return [v.strip() for t in tags for v in d.get(t, []) if v.strip()]


def _lines(text: str | Iterable[str]) -> Iterator[str]:
    """The lines of a text, or of a stream of decoded lines (a text file read with universal
    newlines), cut as str.splitlines cuts them, a byte order mark left out."""
    if isinstance(text, str):
        yield from text.lstrip("\ufeff").splitlines()
        return
    first = True
    for raw in text:
        line = raw[:-1] if raw.endswith("\n") else raw
        if first:
            line, first = line.lstrip("\ufeff"), False
        yield from (line.splitlines() or [""])


# ── RIS ──────────────────────────────────────────────────────────────────────────
_RIS_TAG = re.compile(r"^([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$")


def iter_ris(text: str | Iterable[str]) -> Iterator[dict]:
    """The records of a RIS export, one at a time; `text` is the whole text or its lines."""
    cur, last = None, None
    for raw in _lines(text):
        line = raw.rstrip()
        m = _RIS_TAG.match(line)
        if m:
            tag, val = m.group(1), m.group(2).strip()
            if tag == "TY":
                if cur:
                    yield _ris_record(cur)
                cur, last = {"TY": [val]}, "TY"
                continue
            if tag == "ER":
                if cur is not None:
                    yield _ris_record(cur)
                cur, last = None, None
                continue
            if cur is None:
                cur = {}
            cur.setdefault(tag, []).append(val)
            last = tag
        elif cur is not None and last and line.strip():
            # Continuation line of a wrapped field (abstracts, long titles)
            cur[last][-1] = (cur[last][-1] + " " + line.strip()).strip()
    if cur:
        yield _ris_record(cur)


def parse_ris(text: str | Iterable[str]) -> list[dict]:
    return list(iter_ris(text))


def _ris_record(d: dict) -> dict:
    pages = _first(d, "SP")
    ep = _first(d, "EP")
    if ep and pages and "-" not in pages:
        pages = f"{pages}-{ep}"
    doi = clean_doi(_first(d, "DO", "DI"))
    if not doi:
        for t in ("UR", "L1", "L2", "L3", "LK", "M3", "N1", "ID", "AN"):
            doi = clean_doi(" ".join(d.get(t, [])))
            if doi:
                break
    return normalise({
        "title": _first(d, "TI", "T1", "CT", "BT"),
        "abstract": _first(d, "AB", "N2"),
        "authors": _all(d, "AU", "A1"),
        "year": _first(d, "PY", "Y1", "DA", "Y2"),
        "journal": _first(d, "JO", "JF", "T2", "JA", "J2"),
        "volume": _first(d, "VL"), "issue": _first(d, "IS"), "pages": pages,
        "doi": doi, "url": _first(d, "UR", "L1", "L2"),
        "keywords": _all(d, "KW"), "pmid": _first(d, "PM"),
        "publisher": _first(d, "PB"), "type": _first(d, "TY"),
        "language": _first(d, "LA"), "source_db": _first(d, "DB", "DP"),
        "raw_id": _first(d, "ID", "AN"),
    })


# ── PubMed / MEDLINE (.nbib) ─────────────────────────────────────────────────────
_NBIB_TAG = re.compile(r"^([A-Z]{2,4})\s*- (.*)$")


def iter_nbib(text: str | Iterable[str]) -> Iterator[dict]:
    """The records of a PubMed export, one at a time; `text` is the whole text or its lines."""
    cur, last = None, None
    for raw in _lines(text):
        line = raw.rstrip()
        if not line.strip():
            if cur:
                yield _nbib_record(cur)
            cur, last = None, None
            continue
        m = _NBIB_TAG.match(line)
        if m and not line.startswith(" "):
            tag, val = m.group(1), m.group(2).strip()
            if cur is None:
                cur = {}
            cur.setdefault(tag, []).append(val)
            last = tag
        elif cur is not None and last:
            cur[last][-1] = (cur[last][-1] + " " + line.strip()).strip()
    if cur:
        yield _nbib_record(cur)


def parse_nbib(text: str | Iterable[str]) -> list[dict]:
    return list(iter_nbib(text))


def _nbib_record(d: dict) -> dict:
    doi = ""
    for v in d.get("LID", []) + d.get("AID", []):
        if "[doi]" in v.lower():
            doi = clean_doi(v)
            break
    pmid = _first(d, "PMID")
    return normalise({
        "title": _first(d, "TI"), "abstract": _first(d, "AB"),
        "authors": _all(d, "FAU") or _all(d, "AU"),
        "year": _first(d, "DP"), "journal": _first(d, "JT", "TA"),
        "volume": _first(d, "VI"), "issue": _first(d, "IP"), "pages": _first(d, "PG"),
        "doi": doi, "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/" if pmid else "",
        "keywords": _all(d, "MH", "OT"), "pmid": pmid,
        "type": _first(d, "PT"), "language": _first(d, "LA"),
        "source_db": "PubMed", "raw_id": pmid,
    })


# ── Web of Science plain text (FN/VR/PT … ER/EF) ─────────────────────────────────
_WOS_TAG = re.compile(r"^([A-Z][A-Z0-9]) (.*)$")


def iter_wos(text: str | Iterable[str]) -> Iterator[dict]:
    """The records of a Web of Science export, one at a time; `text` is the whole text or its
    lines."""
    cur, last = None, None
    for raw in _lines(text):
        line = raw.rstrip()
        if line.startswith("   ") and cur is not None and last:
            cur[last].append(line.strip())   # continuation = extra author / wrapped text
            continue
        m = _WOS_TAG.match(line)
        if not m:
            if line.strip() in ("ER", "EF") and cur:
                yield _wos_record(cur)
                cur, last = None, None
            continue
        tag, val = m.group(1), m.group(2).strip()
        if tag in ("FN", "VR"):
            continue
        if tag == "PT":
            if cur:
                yield _wos_record(cur)
            cur, last = {"PT": [val]}, "PT"
            continue
        if cur is None:
            cur = {}
        cur.setdefault(tag, []).append(val)
        last = tag
    if cur:
        yield _wos_record(cur)


def parse_wos(text: str | Iterable[str]) -> list[dict]:
    return list(iter_wos(text))


def _wos_record(d: dict) -> dict:
    pages = _first(d, "BP")
    ep = _first(d, "EP")
    if pages and ep:
        pages = f"{pages}-{ep}"
    return normalise({
        "title": " ".join(d.get("TI", [])), "abstract": " ".join(d.get("AB", [])),
        "authors": _all(d, "AF") or _all(d, "AU"),
        "year": _first(d, "PY"), "journal": " ".join(d.get("SO", [])),
        "volume": _first(d, "VL"), "issue": _first(d, "IS"), "pages": pages,
        "doi": _first(d, "DI"), "keywords": _all(d, "DE", "ID"),
        "pmid": _first(d, "PM"), "publisher": _first(d, "PU"),
        "type": _first(d, "DT", "PT"), "language": _first(d, "LA"),
        "source_db": "Web of Science", "raw_id": _first(d, "UT"),
    })


# ── BibTeX ───────────────────────────────────────────────────────────────────────
_LATEX_SPECIALS = {"ss": "ß", "ae": "æ", "AE": "Æ", "oe": "œ", "OE": "Œ", "aa": "å",
                   "AA": "Å", "o": "ø", "O": "Ø", "l": "ł", "L": "Ł", "i": "ı"}
_LATEX_ACCENTS = {"'": "\u0301", "`": "\u0300", "^": "\u0302", '"': "\u0308", "~": "\u0303",
                  "=": "\u0304", ".": "\u0307", "u": "\u0306", "v": "\u030c", "H": "\u030b",
                  "c": "\u0327", "k": "\u0328", "r": "\u030a"}


def delatex(s: str) -> str:
    """Turn LaTeX-escaped text ({\\'e}, \\&, {Title}) into plain unicode."""
    s = str(s or "")

    def special(m):
        return _LATEX_SPECIALS[m.group(1)]

    def accent(m):
        base = m.group(2) or m.group(3)
        return unicodedata.normalize("NFC", base + _LATEX_ACCENTS[m.group(1)])

    s = re.sub(r"\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i)(?![A-Za-z])", special, s)
    s = re.sub(r"\\([`'^\"~=.])\s*(?:\{([A-Za-z\u0131])\}|([A-Za-z\u0131]))", accent, s)
    s = re.sub(r"\\([uvHckr])(?:\{([A-Za-z\u0131])\}|\s+([A-Za-z\u0131]))", accent, s)
    s = re.sub(r"\\([&%$_#{}])", r"\1", s)
    s = re.sub(r"\\[A-Za-z]+\s*", "", s)       # \textit, \emph, \url … keep their argument
    s = s.replace("---", "—").replace("--", "–").replace("~", " ")
    s = s.replace("{", "").replace("}", "")
    return " ".join(s.split())


def parse_bibtex(text: str) -> list[dict]:
    text = text.lstrip("\ufeff")
    records, pos = [], 0
    while True:
        at = text.find("@", pos)
        if at < 0:
            break
        m = re.match(r"@\s*([A-Za-z]+)\s*([{(])", text[at:])
        if not m:
            pos = at + 1
            continue
        etype, opener = m.group(1).lower(), m.group(2)
        closer = "}" if opener == "{" else ")"
        i = at + m.end()
        depth, j = 0, i
        while j < len(text):
            c = text[j]
            if c == "{":
                depth += 1
            elif c == "}" and depth > 0:
                depth -= 1
            elif c == closer and depth == 0:
                break
            j += 1
        body, pos = text[i:j], j + 1
        if etype in ("comment", "preamble", "string"):
            continue
        fields = _bib_fields(body)
        if fields is None:
            continue
        fields["_type"] = etype
        records.append(_bib_record(fields))
    return records


def _bib_fields(body: str):
    comma = body.find(",")
    if comma < 0:
        return None
    fields = {"_key": body[:comma].strip()}
    s = body[comma + 1:]
    i, n = 0, len(s)
    while i < n:
        while i < n and (s[i].isspace() or s[i] == ","):
            i += 1
        if i >= n:
            break
        j = i
        while j < n and s[j] not in "=,":
            j += 1
        name = s[i:j].strip().lower()
        if j >= n or s[j] != "=":
            i = j + 1
            continue
        i = j + 1
        parts = []
        while True:
            while i < n and s[i].isspace():
                i += 1
            if i >= n:
                break
            c = s[i]
            if c == "{":
                depth, k = 1, i + 1
                while k < n and depth:
                    if s[k] == "{":
                        depth += 1
                    elif s[k] == "}":
                        depth -= 1
                    k += 1
                parts.append(s[i + 1:k - 1])
                i = k
            elif c == '"':
                k, depth = i + 1, 0
                while k < n:
                    if s[k] == "{":
                        depth += 1
                    elif s[k] == "}":
                        depth -= 1
                    elif s[k] == '"' and depth == 0 and s[k - 1] != "\\":
                        break
                    k += 1
                parts.append(s[i + 1:k])
                i = k + 1
            else:
                k = i
                while k < n and s[k] not in ",#\n":
                    k += 1
                parts.append(s[i:k].strip())
                i = k
            while i < n and s[i].isspace():
                i += 1
            if i < n and s[i] == "#":      # string concatenation
                i += 1
                continue
            break
        if name:
            fields[name] = delatex(" ".join(parts))
    return fields


def _bib_record(f: dict) -> dict:
    authors = [a for a in re.split(r"\s+and\s+", f.get("author", ""), flags=re.I) if a.strip()]
    return normalise({
        "title": f.get("title", ""), "abstract": f.get("abstract", ""),
        "authors": authors, "year": f.get("year") or f.get("date", ""),
        "journal": f.get("journal") or f.get("journaltitle") or f.get("booktitle")
                   or f.get("series", ""),
        "volume": f.get("volume", ""), "issue": f.get("number") or f.get("issue", ""),
        "pages": f.get("pages", "").replace("–", "-"),
        "doi": f.get("doi", ""), "url": f.get("url", ""),
        "keywords": re.split(r"[;,]", f.get("keywords", "")),
        "pmid": f.get("pmid") or f.get("pubmed", ""),
        "publisher": f.get("publisher", ""), "type": f.get("_type", ""),
        "language": f.get("language", ""), "source_db": f.get("database", ""),
        "raw_id": f.get("_key", ""),
    })


# ── CSV / TSV / Excel ────────────────────────────────────────────────────────────
_COLUMN_SYNONYMS = {
    "title": ["title", "article title", "document title", "ti", "primary title", "titre",
              "item title", "name"],
    "abstract": ["abstract", "ab", "description", "résumé", "resume", "abstract note"],
    "authors": ["authors", "author", "au", "af", "author full names", "creators", "auteurs",
                "author(s)", "author names"],
    "year": ["year", "publication year", "py", "date", "publication date", "année",
             "annee", "issued", "pubyear"],
    "journal": ["journal", "source title", "source", "journal/book", "publication title",
                "secondary title", "container-title", "so", "publication", "journal name",
                "periodical", "journal title", "book title"],
    "volume": ["volume", "vl", "vol"],
    "issue": ["issue", "is", "number", "no", "issue number"],
    "pages": ["pages", "page range", "pg", "page"],
    "doi": ["doi", "di", "digital object identifier", "link doi"],
    "url": ["url", "link", "links", "dl", "uri", "article url"],
    "keywords": ["keywords", "author keywords", "keyword", "index keywords", "mesh terms",
                 "de", "manual tags", "tags", "mots-clés", "keywords plus"],
    "pmid": ["pmid", "pubmed id", "pubmed_id", "pm"],
    "publisher": ["publisher", "pu"],
    "type": ["type", "document type", "item type", "dt", "publication type"],
    "language": ["language", "language of original document", "la"],
    "source_db": ["source database", "database", "source_db", "db"],
    "raw_id": ["id", "key", "eid", "ut", "accession number", "record id"],
}
_PAGE_START = ["page start", "start page", "bp", "first page", "pagestart"]
_PAGE_END = ["page end", "end page", "ep", "last page", "pageend"]


def decode_bytes(data: bytes) -> str:
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return data.decode("utf-16")
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


# Every column name a table may hold that is read (any other column, such as the cited
# references of a Scopus export, is left out as the file is read).
_TABLE_NAMES = {n for names in _COLUMN_SYNONYMS.values() for n in names} | set(_PAGE_START) | set(_PAGE_END)


class NoTitleColumn(ValueError):
    """A table without a column of titles or of DOIs; `columns` holds the names it has."""

    def __init__(self, columns: list[str]):
        self.columns = columns[:15]
        super().__init__("No title or DOI column found. Columns seen: " + ", ".join(self.columns))


def _table_frames(stream, filename: str, encoding: str):
    """The table as data frames of the columns read: an Excel sheet at once, a CSV file 2,000
    rows at a time."""
    import pandas as pd

    def keep(c) -> bool:
        return str(c).strip().lower() in _TABLE_NAMES
    if filename.lower().endswith((".xlsx", ".xls")):
        yield pd.read_excel(stream, dtype=str, usecols=keep)
        return
    text = io.TextIOWrapper(stream, encoding=encoding, newline="")
    try:
        yield from pd.read_csv(text, sep=None, engine="python", dtype=str, keep_default_na=False,
                               on_bad_lines="skip", usecols=keep, chunksize=2000)
    finally:
        text.detach()


def _table_columns(stream, filename: str, encoding: str) -> list[str]:
    """Every column name of a table (for the message of a table with no title or DOI)."""
    import pandas as pd
    stream.seek(0)
    if filename.lower().endswith((".xlsx", ".xls")):
        return [str(c) for c in pd.read_excel(stream, nrows=0).columns]
    text = io.TextIOWrapper(stream, encoding=encoding, newline="")
    try:
        return [str(c) for c in pd.read_csv(text, sep=None, engine="python", nrows=0).columns]
    finally:
        text.detach()


def iter_table(stream, filename: str = "", encoding: str = "utf-8") -> Iterator[dict]:
    """The records of a CSV, TSV or Excel export, one at a time, from a binary file."""
    mapping: dict | None = None
    p_start = p_end = None
    for df in _table_frames(stream, filename, encoding):
        df = df.fillna("")
        if mapping is None:
            cols = {str(c).strip().lower(): c for c in df.columns}
            mapping = {}
            for field, names in _COLUMN_SYNONYMS.items():
                for name in names:
                    if name in cols:
                        mapping[field] = cols[name]
                        break
            p_start = next((cols[n] for n in _PAGE_START if n in cols), None)
            p_end = next((cols[n] for n in _PAGE_END if n in cols), None)
            if "title" not in mapping and "doi" not in mapping:
                raise NoTitleColumn(_table_columns(stream, filename, encoding))
        for _, row in df.iterrows():
            rec = {f: str(row[c]) for f, c in mapping.items()}
            if not rec.get("pages") and p_start and str(row[p_start]).strip():
                rec["pages"] = str(row[p_start]).strip()
                if p_end and str(row[p_end]).strip():
                    rec["pages"] += "-" + str(row[p_end]).strip()
            if rec.get("authors") and ";" not in rec["authors"] and " and " in rec["authors"]:
                rec["authors"] = "; ".join(a.strip() for a in rec["authors"].split(" and "))
            if rec.get("keywords") and ";" not in rec["keywords"]:
                rec["keywords"] = "; ".join(k.strip() for k in rec["keywords"].split(","))
            yield normalise(rec)
    if mapping is None:                     # no row at all: fine with a title or DOI column
        columns = _table_columns(stream, filename, encoding)
        if not {c.strip().lower() for c in columns} & set(_COLUMN_SYNONYMS["title"] + _COLUMN_SYNONYMS["doi"]):
            raise NoTitleColumn(columns)


def parse_table(data: bytes, filename: str = "") -> list[dict]:
    stream = io.BytesIO(data)
    encoding = "" if filename.lower().endswith((".xlsx", ".xls")) else _sniff_encoding(stream)
    return list(iter_table(stream, filename, encoding))


# ── Dispatcher ───────────────────────────────────────────────────────────────────
def detect_format(filename: str, text: str = "") -> str:
    ext = filename.lower().rsplit(".", 1)[-1] if "." in filename else ""
    if ext == "ris":
        return "ris"
    if ext in ("bib", "bibtex"):
        return "bibtex"
    if ext == "nbib":
        return "nbib"
    if ext in ("csv", "tsv", "xlsx", "xls"):
        return "table"
    head = text.lstrip("\ufeff")[:5000]
    if re.search(r"^PMID- ", head, re.M):
        return "nbib"
    if re.search(r"^TY\s{1,2}- ", head, re.M):
        return "ris"
    if re.search(r"^\s*@[A-Za-z]+\s*[{(]", head, re.M):
        return "bibtex"
    if head.startswith("FN ") or re.search(r"^PT [JBSPC]\s*$", head, re.M):
        return "wos"
    first = head.splitlines()[0] if head.splitlines() else ""
    if "\t" in first or "," in first:
        return "table"
    return "ris"


PARSERS = {"ris": parse_ris, "bibtex": parse_bibtex, "nbib": parse_nbib, "wos": parse_wos}
_ITERATORS = {"ris": iter_ris, "nbib": iter_nbib, "wos": iter_wos}


def _sniff_encoding(stream) -> str:
    """The encoding decode_bytes picks, found by reading the rest of `stream` in chunks: UTF-16
    with a byte order mark, else UTF-8, else Windows-1252, else Latin-1. The stream is left
    where it was."""
    start = stream.tell()
    try:
        if stream.read(2) in (b"\xff\xfe", b"\xfe\xff"):
            return "utf-16"
        for enc in ("utf-8-sig", "cp1252"):
            stream.seek(start)
            dec = codecs.getincrementaldecoder(enc)()
            try:
                while chunk := stream.read(1 << 20):
                    dec.decode(chunk)
                dec.decode(b"", final=True)
            except UnicodeDecodeError:
                continue
            return enc
        return "latin-1"
    finally:
        stream.seek(start)


def _open(filename: str, source) -> tuple:
    """A binary stream on `source` (bytes, or a binary file read from where it stands), its
    encoding and its format."""
    stream = io.BytesIO(source) if isinstance(source, (bytes, bytearray)) else source
    if filename.lower().endswith((".xlsx", ".xls")):
        return stream, "", "table"
    encoding = _sniff_encoding(stream)
    start = stream.tell()
    head = stream.read(20000).decode(encoding, errors="replace")
    stream.seek(start)
    return stream, encoding, detect_format(filename, head)


def file_format(filename: str, source) -> str:
    """The format of an export: ris, nbib, wos, bibtex or table."""
    return _open(filename, source)[2]


def _decoded_lines(stream, encoding: str) -> Iterator[str]:
    text = io.TextIOWrapper(stream, encoding=encoding, newline=None)
    try:
        yield from text
    finally:
        text.detach()


def iter_file(filename: str, source) -> Iterator[dict]:
    """The normalised records of any supported export, one at a time, each with its "_format".
    `source` is the file's bytes or a binary file open on it. RIS, PubMed, Web of Science and
    CSV files are read as they stream, keeping only the columns read for a table, so that a
    large export never sits whole in memory; BibTeX and Excel files are read at once."""
    stream, encoding, fmt = _open(filename, source)
    if fmt == "table":
        records = iter_table(stream, filename, encoding)
    elif fmt == "bibtex":
        records = iter(parse_bibtex(stream.read().decode(encoding)))
    else:
        records = _ITERATORS[fmt](_decoded_lines(stream, encoding))
    for r in records:
        r["_format"] = fmt
        yield r


def parse_file(filename: str, data: bytes) -> list[dict]:
    """Parse any supported export. Returns a list of normalised records."""
    return list(iter_file(filename, data))


# ── Export ───────────────────────────────────────────────────────────────────────
_RIS_TYPES = {"article": "JOUR", "jour": "JOUR", "journal article": "JOUR", "book": "BOOK",
              "inbook": "CHAP", "incollection": "CHAP", "chap": "CHAP",
              "inproceedings": "CONF", "conference paper": "CONF", "conf": "CONF",
              "techreport": "RPRT", "report": "RPRT", "rprt": "RPRT", "phdthesis": "THES",
              "mastersthesis": "THES", "thes": "THES", "misc": "GEN"}


def to_ris(records) -> str:
    out = []
    for r in records:
        ty = _RIS_TYPES.get(str(r.get("type", "")).strip().lower(), "JOUR")
        lines = [f"TY  - {ty}"]
        for a in split_list(r.get("authors")):
            lines.append(f"AU  - {a}")
        for tag, field in (("TI", "title"), ("PY", "year"), ("JO", "journal"), ("VL", "volume"),
                           ("IS", "issue"), ("SP", "pages"), ("DO", "doi"), ("UR", "url"),
                           ("AB", "abstract"), ("PB", "publisher"), ("LA", "language"),
                           ("DB", "source_db")):
            v = str(r.get(field, "") or "").strip()
            if v:
                lines.append(f"{tag}  - {v}")
        for k in split_list(r.get("keywords")):
            lines.append(f"KW  - {k}")
        lines.append("ER  - ")
        out.append("\n".join(lines))
    return "\n\n".join(out) + ("\n" if out else "")


def to_csv(records, extra_fields=()) -> str:
    fields = list(RECORD_FIELDS) + [f for f in extra_fields if f not in RECORD_FIELDS]
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=fields, extrasaction="ignore")
    w.writeheader()
    for r in records:
        w.writerow({f: r.get(f, "") for f in fields})
    return buf.getvalue()
