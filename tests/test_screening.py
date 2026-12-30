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
    # At full text there is nothing further to read: the AI settles, or names what is missing (D-84).
    settle = "Answer \"maybe\" only when a criterion that decides the matter cannot be settled"
    assert settle in p2.split("STUDY TEXT:")[0] and settle not in p
    assert all("ever exclude a study only because information is missing" in x for x in (p, p2))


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
    assert p.replace(block, "") == plain                # nothing else changes in the prompt
    most = screening.AI_INSTRUCTIONS_MAX
    long = screening.build_screening_prompt({}, rec, instructions="x" * (most + 50))
    assert "x" * most in long and "x" * (most + 1) not in long


def test_parse_suggestion():
    s = screening.parse_suggestion('{"decision": "Exclude", "reason": "Language", "confidence": 1.7}')
    assert s == {"decision": "exclude", "reason": "Language", "rationale": "", "confidence": 1.0}
    assert screening.parse_suggestion("not json")["decision"] == "maybe"
    assert screening.parse_suggestion({"decision": "weird"})["decision"] == "maybe"
