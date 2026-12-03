"""The counts of the highlight keywords: the shortcut that makes them quick counts exactly what
the plain pattern counts, and the counts kept between requests follow the records."""
import random
import re

from krinea_api.services import screening as scr
from tests.conftest import register
from tests.test_dedup_choice import _import, _records

# Characters the shortcut treats apart, written as escapes so that no editor alters them.
DOTTED_I, DOTLESS_I, LONG_S, KELVIN = "İ", "ı", "ſ", "K"


def _plain_counts(texts: list[str], kws: list[str]) -> list[dict]:
    """The counts as they were first written: every keyword tried on every text."""
    return [{"keyword": kw, "n": sum(1 for t in texts if scr._kw_regex(kw).search(t))} for kw in kws]


KEYWORDS = [
    "heron", "Heron", "HERON", "her*", "*ron", "h*n", "he*o*", "*", "**", "a*", "*a", "grey heron",
    "grey  heron", "reed-bed", "reed-bed*", "reed*bed", "CO2", "co2", "kWh", "K", "k", "i", "I", "s", "S",
    "is", "it", "sit*", "kiss", "c++", "a.b", "(nest)", "100%", "-", "_", "x_y", "7", "nest 7", "étang",
    "Étang", "ét*", "naïve", "straße", "σ", "σ-nest", f"{DOTLESS_I}s{DOTLESS_I}",
    f"{DOTTED_I}stanbul", "istanbul", f"{LONG_S}it", f"{KELVIN}elp", "kelp", "kelp*", "*kelp", "ke*p forest",
]

TEXTS = [
    "", "\n\n", "A grey heron stands in the reed-bed.", "GREY HERON\nReed-Bed survey\nheron; kelp",
    "Herons (plural) and heronries", "the greyheron", "grey\nheron", "grey  heron", "reed bed", "reedbed",
    "reed-beds", "CO2 and kWh", "co2kwh", "k", "K", KELVIN, f"{KELVIN}elp forest", "KELP FOREST", "kelp-forest",
    "Kelpie", "is it", "IS IT", f"{DOTLESS_I}s {DOTLESS_I}t", f"{DOTTED_I}s {DOTTED_I}t", f"k{DOTTED_I}ss",
    f"k{DOTLESS_I}ss", f"ki{LONG_S}s", f"{LONG_S}it down", "SIT down", "sitting", f"{DOTTED_I}STANBUL",
    f"{DOTTED_I}stanbul", "Istanbul", "istanbul", f"{DOTLESS_I}stanbul", "c++ and a.b", "axb", "(nest)", "nest",
    "100% sure", "100 %", "x_y", "x-y", "_", "-", "nest 7", "nest 77", "7", "ÉTANG", "étang",
    "un étang", "etang", "NAÏVE", "naive", "STRASSE", "Straße", "Σ", "ς", "Σ-NEST",
    "ΟΔΟΣ-nest", "héron", "heroné", "éheron", "he ron", "h n", "h-n", "hn",
]


def test_fast_counts_are_the_plain_counts():
    assert scr._counts(TEXTS, KEYWORDS) == _plain_counts(TEXTS, KEYWORDS)
    # The same on texts and keywords drawn at random from characters that tell the two apart.
    rng = random.Random(20261203)
    letters = f"abiIkKsS1_ -.\néÉσΣς{DOTTED_I}{DOTLESS_I}{LONG_S}{KELVIN}"
    texts = ["".join(rng.choice(letters) for _ in range(rng.randint(0, 14))) for _ in range(400)]
    kws = ["".join(rng.choice(letters.replace("\n", "*")) for _ in range(rng.randint(1, 4))) for _ in range(300)]
    assert scr._counts(texts, kws) == _plain_counts(texts, kws)
    assert sum(c["n"] for c in scr._counts(texts, kws)) > 1000          # the comparison is not an empty one


def test_lower_casing_is_safe_outside_three_characters():
    """What the shortcut rests on, checked on every character: ignoring case, an ASCII character
    matches the characters that lower-case to it and three more; lower-casing keeps the length of
    a text and what counts as a word character."""
    points = [c for c in range(0x110000) if not 0xD800 <= c <= 0xDFFF]
    every = "".join(map(chr, points))
    lowers_to: dict[str, set[str]] = {}
    for ch in every:
        lowers_to.setdefault(ch.lower(), set()).add(ch)

    apart: dict[str, set[str]] = {}
    for a in map(chr, range(128)):
        matched = set(re.findall(re.escape(a), every, re.I))
        assert lowers_to[a.lower()] <= matched
        if matched - lowers_to[a.lower()]:
            apart[a.lower()] = matched - lowers_to[a.lower()]
    assert apart == {"i": {DOTTED_I, DOTLESS_I}, "s": {LONG_S}}
    assert set().union(*apart.values()) == set(scr._NO_SHORTCUT)

    assert [ch for ch in every if len(ch.lower()) != 1] == [DOTTED_I]
    word = re.compile(r"\w")
    assert [ch for ch in every if ch != DOTTED_I and bool(word.match(ch)) != bool(word.match(ch.lower()))] == []


NOTES = """TY  - JOUR
AU  - Larch, A.
TI  - Grey herons nesting in a restored reed bed
PY  - 2021
AB  - Twelve nests were followed over two seasons; the herons fed on the nearby pond.
ER  -

TY  - JOUR
AU  - Alder, B.
TI  - Pond depth and the return of amphibians
PY  - 2020
AB  - Newts and frogs came back to the pond once it was deepened.
KW  - pond
ER  -
"""

MORE = """TY  - JOUR
AU  - Rowan, C.
TI  - A heron count along a canal
PY  - 2023
AB  - Counts made from a towpath at dawn.
ER  -
"""


def test_counts_are_kept_until_the_records_or_the_keywords_change(client, monkeypatch):
    register(client, "kw-counts@example.org", "Counts")
    rid = client.post("/reviews", json={"title": "Kept counts"}).json()["id"]
    file_a = _import(client, rid, "notes.ris", NOTES, "Scopus")
    client.patch(f"/reviews/{rid}", json={"criteria": {"highlight_include": ["heron*", "pond"], "highlight_exclude": ["canal"]}})

    counted: list[list[str]] = []
    plain = scr._counts
    monkeypatch.setattr(scr, "_counts", lambda texts, kws: counted.append(list(kws)) or plain(texts, kws))

    def counts(query: str = "") -> dict:
        kw = client.get(f"/reviews/{rid}/keywords{query}").json()
        return {k["keyword"]: k["n"] for k in kw["include"] + kw["exclude"]}

    # Counted once, then served as kept.
    assert counts() == {"heron*": 1, "pond": 2, "canal": 0}
    assert counts() == {"heron*": 1, "pond": 2, "canal": 0}
    assert counted == [["heron*", "pond", "canal"]]

    # A keyword added: the only one counted, and once when it stands in both lists.
    client.patch(f"/reviews/{rid}", json={"criteria": {"highlight_include": ["heron*", "pond", "nest*"], "highlight_exclude": ["canal", "nest*"]}})
    kw = client.get(f"/reviews/{rid}/keywords").json()
    assert kw["include"][2] == kw["exclude"][1] == {"keyword": "nest*", "n": 1}
    assert counted[1:] == [["nest*"]]
    client.patch(f"/reviews/{rid}", json={"criteria": {"highlight_include": ["heron*", "pond"], "highlight_exclude": ["canal"]}})
    assert counts() == {"heron*": 1, "pond": 2, "canal": 0} and len(counted) == 2

    # Records added: everything is counted again, on the records as they are.
    _import(client, rid, "more.ris", MORE, "PubMed")
    assert counts() == {"heron*": 2, "pond": 2, "canal": 1}
    assert counts() == {"heron*": 2, "pond": 2, "canal": 1}
    assert counted[2:] == [["heron*", "pond", "canal"]]

    # A title edited to the same length: the stamp of the records cannot see it, the edit says it.
    rec = next(r for r in _records(client, rid) if r["title"].startswith("Pond depth"))
    assert client.patch(f"/reviews/{rid}/records/{rec['id']}", json={"title": rec["title"].replace("Pond", "Fond")}).status_code == 200
    assert counts() == {"heron*": 2, "pond": 2, "canal": 1}          # still in its abstract and keywords
    assert len(counted) == 4
    assert client.patch(f"/reviews/{rid}/records/{rec['id']}", json={"abstract": rec["abstract"].replace("pond", "fond")}).status_code == 200
    assert counts() == {"heron*": 2, "pond": 2, "canal": 1} and len(counted) == 5     # the KW line still says it
    # A label does not touch the text: nothing is counted again.
    client.patch(f"/reviews/{rid}/records/{rec['id']}", json={"labels": "checked"})
    assert counts() == {"heron*": 2, "pond": 2, "canal": 1} and len(counted) == 5

    # The keywords of one search are kept apart from those of the review.
    client.put(f"/reviews/{rid}/imports/{file_a}/keywords", json={"include": ["heron*"], "exclude": []})
    for _ in range(2):
        kw = client.get(f"/reviews/{rid}/keywords?import_id={file_a}").json()
        assert kw["search"]["include"] == [{"keyword": "heron*", "n": 1}]
        assert {k["keyword"]: k["n"] for k in kw["include"]} == {"heron*": 2, "pond": 2}
    assert counted[5:] == [["heron*"]]

    # Forgetting the counts of a review drops every set of its records.
    scr.forget_keyword_counts(rid)
    assert not [key for key in scr._KEPT if key[0] == rid]
