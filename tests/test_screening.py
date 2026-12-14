import screening


def test_consensus():
    c = screening.consensus
    assert c({}) == "pending"
    assert c({"a": "include"}) == "include"
    assert c({"a": "include"}, required=2) == "pending"
    assert c({"a": "include", "b": "include"}, required=2) == "include"
    assert c({"a": "include", "b": "exclude"}, required=2) == "conflict"
    assert c({"a": "include", "b": "maybe"}, required=2) == "maybe"
    assert c({"a": "include", "b": "exclude", "consensus": "include"}, required=2) == "include"
    assert c({"a": "include", "b": "exclude"}, required=1) == "conflict"


def test_highlight():
    out = screening.highlight("Solar mini-grids in Kenya & Uganda", ["mini*", "Kenya"], ["Uganda"])
    assert "<mark" in out
    assert "&amp;" in out                       # escaped
    assert out.count("<mark") == 3
    assert "#CDE8D2" in out and "#F4D3D3" in out
    assert screening.highlight("plain", [], []) == "plain"
    assert screening.parse_keywords("solar, mini-grid; Africa\nsolar") == ["solar", "mini-grid", "Africa"]


def test_criteria_defaults_and_prompt():
    c = screening.criteria_with_defaults({"question": "Q?", "exclusion_reasons": [],
                                          "required_reviewers": "2"})
    assert c["required_reviewers"] == 2
    assert c["exclusion_reasons"] == screening.DEFAULT_EXCLUSION_REASONS
    rec = {"title": "T", "abstract": "A", "authors": "X", "year": "2020"}
    p = screening.build_screening_prompt(c, rec)
    assert "Q?" in p and "STUDY TEXT:" in p and "Title: T" in p and "Abstract: A" in p
    p2 = screening.build_screening_prompt(c, rec, stage="ft", full_text="BODY")
    assert "FULL TEXT:\nBODY" in p2


def test_the_prompt_carries_the_instructions_typed_for_the_run():
    rec = {"title": "T", "abstract": "A"}
    assert "ai_instructions" not in screening.criteria_with_defaults({})
    plain = screening.build_screening_prompt({"question": "Q?"}, rec)
    assert "ADDITIONAL INSTRUCTIONS" not in plain
    assert screening.build_screening_prompt({"question": "Q?"}, rec, instructions="  \n ") == plain
    # A text stored with the criteria (D-65, withdrawn) is not read.
    assert screening.build_screening_prompt({"question": "Q?", "ai_instructions": "Old."}, rec) == plain
    p = screening.build_screening_prompt({"question": "Q?"}, rec, instructions=" Keep sub-question 2. ")
    head, tail = p.split("ADDITIONAL INSTRUCTIONS FROM THE REVIEWER FOR THIS RUN")
    assert "EXCLUSION CRITERIA:" in head and "STUDY TEXT:" not in head
    assert ":\nKeep sub-question 2.\n\nIf you exclude" in tail and "STUDY TEXT:" in tail
    block = p[p.index("\n\nADDITIONAL INSTRUCTIONS"):p.index("\n\nIf you exclude")]
    labels = p[p.index(',\n "labels": ['):p.index("}\n\nSTUDY TEXT:")]
    # Nothing else changes in the prompt, but the labels the instructions may ask for (D-70).
    assert p.replace(block, "").replace(labels, "") == plain and '"labels"' not in plain
    most = screening.AI_INSTRUCTIONS_MAX
    long = screening.build_screening_prompt({}, rec, instructions="x" * (most + 50))
    assert "x" * most in long and "x" * (most + 1) not in long


def test_labels_are_put_only_when_the_instructions_name_them():
    note = "Put SQ1 on the cost studies and To  check when in doubt, never SQ10."
    raw = {"labels": ["sq1", "Invented", "to check", "SQ1", 7, "SQ", "x" * 80]}
    assert screening.labels_asked(raw, note) == ["SQ1", "To check"]
    assert screening.labels_asked('{"labels": ["sq1"]}', note) == ["SQ1"]
    assert screening.labels_asked(raw, "  ") == [] and screening.labels_asked({"labels": "SQ1"}, note) == []
    assert screening.labels_asked("not json", note) == [] and screening.labels_asked({}, note) == []
    assert screening.with_labels("", ["SQ1"]) == "SQ1"
    assert screening.with_labels("mine, sq1", ["SQ1", "To check"]) == "mine, sq1, To check"
    assert screening.with_labels("a; b", ["c"]) == "a; b; c" and screening.with_labels("a; b", ["B"]) == "a; b"


def test_parse_suggestion():
    s = screening.parse_suggestion('{"decision": "Exclude", "reason": "Language", "confidence": 1.7}')
    assert s == {"decision": "exclude", "reason": "Language", "rationale": "", "confidence": 1.0}
    assert screening.parse_suggestion("not json")["decision"] == "maybe"
    assert screening.parse_suggestion({"decision": "weird"})["decision"] == "maybe"
