"""
extraction_schema.py — Author-defined data extraction forms.

The review author decides which fields to extract (name, type, allowed values,
instruction for the AI). The schema lives in the project (JSON) and drives
three things: the AI prompt, the verification form and the export columns.

Field kinds:
    text       short free text                 number    a number (unit in the hint)
    sentences  one or two sentences            year      4-digit year
    yesno      yes | no                        enum      exactly one of `options`
    multi      one or more of `options`        list      free comma-separated list
    search     the study's search (filled in by the application)
    doi        the DOI link of the study's citation, else its link (filled in by the application)

A field can depend on the answer to a choice field (`when`): it then applies only to the
studies with one of the answers named (`applicable`).

    fields = extraction_schema.from_json(project["schema_json"])
    prompt = extraction_schema.build_prompt(fields, text, context=question)
    values, quotes = extraction_schema.clean_result(fields, llm_json)
    flags = extraction_schema.check_values(fields, values, quotes)
"""
from __future__ import annotations

import csv
import datetime as _dt
import io
import json
import re
import unicodedata

FIELD_KINDS = ["text", "sentences", "number", "year", "yesno", "enum", "multi", "list"]
# Kinds the application fills in itself, never asked of the AI, which a review adds to its form
# if it wants that column: "search", the search (imported file) a study belongs to (D-49), and
# "doi", the https://doi.org/ link of the DOI of the study's citation, which some PDFs do not
# print (D-52), or the link of a citation without a DOI (D-60).
AUTO_KINDS = ["search", "doi"]
KIND_LABELS = {
    "text": "Short text", "sentences": "Sentences (summary)", "number": "Number",
    "year": "Year", "yesno": "Yes / no", "enum": "Single choice", "multi": "Multiple choice",
    "list": "List (comma-separated)",
}

# A generic PICO-style starting point; the author edits or replaces it.
DEFAULT_SCHEMA = [
    {"name": "authors", "label": "Authors", "kind": "text", "options": [],
     "hint": "lead author followed by 'et al.' if more than two authors", "required": True},
    {"name": "year", "label": "Year", "kind": "year", "options": [], "hint": "", "required": True},
    {"name": "country", "label": "Country / setting", "kind": "list", "options": [],
     "hint": "countries or regions where the study took place", "required": True},
    {"name": "study_design", "label": "Study design", "kind": "enum",
     "options": ["experimental", "quasi-experimental", "observational", "modelling",
                 "qualitative", "review", "other"], "hint": "", "required": True},
    {"name": "population", "label": "Population", "kind": "sentences", "options": [],
     "hint": "who or what is studied", "required": False},
    {"name": "intervention", "label": "Intervention / exposure", "kind": "sentences",
     "options": [], "hint": "", "required": False},
    {"name": "comparator", "label": "Comparator", "kind": "text", "options": [],
     "hint": "", "required": False},
    {"name": "outcomes", "label": "Outcomes measured", "kind": "list", "options": [],
     "hint": "", "required": False},
    {"name": "sample_size", "label": "Sample size", "kind": "number", "options": [],
     "hint": "number of participants / units", "required": False},
    {"name": "key_result", "label": "Key result", "kind": "sentences", "options": [],
     "hint": "the main finding, directly, without 'The authors find that'", "required": True},
    {"name": "funding_declared", "label": "Funding declared", "kind": "yesno",
     "options": [], "hint": "", "required": False},
    {"name": "limitations", "label": "Limitations", "kind": "list", "options": [],
     "hint": "limitations acknowledged by the authors", "required": False},
]
# The words of the same form in French, by key: the reviews created in French start with them.
# The keys, which name the columns of the exports, are the same in both languages.
DEFAULT_SCHEMA_FR = {
    "authors": {"label": "Auteurs", "hint": "premier auteur suivi de « et al. » s'il y a plus de deux auteurs"},
    "year": {"label": "Année"},
    "country": {"label": "Pays ou contexte", "hint": "pays ou régions où l'étude a eu lieu"},
    "study_design": {"label": "Type d'étude",
                     "options": ["expérimentale", "quasi-expérimentale", "observationnelle", "modélisation",
                                 "qualitative", "revue", "autre"]},
    "population": {"label": "Population", "hint": "qui ou ce qui est étudié"},
    "intervention": {"label": "Intervention ou exposition"},
    "comparator": {"label": "Comparateur"},
    "outcomes": {"label": "Critères de jugement mesurés"},
    "sample_size": {"label": "Taille de l'échantillon", "hint": "nombre de participants ou d'unités"},
    "key_result": {"label": "Résultat principal",
                   "hint": "le résultat principal, directement, sans « Les auteurs montrent que »"},
    "funding_declared": {"label": "Financement déclaré"},
    "limitations": {"label": "Limites", "hint": "limites reconnues par les auteurs"},
}


def default_schema(locale: str = "en") -> list[dict]:
    """The form a review starts with, in the language it is created in."""
    words = DEFAULT_SCHEMA_FR if str(locale or "").startswith("fr") else {}
    form = [{**f, **words.get(f["name"], {})} for f in DEFAULT_SCHEMA]
    return [{**f, "options": list(f["options"])} for f in form]


def translate_schema(fields, locale: str = "en") -> tuple[list[dict], dict[str, dict[str, str]]]:
    """A form with the words of the default form that nobody changed put in another language:
    labels, instructions and options, one by one. Also returns, by field, the options that changed
    (old answer -> new answer), for the values already recorded with them; the conditions that
    name these answers (D-62) follow."""
    target = {f["name"]: f for f in default_schema(locale)}
    known = [{f["name"]: f for f in default_schema(lang)} for lang in ("en", "fr")]
    out, renamed = [], {}
    for f in fields:
        f = dict(f)
        to = target.get(f["name"])
        for one in known:
            was = one.get(f["name"])
            if not was or not to:
                continue
            for part in ("label", "hint"):
                if f.get(part) and f[part] == was[part]:
                    f[part] = to[part]
            names = {a: b for a, b in zip(was["options"], to["options"]) if a != b and a in (f.get("options") or [])}
            if names:
                renamed[f["name"]] = names
                f["options"] = list(dict.fromkeys(names.get(o, o) for o in f["options"]))
        out.append(f)
    for f in out:
        when = f.get("when")
        if when and when["field"] in renamed:
            answers = renamed[when["field"]]
            f["when"] = {"field": when["field"], "values": [answers.get(a, a) for a in when["values"]]}
    return out, renamed


def slugify(label: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", str(label or "").strip().lower()).strip("_")
    if not s:
        return "field"
    if s[0].isdigit():
        s = "f_" + s
    return s[:50]


def normalise_field(f: dict) -> dict:
    kind = str(f.get("kind", "text")).strip().lower()
    if kind not in FIELD_KINDS and kind not in AUTO_KINDS:
        kind = "text"
    opts = f.get("options", [])
    if isinstance(opts, str):
        opts = [o.strip() for o in re.split(r"[|;\n]", opts) if o.strip()]
    opts = [str(o).strip() for o in opts if str(o).strip()]
    label = str(f.get("label") or f.get("name") or "").strip()
    name = slugify(f.get("name") or label)
    required = f.get("required", False)
    if isinstance(required, str):
        required = required.strip().lower() in ("1", "true", "yes", "y", "oui")
    out = {"name": name, "label": label or name.replace("_", " ").capitalize(),
           "kind": kind, "options": opts, "hint": str(f.get("hint", "") or "").strip(),
           "required": bool(required)}
    # The searches (imported files) a field belongs to, when the form differs from one search
    # to another; absent, the field applies to every study.
    searches = f.get("searches") or []
    if isinstance(searches, str):
        searches = re.split(r"[|;,\s]+", searches)
    searches = list(dict.fromkeys(str(s).strip() for s in searches if str(s).strip()))[:50]
    if searches:
        out["searches"] = searches
    # The answer to a choice field the field depends on (D-62): `{"field": key, "values": [...]}`,
    # or the text a spreadsheet holds, `key = answer | answer`; absent, the field always applies.
    when = f.get("when")
    if isinstance(when, str):
        when = parse_when(when)
    if isinstance(when, dict) and str(when.get("field") or "").strip():
        answers = when.get("values") or []
        if isinstance(answers, str):
            answers = re.split(r"[|;,\n]", answers)
        answers = list(dict.fromkeys(str(a).strip() for a in answers if str(a).strip()))[:50]
        if answers:
            out["when"] = {"field": slugify(when["field"]), "values": answers}
    return out


def parse_when(text) -> dict | None:
    """A condition as a spreadsheet cell writes it, `extraction_level = full | light`: the key
    of a choice field, then the answers that keep the field."""
    m = re.match(r"\s*([^=:]+?)\s*[=:]\s*(.+)$", str(text or ""), re.S)
    if not m:
        return None
    return {"field": m.group(1), "values": [a.strip() for a in re.split(r"[|;,\n]", m.group(2)) if a.strip()]}


def when_text(f: dict) -> str:
    """The condition of a field as `parse_when` reads it, or "" when it has none."""
    when = f.get("when")
    return f"{when['field']} = {' | '.join(when['values'])}" if when else ""


def fields_for(fields, files) -> list[dict]:
    """The fields that apply to a study: those of every study, and those of the searches
    (imported files) it belongs to."""
    files = set(files or [])
    return [f for f in fields if not f.get("searches") or files & set(f["searches"])]


def applicable(fields, values: dict | None) -> list[dict]:
    """The fields that apply to a study given its answers (D-62): those without a condition,
    and those whose choice field has one of the answers named (any of them, for a multiple
    choice), compared as choices are (D-53). A field that depends on an answer not given
    yet, or on a field that is not among `fields`, is left out."""
    by_name = {f["name"]: f for f in fields}

    def met(f: dict) -> bool:
        when = f.get("when")
        if not when:
            return True
        source = by_name.get(when["field"])
        if source is None:
            return False
        raw = str((values or {}).get(when["field"], "") or "")
        given = re.split(r"[,;]", raw) if source["kind"] == "multi" else [raw]
        if source["kind"] == "yesno":
            given = [YES_NO.get(g.strip().lower(), g) for g in given]
        wanted = {_key(a) for a in when["values"]}
        return any(_key(g) in wanted for g in given if g.strip())

    return [f for f in fields if met(f)]


def validate_schema(fields) -> list[str]:
    errors, seen = [], set()
    if not fields:
        errors.append("The schema has no field.")
    for i, f in enumerate(fields, 1):
        if f["name"] in seen:
            errors.append(f"Field {i}: name '{f['name']}' is used twice.")
        seen.add(f["name"])
        if f["kind"] in ("enum", "multi") and len(f["options"]) < 2:
            errors.append(f"Field '{f['name']}': {f['kind']} needs at least two options.")
    # A condition names a choice field of the form, with no condition of its own, and answers
    # that field can have (D-62).
    by_name = {f["name"]: f for f in fields}
    for f in fields:
        when = f.get("when")
        if not when:
            continue
        source = by_name.get(when["field"])
        if source is None or source["name"] == f["name"] or source["kind"] not in ("enum", "multi", "yesno"):
            errors.append(f"Field '{f['name']}': its condition names '{when['field']}', which is not a choice "
                          "field (enum, multi or yesno) of the form.")
            continue
        if source.get("when"):
            errors.append(f"Field '{f['name']}': its condition names '{when['field']}', which has a condition itself.")
        answers = {_key(o) for o in (["yes", "no"] if source["kind"] == "yesno" else source["options"])}
        unknown = [a for a in when["values"] if _key(a) not in answers]
        if unknown:
            errors.append(f"Field '{f['name']}': {', '.join(unknown)} is not an answer of '{when['field']}'.")
    return errors


# ── Serialisation ────────────────────────────────────────────────────────────────
def to_json(fields) -> str:
    return json.dumps([normalise_field(f) for f in fields], ensure_ascii=False, indent=2)


def from_json(text) -> list[dict]:
    if not text:
        return [dict(f) for f in DEFAULT_SCHEMA]
    data = json.loads(text) if isinstance(text, str) else text
    if isinstance(data, dict):
        data = data.get("fields", [])
    return [normalise_field(f) for f in data if isinstance(f, dict)]


def to_csv(fields, search_names: dict | None = None) -> str:
    """The form as CSV; with `search_names` (import id -> file name), a "searches" column too,
    which `from_csv` reads back, as it does the "when" column of the conditions (D-62)."""
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["name", "label", "kind", "options", "hint", "required"]
               + (["searches"] if search_names is not None else []) + ["when"])
    for f in fields:
        row = [f["name"], f["label"], f["kind"], " | ".join(f["options"]), f["hint"], "yes" if f["required"] else "no"]
        if search_names is not None:
            row.append("; ".join(search_names.get(s, s) for s in f.get("searches", [])))
        w.writerow(row + [when_text(f)])
    return buf.getvalue()


# Column names a form read from a spreadsheet may use, in English or French (D-51), and the
# French names of the kinds.
HEADERS = {
    "name": "name", "key": "name", "clé": "name", "cle": "name", "nom": "name",
    "label": "label", "libellé": "label", "libelle": "label",
    "kind": "kind", "type": "kind",
    "options": "options", "options (a | b | c)": "options",
    "hint": "hint", "instruction": "hint", "instruction for the ai": "hint", "consigne": "hint",
    "consigne pour l'ia": "hint",
    "required": "required", "obligatoire": "required",
    "searches": "searches", "search": "searches", "requêtes": "searches", "requetes": "searches",
    "requête": "searches", "requete": "searches",
    "when": "when", "condition": "when", "applies when": "when", "si": "when",
}
KIND_ALIASES = {"texte": "text", "phrases": "sentences", "nombre": "number", "année": "year", "annee": "year",
                "oui/non": "yesno", "ouinon": "yesno", "liste": "list", "choix": "enum", "choix multiple": "multi",
                "requête": "search", "requete": "search"}


def from_rows(rows, warnings: list[str] | None = None, notes: list[dict] | None = None) -> list[dict]:
    """Fields from spreadsheet rows (dicts by column name, English or French names). Rows
    without a key or label are skipped; `searches` holds what the cells say (file names,
    separated by ";" or "|"); a condition reads `key = answer | answer` (D-62); an unknown
    kind is read as text and noted in `warnings`, and in `notes` as a code with its values, for
    an interface that writes its own sentence."""
    out = []
    for r in rows:
        r = {HEADERS.get(str(k).strip().lower(), str(k).strip().lower()): ("" if v is None else str(v)).strip()
             for k, v in r.items() if k is not None and str(k).strip()}
        if not (r.get("name") or r.get("label")):
            continue
        kind = KIND_ALIASES.get(r.get("kind", "").lower(), r.get("kind", "").lower())
        if kind and kind not in FIELD_KINDS and kind not in AUTO_KINDS and warnings is not None:
            warnings.append(f"Field '{r.get('name') or r.get('label')}': kind '{r['kind']}' is unknown, read as text")
            if notes is not None:
                notes.append({"code": "kind_unknown", "field": r.get("label") or r["name"], "value": r["kind"]})
        r["kind"] = kind or "text"
        r["searches"] = [s.strip() for s in re.split(r"[;|\n]", r.get("searches", "")) if s.strip()]
        out.append(normalise_field(r))
    return out


def from_csv(text: str, warnings: list[str] | None = None, notes: list[dict] | None = None) -> list[dict]:
    """A form from CSV text: comma, semicolon (as French spreadsheets write it) or tab."""
    text = text.lstrip("﻿")
    header = text.split("\n", 1)[0]                     # the separator is the one of the column names
    delimiter = max(",;\t", key=header.count)
    return from_rows(csv.DictReader(io.StringIO(text), delimiter=delimiter), warnings, notes)


def from_excel(data: bytes, warnings: list[str] | None = None, notes: list[dict] | None = None) -> list[dict]:
    """A form from an Excel workbook: its "fields" sheet when it has one (as in the extraction
    exports), else its first sheet."""
    import pandas as pd
    sheets = pd.read_excel(io.BytesIO(data), sheet_name=None, dtype=str)
    if not sheets:
        return []
    frame = next((df for name, df in sheets.items() if str(name).strip().lower() == "fields"), next(iter(sheets.values())))
    return from_rows(frame.fillna("").to_dict(orient="records"), warnings, notes)


def energy_template() -> list[dict]:
    """The 51-field energy-modelling schema (the project's origin), as an importable example."""
    import json
    from pathlib import Path
    rows = json.loads((Path(__file__).parent / "data" / "energy_template.json").read_text())
    out = []
    for name, kind, hint in rows:
        f = {"name": name, "label": name.replace("_", " ").capitalize(), "options": [], "hint": ""}
        if kind == "enum":
            f.update(kind="enum", options=list(hint))
        elif kind == "multi":
            f.update(kind="multi", options=list(hint))
        elif kind == "yesno":
            f.update(kind="yesno")
        elif kind == "ynp":
            f.update(kind="enum", options=["yes", "no", "partial"])
        elif kind == "year":
            f.update(kind="year", hint=hint)
        elif kind in ("iso", "list"):
            f.update(kind="list", hint=hint)
        elif kind == "sentences":
            f.update(kind="sentences", hint=hint)
        else:
            f.update(kind="text", hint=hint)
        out.append(normalise_field(f))
    return out


# ── Prompt ───────────────────────────────────────────────────────────────────────
def spec_line(f: dict) -> str:
    k, hint = f["kind"], f.get("hint", "")
    tail = f" — {hint}" if hint else ""
    if k == "enum":
        return f"- {f['name']}: choose ONE of: {' | '.join(f['options'])}{tail}"
    if k == "multi":
        return f"- {f['name']}: one or more (comma-separated) of: {' | '.join(f['options'])}{tail}"
    if k == "yesno":
        return f"- {f['name']}: yes | no{tail}"
    if k == "year":
        return f"- {f['name']}: 4-digit year{tail}"
    if k == "number":
        return f"- {f['name']}: a number (digits, decimal point allowed, no unit){tail}"
    if k == "list":
        return f"- {f['name']}: comma-separated list{tail}"
    if k == "sentences":
        return f"- {f['name']}: 1-2 short sentences{tail}"
    return f"- {f['name']}: short text{tail}"


def build_prompt(fields, text: str, context: str = "") -> str:
    specs = "\n".join(spec_line(f) for f in fields if f["kind"] not in AUTO_KINDS)
    ctx = f"\nContext of the review: {context.strip()}\n" if context and context.strip() else ""
    return f"""You are extracting structured data from a document for a systematic review.{ctx}
Extract ONLY what the text supports. If a field cannot be determined, use "" (empty string).

Return a SINGLE JSON object. For EVERY field below, return an object with:
  "value": the extracted value; for a field with options, one of them (or several, if allowed),
           copied exactly as written above
  "quote": a short verbatim snippet (< 25 words) from the text justifying it, or ""

FIELDS:
{specs}

STUDY TEXT:
{text}

Return ONLY the JSON object, no markdown fences, no commentary."""


def clean_result(fields, raw: dict) -> tuple[dict, dict]:
    """Split the model's {field: {value, quote}} answer into two flat dicts."""
    values, quotes = {}, {}
    raw = raw if isinstance(raw, dict) else {}
    for f in fields:
        if f["kind"] in AUTO_KINDS:                # filled in by the application, not the AI
            continue
        item = raw.get(f["name"], "")
        if isinstance(item, dict):
            v, q = item.get("value", ""), item.get("quote", "")
        else:
            v, q = item, ""
        if isinstance(v, (list, tuple)):
            v = ", ".join(str(x) for x in v)
        values[f["name"]] = " ".join(str(v if v is not None else "").split())
        quotes[f["name"]] = " ".join(str(q or "").split())
    return canonical(fields, values), quotes


def answer_tokens(fields) -> int:
    """The output tokens to allow for an extraction: room for every field's value and quote,
    so that a long form is not cut off (a cut answer loses its last fields)."""
    asked = sum(1 for f in fields if f["kind"] not in AUTO_KINDS)
    return min(16384, max(8192, 1024 + 200 * asked))


# ── Choice values ────────────────────────────────────────────────────────────────
YES_NO = {"yes": "yes", "no": "no", "y": "yes", "n": "no", "true": "yes", "false": "no", "oui": "yes", "non": "no"}


def _key(s) -> str:
    """A value compared loosely with the options: case, accents, spaces, hyphens and
    underscores aside."""
    s = "".join(c for c in unicodedata.normalize("NFKD", str(s)) if not unicodedata.combining(c))
    return re.sub(r"[\s_\-]+", " ", s.lower()).strip()


def canonical(fields, values: dict) -> dict:
    """The values of choice fields written as the options are (D-53): "capacity expansion" or
    "Capacity-expansion" becomes the option "Capacity expansion". A value that is no option
    is kept as it is, for the checks to flag it."""
    out = dict(values or {})
    for f in fields:
        v = out.get(f["name"])
        if not isinstance(v, str) or not v.strip():
            continue
        if f["kind"] == "yesno":
            out[f["name"]] = YES_NO.get(v.strip().lower(), v.strip())
        elif f["kind"] in ("enum", "multi"):
            by_key = {_key(o): o for o in f["options"]}
            if f["kind"] == "enum":
                out[f["name"]] = by_key.get(_key(v), v.strip())
            else:
                items = [x.strip() for x in re.split(r"[,;]", v) if x.strip()]
                out[f["name"]] = ", ".join(dict.fromkeys(by_key.get(_key(x), x) for x in items))
    return out


# ── Generic consistency checks (schema-driven) ────────────
# What a check says in English. An application that speaks another language has its own sentence
# for each code (`check`), with the same parameters.
CHECK_MESSAGES = {
    "required": "Required field is empty",
    "not_option": "'{value}' is not one of: {options}",
    "not_options": "Not allowed: {value}",
    "not_yes_no": "'{value}' should be yes or no",
    "not_year": "'{value}' is not a 4-digit year",
    "year_range": "Year {value} is outside the expected range",
    "not_number": "'{value}' does not look like a plain number",
    "no_quote": "No source quote, check the text",
}


def check(fields, values: dict, quotes: dict | None = None, typed=()) -> dict[str, dict]:
    """{field: {"severity", "code", ...}}: "error" is invalid, "warning" deserves a look; the
    code is a key of `CHECK_MESSAGES`, the rest what its sentence needs. A field that does not
    apply to the study, given its answers, is not checked (D-62). `typed` names the fields a
    person filled in: they had the text before them, so no quote is asked for."""
    quotes, typed = quotes or {}, set(typed)
    found: dict[str, dict] = {}
    this_year = _dt.date.today().year

    def flag(name: str, severity: str, code: str, **params) -> None:
        found[name] = {"severity": severity, "code": code, **params}

    for f in applicable(fields, values):
        name, kind = f["name"], f["kind"]
        if kind in AUTO_KINDS:
            continue
        val = str(values.get(name, "") or "").strip()
        if not val:
            if f.get("required"):
                flag(name, "error", "required")
            continue
        keys = {_key(o) for o in f["options"]}
        if kind == "enum" and _key(val) not in keys:
            flag(name, "error", "not_option", value=val, options=", ".join(f["options"]))
        elif kind == "multi":
            bad = [x.strip() for x in re.split(r"[,;]", val) if x.strip() and _key(x) not in keys]
            if bad:
                flag(name, "error", "not_options", value=", ".join(bad))
        elif kind == "yesno" and val.lower() not in ("yes", "no"):
            flag(name, "error", "not_yes_no", value=val)
        elif kind == "year":
            if not re.fullmatch(r"\d{4}", val):
                flag(name, "error", "not_year", value=val)
            elif not (1900 <= int(val) <= this_year + 50):
                flag(name, "warning", "year_range", value=val)
        elif kind == "number":
            if not re.fullmatch(r"[-+]?\d[\d\s,]*(\.\d+)?", val):
                flag(name, "warning", "not_number", value=val)
        if name not in found and name not in typed and not str(quotes.get(name, "")).strip() \
                and (kind in ("enum", "yesno", "multi") or f.get("required")):
            flag(name, "warning", "no_quote")
    return found


def check_message(found: dict) -> str:
    """A check of `check`, in English."""
    return CHECK_MESSAGES[found["code"]].format(**found)


def check_values(fields, values: dict, quotes: dict | None = None, typed=()) -> dict:
    """{field: (severity, message)}: the checks of `check` with their English sentence."""
    return {name: (c["severity"], check_message(c)) for name, c in check(fields, values, quotes, typed).items()}


def summarise(flags: dict) -> tuple[int, int]:
    errors = sum(1 for s, _ in flags.values() if s == "error")
    return errors, len(flags) - errors


# ── Running an extraction ────────────────────────────────────────────────────────
def extract_pdf(fields, pdf_path: str, api_key: str, provider: str, model: str,
                context: str = "") -> tuple[dict, dict, str]:
    """PDF -> text -> LLM -> (values, quotes, text). Raises on unreadable PDFs."""
    from krinea_core import llm, pdftext
    text = pdftext.extract_text(pdf_path)
    if len(text) < 500:
        raise ValueError("Extracted text too short — PDF may be scanned (needs OCR).")
    raw, _usage = llm.call_json(build_prompt(fields, text, context), provider, api_key, model,
                                purpose="extraction", max_tokens=answer_tokens(fields), max_retries=2)
    values, quotes = clean_result(fields, raw)
    return values, quotes, text
