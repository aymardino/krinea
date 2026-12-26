"""The PRISMA diagram fits its text (krinea_core.prisma): every box is as tall as its lines
need, whatever the length of the source names and of the exclusion reasons, and no box runs
into another."""
import datetime as dt
import xml.etree.ElementTree as ET

import pytest

from krinea_core import prisma

NS = "{http://www.w3.org/2000/svg}"
COUNTS = {
    "identified": 1656, "by_source": {"Exploratory search (6 and 7 October)": 382, "Scopus": 1274},
    "duplicates_removed": 171, "screened": 1485, "ta_excluded": 488, "sought": 82, "not_retrieved": 5,
    "assessed": 77, "ft_excluded": 26, "included": 24, "reports_included": 24,
    "ft_excluded_reasons": {
        "No long term modelling": 8,
        "Scale outside the scope (building design, plan or micro grid ..., and local scale)": 7,
        "A method without application to the main problem of the review": 6,
        "Wrong method": 5,
    },
}
LONG = dict(COUNTS, by_source={"A register with a very long name, as registers sometimes have": 9000, "Scopus": 12},
            ft_excluded_reasons={f"Reason number {i}, with a wording long enough to break over lines": 20 - i for i in range(13)})


def _parts(svg: str):
    root = ET.fromstring(svg)
    rects = [tuple(float(r.get(k, 0)) for k in ("x", "y", "width", "height")) for r in root.iter(f"{NS}rect")][1:]   # less the background
    texts = [(float(t.get("x")), float(t.get("y")), t.text or "", t.get("text-anchor"), bool(t.get("transform")))
             for t in root.iter(f"{NS}text")]
    return rects, texts


@pytest.mark.parametrize("variant", prisma.VARIANTS)
@pytest.mark.parametrize("lang", ["en", "fr"])
@pytest.mark.parametrize("counts", [COUNTS, LONG, {}], ids=["usual", "long", "empty"])
def test_every_line_sits_inside_its_box(variant, lang, counts):
    rects, texts = _parts(prisma.render_svg(counts, variant=variant, lang=lang))
    assert texts
    for x, y, text, anchor, turned in texts:
        inside = [r for r in rects if r[0] <= x <= r[0] + r[2] and r[1] <= y <= r[1] + r[3]]
        assert len(inside) == 1, text
        bx, by, bw, bh = inside[0]
        width = prisma._text_w(text)
        if turned:                                   # the label of a band, read from bottom to top
            assert width <= bh, text
            continue
        assert by < y - prisma.FONT_PX + 1 and y + 3 < by + bh, text          # top and bottom of the line
        assert (x + width if anchor == "start" else x + width / 2) < bx + bw, text
    for i, a in enumerate(rects):                    # and no box runs into another
        for b in rects[i + 1:]:
            assert a[0] + a[2] <= b[0] or b[0] + b[2] <= a[0] or a[1] + a[3] <= b[1] or b[1] + b[3] <= a[1]


def test_a_box_grows_with_its_text_and_the_rows_below_move_down():
    def excluded_box(counts):
        rects, texts = _parts(prisma.render_svg(counts))
        x, y = next((x, y) for x, y, text, *_ in texts if text.startswith("Reports excluded"))
        box = next(r for r in rects if r[0] <= x <= r[0] + r[2] and r[1] <= y <= r[1] + r[3])
        return box, max(r[1] + r[3] for r in rects)
    (usual, bottom), (long, long_bottom) = excluded_box(COUNTS), excluded_box(LONG)
    assert usual[3] >= round(1.24 * prisma.PX)                   # never less than the template's
    assert long[3] > 2 * usual[3] and long_bottom - bottom == pytest.approx(long[3] - usual[3], abs=45)
    assert excluded_box({})[0][3] == round(1.24 * prisma.PX)


def test_lines_break_by_width_and_keep_the_count_whole():
    assert prisma._wrap("Wrong outcome (n = 12)", 100) == ["Wrong outcome", "(n = 12)"]
    assert prisma._text_w("WWWW") > prisma._text_w("iiii") * 3
    cut = prisma._wrap("x" * 60, 100)                             # a word wider than a line is cut
    assert len(cut) > 1 and "".join(cut) == "x" * 60 and all(prisma._text_w(piece) <= 100 for piece in cut)


def test_names_are_escaped_once():
    svg = prisma.render_svg(dict(COUNTS, by_source={"R&D <base>": 3}, ft_excluded_reasons={"Cost & price": 1}))
    assert "R&amp;D &lt;base&gt;" in svg and "Cost &amp; price" in svg and "&amp;amp;" not in svg


DAY = dt.date(2026, 8, 1)
LEFT = dict(COUNTS, ta_pending=12, ta_maybe=3, ta_conflict=1, ft_maybe=2)


def test_the_note_says_what_is_left_and_disappears_once_all_is_settled():
    assert prisma.provisional_note(COUNTS, DAY, "en") == ""
    assert prisma.unsettled(LEFT) == 18
    assert prisma.provisional_note(LEFT, DAY, "en").replace("\u00a0", " ") == (
        "Provisional diagram, 1 August 2026. Title and abstract screening: 12 awaiting a decision, "
        "3 marked “Maybe” to settle, 1 conflict to settle. Full text: 2 marked “Maybe” to settle.")
    assert prisma.provisional_note(LEFT, DAY, "fr").replace("\u00a0", " ") == (
        "Diagramme provisoire au 1er août 2026. Tri sur titre et résumé : 12 en attente de décision, "
        "3 « Peut-être » à trancher, 1 conflit à trancher. Texte intégral : 2 « Peut-être » à trancher.")


def test_the_note_says_that_duplicates_are_left_to_check():
    def note(lang, **left):
        return prisma.provisional_note(COUNTS, DAY, lang, **left).replace("\u00a0", " ")
    assert note("en", pairs=1) == "Provisional diagram, 1 August 2026. Duplicates: 1 pair to check."
    assert note("fr", pairs=3, not_compared=40) == ("Diagramme provisoire au 1er août 2026. "
                                                    "Doublons : 40 notices pas encore comparées, 3 paires à vérifier.")


@pytest.mark.parametrize("variant", prisma.VARIANTS)
@pytest.mark.parametrize("lang", ["en", "fr"])
def test_the_note_stands_above_the_diagram(variant, lang):
    note = prisma.provisional_note(LEFT, DAY, lang)
    plain, noted = (prisma.render_svg(LEFT, variant=variant, lang=lang, note=n) for n in ("", note))
    before, after = _parts(plain), _parts(noted)
    added = len(after[1]) - len(before[1])
    # Its lines come first, all of the note, above the first box and within the width.
    lines = [t for t in after[1] if t[2] and t[1] < min(r[1] for r in after[0])]
    assert added >= 1 and " ".join(t[2] for t in lines).replace("\u00a0", " ") == note.replace("\u00a0", " ")
    width = float(ET.fromstring(noted).get("viewBox").split()[2])
    assert all(t[0] + prisma._text_w(t[2]) <= width for t in lines)
    # The diagram itself only moves down.
    down = {round(b[1] - a[1], 2) for a, b in zip(before[0], after[0])}
    assert len(before[0]) == len(after[0]) and len(down) == 1 and down.pop() > 0


def test_names_are_said_in_the_language_of_the_diagram():
    counts = dict(COUNTS, by_source={prisma.UNNAMED: 5, "Scopus": 3},
                  ft_excluded_reasons={"Wrong outcome": 2, "Critère de jugement inadapté": 1, prisma.NO_REASON: 4, "Méthode maison": 1})
    fr, en = prisma.localised(counts, "fr"), prisma.localised(counts, "en")
    assert fr["by_source"] == {"Base non précisée": 5, "Scopus": 3}
    assert fr["ft_excluded_reasons"] == {"Critère de jugement inadapté": 3, "Sans motif": 4, "Méthode maison": 1}
    assert en["ft_excluded_reasons"] == {"Wrong outcome": 3, "No reason given": 4, "Méthode maison": 1}
    svg = prisma.render_svg(counts, lang="fr").replace("\u00a0", " ")
    assert "Base non précisée" in svg and "Sans motif" in svg and "unspecified" not in svg and "Wrong outcome" not in svg


def test_the_default_reasons_are_those_a_review_starts_with():
    from krinea_core import screening
    assert [en for en, _ in prisma.DEFAULT_REASONS] == list(screening.DEFAULT_EXCLUSION_REASONS)
