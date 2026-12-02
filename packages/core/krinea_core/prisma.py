"""
prisma.py — PRISMA 2020 flow diagram as SVG, following the official templates
(prisma-statement.org, CC BY 4.0): white boxes with black borders, black
arrows with triangular heads, Arial 9 pt, rounded phase bands "Identification /
Screening / Included" and column headers in the template's light blue. Boxes
are a little wider than the template's and grow with their text (D-58).

    svg = prisma.render_svg(counts, variant="new_v2", lang="en")

Variants: new_v1 (databases and registers only), new_v2 (+ other methods),
updated_v1 / updated_v2 (updated reviews, with the previous-version column).
`counts` is the dict produced by the application (identified, by_source,
duplicates_removed, screened, ta_excluded, sought, not_retrieved, assessed,
ft_excluded, ft_excluded_reasons, included …). Missing keys read as 0.
"""
from __future__ import annotations

import html
import re
import unicodedata

VARIANTS = ("new_v1", "new_v2", "updated_v1", "updated_v2")
PX = 96                           # inches -> pixels, as in the Word templates
BAND_FILL = "#9DC3E6"             # Office "Blue, Accent 5, Lighter 40 %" used by the templates
FONT = "Arial, Helvetica, sans-serif"
FONT_PX = 12                      # 9 pt
BOX_W = round(2.5 * PX)           # 240 px: wider than the template's 198 px, so that source names
                                  # and exclusion reasons break over fewer lines
PREV_W = round(1.9 * PX)          # the "previous studies" column of updated reviews
BAND_W = round(0.287 * PX)        # 28 px
ROW_H = {"id": round(1.36 * PX), "one": round(0.576 * PX), "inc": round(0.792 * PX)}
GAP_X = round(0.66 * PX)          # horizontal gap between boxes, as in the template
MARGIN = 12

_L = {
    "en": {
        "id_header_db": "Identification of studies via databases and registers",
        "id_header_other": "Identification of studies via other methods",
        "id_header_db_new": "Identification of new studies via databases and registers",
        "id_header_other_new": "Identification of new studies via other methods",
        "prev_header": "Previous studies",
        "identification": "Identification", "screening": "Screening", "included": "Included",
        "identified": "Records identified from:", "databases": "Databases", "registers": "Registers",
        "removed": "Records removed before screening:",
        "dup": "Duplicate records removed", "auto": "Records marked as ineligible by automation tools",
        "other_removed": "Records removed for other reasons",
        "screened": "Records screened", "excluded": "Records excluded",
        "sought": "Reports sought for retrieval", "not_retrieved": "Reports not retrieved",
        "assessed": "Reports assessed for eligibility", "reports_excluded": "Reports excluded:",
        "included_studies": "Studies included in review", "included_reports": "Reports of included studies",
        "new_included_studies": "New studies included in review", "new_included_reports": "Reports of new included studies",
        "total_studies": "Total studies included in review", "total_reports": "Reports of total included studies",
        "prev_studies": "Studies included in previous version of review",
        "prev_reports": "Reports of studies included in previous version of review",
        "other_identified": "Records identified from:", "websites": "Websites", "organisations": "Organisations",
        "citation": "Citation searching", "n": "n",
    },
    "fr": {
        "id_header_db": "Identification des études via bases de données et registres",
        "id_header_other": "Identification des études via d'autres méthodes",
        "id_header_db_new": "Identification des nouvelles études via bases de données et registres",
        "id_header_other_new": "Identification des nouvelles études via d'autres méthodes",
        "prev_header": "Études précédentes",
        "identification": "Identification", "screening": "Sélection", "included": "Inclusion",
        "identified": "Notices identifiées depuis :", "databases": "Bases de données", "registers": "Registres",
        "removed": "Notices retirées avant la sélection :",
        "dup": "Doublons retirés", "auto": "Notices jugées inéligibles par des outils automatiques",
        "other_removed": "Notices retirées pour d'autres raisons",
        "screened": "Notices triées", "excluded": "Notices exclues",
        "sought": "Rapports recherchés", "not_retrieved": "Rapports non récupérés",
        "assessed": "Rapports évalués pour éligibilité", "reports_excluded": "Rapports exclus :",
        "included_studies": "Études incluses dans la revue", "included_reports": "Rapports des études incluses",
        "new_included_studies": "Nouvelles études incluses", "new_included_reports": "Rapports des nouvelles études incluses",
        "total_studies": "Total des études incluses", "total_reports": "Rapports du total des études incluses",
        "prev_studies": "Études incluses dans la version précédente",
        "prev_reports": "Rapports des études de la version précédente",
        "other_identified": "Notices identifiées depuis :", "websites": "Sites web", "organisations": "Organisations",
        "citation": "Recherche de citations", "n": "n",
    },
}


_NBSP = "\u00a0"
LINE_H = FONT_PX + 3              # one line of text
PAD_X, PAD_Y = 7, 7               # between a box's border and its text

# Advance widths of Arial (thousandths of the font size): a box is as tall as its text needs,
# so lines are measured rather than counted in characters. Accented letters measure as their
# base letter, anything else as a digit.
_WIDTHS = {**dict.fromkeys(" !,./:;I[\\]ft", 278), **dict.fromkeys("ijl", 222), **dict.fromkeys("()-r`", 333),
           **dict.fromkeys("ckssvxyzJ", 500), **dict.fromkeys("FTZ", 611), **dict.fromkeys("ABEKPSVXY&", 667),
           **dict.fromkeys("CDHNRUw", 722), **dict.fromkeys("GOQ", 778), **dict.fromkeys("Mm", 833),
           **dict.fromkeys("+<=>~", 584), "L": 556, "W": 944, "%": 889, "@": 1015, "'": 191, '"': 355, "*": 389,
           "|": 260, "{": 334, "}": 334, "^": 469, _NBSP: 278}
_SAFETY = 1.04                    # a little room for a fallback font, wider than Arial


def _text_w(text: str) -> float:
    """The width in pixels of a line of text, at the diagram's font size."""
    plain = unicodedata.normalize("NFD", text)
    units = sum(_WIDTHS.get(ch, 556) for ch in plain if not unicodedata.combining(ch))
    return units * FONT_PX / 1000 * _SAFETY


def _wrap(text: str, max_w: float) -> list[str]:
    """`text` broken into lines no wider than `max_w` pixels; a word wider than a line is cut."""
    # keep "(n = 1234)" on one line, as the template does
    text = re.sub(r"\((n = [^)]*)\)", lambda m: "(" + m.group(1).replace(" ", _NBSP) + ")", text)
    lines, cur = [], ""
    for word in (w for w in text.split(" ") if w):                   # NBSP is not a separator
        while _text_w(word) > max_w and len(word) > 1:
            if cur:
                lines.append(cur)
                cur = ""
            cut = next((i for i in range(len(word) - 1, 1, -1) if _text_w(word[:i]) <= max_w), 1)
            lines.append(word[:cut])
            word = word[cut:]
        if cur and _text_w(f"{cur} {word}") > max_w:
            lines.append(cur)
            cur = word
        else:
            cur = f"{cur} {word}".strip()
    if cur:
        lines.append(cur)
    return lines or [""]


def _fit(lines: list[str], w: int) -> list[str]:
    """The lines of a box `w` wide, wrapped to its inner width."""
    return [piece for ln in lines for piece in _wrap(str(ln), w - 2 * PAD_X)]


def _height(lines: list[str], w: int, least: int = 0) -> int:
    """The height a box `w` wide needs for its text, never less than `least`."""
    return max(least, LINE_H * len(_fit(lines, w)) + 2 * PAD_Y)


class _Canvas:
    def __init__(self):
        self.parts: list[str] = []
        self.w = 0
        self.h = 0

    def box(self, x: int, y: int, w: int, h: int, lines: list[str], fill: str = "#FFFFFF",
            rounded: bool = False, align: str = "left") -> tuple[int, int, int, int]:
        self.w, self.h = max(self.w, x + w), max(self.h, y + h)
        rx = ' rx="6" ry="6"' if rounded else ""
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{fill}" stroke="#000" '
                          f'stroke-width="1"{rx}/>')
        wrapped = _fit(lines, w)
        ty = y + (h - LINE_H * len(wrapped)) / 2 + FONT_PX - 1
        for piece in wrapped:
            tx = x + PAD_X if align == "left" else x + w / 2
            anchor = "start" if align == "left" else "middle"
            self.parts.append(f'<text x="{tx:.1f}" y="{ty:.1f}" font-family="{FONT}" font-size="{FONT_PX}" '
                              f'text-anchor="{anchor}">{html.escape(piece)}</text>')
            ty += LINE_H
        return x, y, w, h

    def band(self, x: int, y_top: int, y_bottom: int, label: str) -> None:
        h = y_bottom - y_top
        cx, cy = x + BAND_W / 2, y_top + h / 2
        self.parts.append(f'<rect x="{x}" y="{y_top}" width="{BAND_W}" height="{h}" fill="{BAND_FILL}" '
                          f'stroke="#000" stroke-width="1" rx="6" ry="6"/>')
        self.parts.append(f'<text x="{cx:.1f}" y="{cy:.1f}" font-family="{FONT}" font-size="{FONT_PX}" '
                          f'text-anchor="middle" dominant-baseline="middle" '
                          f'transform="rotate(-90 {cx:.1f} {cy:.1f})">{html.escape(label)}</text>')
        self.w, self.h = max(self.w, x + BAND_W), max(self.h, y_bottom)

    def arrow(self, x1: float, y1: float, x2: float, y2: float) -> None:
        self.parts.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="#000" '
                          f'stroke-width="1" marker-end="url(#arrow)"/>')

    def elbow(self, x1: float, y1: float, x2: float, y2: float) -> None:
        """Right-angle connector: horizontal to x2, then vertical to y2."""
        self.parts.append(f'<polyline points="{x1:.1f},{y1:.1f} {x2:.1f},{y1:.1f} {x2:.1f},{y2:.1f}" fill="none" '
                          f'stroke="#000" stroke-width="1" marker-end="url(#arrow)"/>')

    def svg(self) -> str:
        w, h = self.w + MARGIN, self.h + MARGIN
        head = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
                f'font-family="{FONT}">'
                '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" '
                'orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#000"/></marker></defs>'
                f'<rect width="{w}" height="{h}" fill="#FFFFFF"/>')
        return head + "".join(self.parts) + "</svg>"


def _n(c: dict, key: str) -> int:
    try:
        return int(c.get(key, 0) or 0)
    except (TypeError, ValueError):
        return 0


def render_svg(counts: dict, variant: str = "new_v1", lang: str = "en") -> str:
    """The flow diagram of `counts`. Every box is at least as tall as in the template and as
    tall as its text needs: a row takes the height of its tallest box, and the rows below move
    down, so that long source names or exclusion reasons never run out of their box."""
    if variant not in VARIANTS:
        raise ValueError(f"variant must be one of {VARIANTS}")
    L = _L.get(lang, _L["en"])
    c = counts or {}
    updated, other = variant.startswith("updated"), variant.endswith("v2")
    cv = _Canvas()
    N = L["n"]

    def n(label: str, key: str) -> str:
        return f"{L[label]} ({N} = {_n(c, key)})"

    # Columns (left to right): [previous] | identified | removed/excluded | [other identified | other not retrieved]
    prev_w = PREV_W
    x = MARGIN + BAND_W + 14
    col_prev = x if updated else None
    if updated:
        x += prev_w + 18
    col1 = x
    col2 = col1 + BOX_W + GAP_X
    col3 = col2 + BOX_W + GAP_X if other else None
    col4 = col3 + BOX_W + GAP_X if other else None
    wide = 2 * BOX_W + GAP_X

    # What each box says
    sources = c.get("by_source") or {}
    identified = [L["identified"], f"{L['databases']} ({N} = {_n(c, 'identified')})", f"{L['registers']} ({N} = 0)"]
    if sources and len(sources) <= 6:
        identified = [L["identified"]] + [f"{k} ({N} = {v})" for k, v in sources.items()]
    removed = [L["removed"], n("dup", "duplicates_removed"), n("auto", "automation_excluded"), n("other_removed", "other_removed")]
    other_identified = [L["other_identified"], n("websites", "other_websites"), n("organisations", "other_organisations"),
                        n("citation", "other_citation")]
    previous = [n("prev_studies", "previous_studies"), n("prev_reports", "previous_reports")]
    reasons = c.get("ft_excluded_reasons") or {}
    excluded = [L["reports_excluded"]] + [f"{k} ({N} = {v})" for k, v in reasons.items()]
    if not reasons:
        excluded += [f"Reason {i} ({N} = 0)" for i in (1, 2, 3)]
    other_excluded = [L["reports_excluded"], f"Reason 1 ({N} = 0)", f"Reason 2 ({N} = 0)"]
    headers = [(col1, wide, L["id_header_db_new"] if updated else L["id_header_db"])]
    if other:
        headers.append((col3, wide, L["id_header_other_new"] if updated else L["id_header_other"]))
    if updated:
        headers.append((col_prev, prev_w, L["prev_header"]))
    if updated:
        included = [n("new_included_studies", "included"), n("new_included_reports", "reports_included")]
    else:
        included = [n("included_studies", "included"), n("included_reports", "reports_included")]
    total = [f"{L['total_studies']} ({N} = {_n(c, 'included') + _n(c, 'previous_studies')})",
             f"{L['total_reports']} ({N} = {_n(c, 'reports_included') + _n(c, 'previous_reports')})"]

    def row(least: int, *boxes: list[str], w: int = BOX_W) -> int:
        """The height of a row: the template's, or that of its tallest box."""
        return max(_height(lines, w, least) for lines in boxes)

    # Heights, then rows from top to bottom
    h_head = max(_height([label], w, 28) for _, w, label in headers)
    h_id = row(ROW_H["id"], identified, removed, *([other_identified] if other else []))
    if updated:
        h_id = max(h_id, _height(previous, prev_w))
    h_scr = row(ROW_H["one"], [n("screened", "screened")], [n("excluded", "ta_excluded")])
    h_sought = row(ROW_H["one"], [n("sought", "sought")], [n("not_retrieved", "not_retrieved")],
                   *([[n("sought", "other_sought")], [n("not_retrieved", "other_not_retrieved")]] if other else []))
    h_assessed = row(ROW_H["one"], [n("assessed", "assessed")], *([[n("assessed", "other_assessed")]] if other else []))
    h_excl = row(max(round(1.24 * PX), h_assessed), excluded)
    h_excl_other = row(max(round(1.24 * PX), h_assessed), other_excluded)
    h_inc = row(ROW_H["inc"], included, *([total] if updated else []))
    y_head = MARGIN
    y_id = y_head + h_head + 10
    y_scr = y_id + h_id + 40
    y_sought = y_scr + h_scr + 36
    y_assessed = y_sought + h_sought + 36
    y_inc = y_assessed + (max(h_excl, h_excl_other) if other else h_excl) + 40
    mid1 = col1 + BOX_W / 2

    # Headers
    for hx, hw, label in headers:
        cv.box(hx, y_head, hw, h_head, [label], fill=BAND_FILL, rounded=True, align="center")

    # Identification row
    cv.box(col1, y_id, BOX_W, h_id, identified)
    cv.box(col2, y_id, BOX_W, h_id, removed)
    cv.arrow(col1 + BOX_W, y_id + h_id / 2, col2, y_id + h_id / 2)
    if other:
        cv.box(col3, y_id, BOX_W, h_id, other_identified)
    if updated:
        cv.box(col_prev, y_id, prev_w, h_id, previous)
    cv.band(MARGIN, y_id, y_id + h_id, L["identification"])

    # Screening rows
    cv.box(col1, y_scr, BOX_W, h_scr, [n("screened", "screened")])
    cv.box(col2, y_scr, BOX_W, h_scr, [n("excluded", "ta_excluded")])
    cv.arrow(mid1, y_id + h_id, mid1, y_scr)
    cv.arrow(col1 + BOX_W, y_scr + h_scr / 2, col2, y_scr + h_scr / 2)
    cv.box(col1, y_sought, BOX_W, h_sought, [n("sought", "sought")])
    cv.box(col2, y_sought, BOX_W, h_sought, [n("not_retrieved", "not_retrieved")])
    cv.arrow(mid1, y_scr + h_scr, mid1, y_sought)
    cv.arrow(col1 + BOX_W, y_sought + h_sought / 2, col2, y_sought + h_sought / 2)
    cv.box(col1, y_assessed, BOX_W, h_assessed, [n("assessed", "assessed")])
    cv.box(col2, y_assessed, BOX_W, h_excl, excluded)
    cv.arrow(mid1, y_sought + h_sought, mid1, y_assessed)
    cv.arrow(col1 + BOX_W, y_assessed + h_assessed / 2, col2, y_assessed + h_assessed / 2)
    if other:
        mid3 = col3 + BOX_W / 2
        cv.box(col3, y_sought, BOX_W, h_sought, [n("sought", "other_sought")])
        cv.box(col4, y_sought, BOX_W, h_sought, [n("not_retrieved", "other_not_retrieved")])
        cv.arrow(mid3, y_id + h_id, mid3, y_sought)
        cv.arrow(col3 + BOX_W, y_sought + h_sought / 2, col4, y_sought + h_sought / 2)
        cv.box(col3, y_assessed, BOX_W, h_assessed, [n("assessed", "other_assessed")])
        cv.box(col4, y_assessed, BOX_W, h_excl_other, other_excluded)
        cv.arrow(mid3, y_sought + h_sought, mid3, y_assessed)
        cv.arrow(col3 + BOX_W, y_assessed + h_assessed / 2, col4, y_assessed + h_assessed / 2)
    cv.band(MARGIN, y_scr, y_inc - 40, L["screening"])

    # Included
    cv.box(col1, y_inc, BOX_W, h_inc, included)
    band_bottom = y_inc + h_inc
    if updated:
        y_total = y_inc + h_inc + 36
        cv.box(col1, y_total, BOX_W, h_inc, total)
        cv.arrow(mid1, y_inc + h_inc, mid1, y_total)
        cv.elbow(col_prev + prev_w / 2, y_id + h_id, col_prev + prev_w / 2, y_total + h_inc / 2)
        cv.arrow(col_prev + prev_w / 2, y_total + h_inc / 2, col1, y_total + h_inc / 2)
        band_bottom = y_total + h_inc
    cv.arrow(mid1, y_assessed + h_assessed, mid1, y_inc)
    if other:
        cv.elbow(col3 + BOX_W / 2, y_assessed + h_assessed, col3 + BOX_W / 2, y_inc + h_inc / 2)
        cv.arrow(col3 + BOX_W / 2, y_inc + h_inc / 2, col1 + BOX_W, y_inc + h_inc / 2)
    cv.band(MARGIN, y_inc, band_bottom, L["included"])
    return cv.svg()
