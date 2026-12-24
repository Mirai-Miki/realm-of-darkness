"""Unit tests for de-hyphenation, glyph normalization, and crash-proof FTS5 parsing."""

from __future__ import annotations

import pytest

from realm_oracle.core.text_clean import (
    build_fts_queries,
    clean_heading,
    clean_page_text,
    clean_table_markdown,
    dehyphenate,
    dehyphenate_inline,
    is_running_noise_block,
    merge_cross_block_hyphen,
    normalize_glyphs,
    repair_ligature_spaces,
)


def test_dehyphenate_repairs_pdf_wraps_and_preserves_compounds() -> None:
    """Soft wrap hyphens must rejoin while genuine compounds keep their hyphen."""
    raw = "Super-\nficial damage and genera-\ntion. They re -\nalize Willpow-\ner."
    assert dehyphenate(raw) == "Superficial damage and generation. They realize Willpower."

    compounds = "A non-\nlethal attack against a Thin-\nBlood or five-\ndot merit."
    cleaned = dehyphenate(compounds)
    assert "non-lethal" in cleaned
    assert "five-dot" in cleaned


def test_normalize_glyphs_fixes_bullets_ligatures_and_keeps_dots() -> None:
    """Broken bullet chars become Markdown lists while inline dot ratings stay intact."""
    raw = "ƒ Add \ufb01rst specialty\n■ Gain Merit •••\nUse\u2002fl\ufb02ow."
    norm = normalize_glyphs(raw)
    assert "- Add first specialty" in norm
    assert "- Gain Merit •••" in norm
    assert "flflow" in norm


def test_clean_heading_strips_embedded_newlines() -> None:
    """Multi-line bookmark titles must collapse to clean single-line strings."""
    assert clean_heading("Creatures and\n  Dangers\t\nSummary") == "Creatures and Dangers Summary"


def test_clean_page_text_pipeline() -> None:
    """Combined page cleaner handles glyphs and soft hyphens together."""
    raw = "ƒ Disci-\npline bonus: \ufb01ve dice"
    assert clean_page_text(raw) == "- Discipline bonus: five dice"


def test_dehyphenate_inline_and_clean_table_markdown() -> None:
    """Inline space-hyphens in Docling table cells repair while preserving compounds."""
    raw = "1 point of Super- ficial damage to hu- man targets; effec- tive single- shot weapon."
    cleaned = dehyphenate_inline(raw)
    assert "Superficial" in cleaned
    assert "human" in cleaned
    assert "effective" in cleaned
    assert "single-shot" in cleaned

    table_md = (
        "| Level | Effect |\n"
        "| --- | --- |\n"
        "| 0 | 1 point of Super- ficial damage, \ufb01ve- dot limit |"
    )
    table_clean = clean_table_markdown(table_md)
    assert "| 0 | 1 point of Superficial damage, five-dot limit |" in table_clean
    assert table_clean.count("\n") == 2


def test_normalize_glyphs_pua_dots_controls_and_watermarks() -> None:
    """PUA dots/checkboxes normalize cleanly, Spanish ¡ stays, and buyer watermarks drop."""
    raw = (
        "V5-Sabbat.pdf-renegadegames.com-#a11397-103\n"
        "Visit www.renegadegames.com for credits.\n"
        "Strength \uf0a1\uf0a1\uf0a1 Health \uf0a8\uf0a8 "
        "Done \uf0fc Box \uf06f End \uf06e Dot \uf06c\n"
        "Charisma ¡¡¡¡¡ ¡Hola! Index\x08\ufffd\ufffd\ufffd 42"
    )
    norm = normalize_glyphs(raw)
    assert "#a11397" not in norm
    assert "www.renegadegames.com" in norm
    assert "○○○" in norm
    assert "☐☐" in norm
    assert "✓" in norm
    assert "☐" in norm
    assert "■" in norm
    assert "●" in norm
    assert "Charisma ○○○○○" in norm
    assert "¡Hola!" in norm
    assert "\x08" not in norm
    assert "\ufffd" not in norm


def test_merge_cross_block_hyphen_and_running_noise() -> None:
    """Cross-block soft hyphens rejoin while respecting compound prefixes and noise checks."""
    assert merge_cross_block_hyphen("Test Per-", "suasion now.") == ("Test Persuasion", "now.")
    assert merge_cross_block_hyphen("A non-", "lethal blow") == ("A non-lethal", "blow")
    assert merge_cross_block_hyphen("re -", "alize") == ("realize", "")
    assert merge_cross_block_hyphen("Normal text.", "Next block") is None

    assert is_running_noise_block("1 0")
    assert is_running_noise_block("2 1 6")
    assert is_running_noise_block("C L A N S")
    assert is_running_noise_block("C O R E B O O K")
    assert not is_running_noise_block("Blood Potency")
    assert not is_running_noise_block("I am here")


def test_repair_ligature_spaces_and_pua_ascii_and_c1() -> None:
    """Ligature-split words rejoin cleanly, PUA ASCII decodes, repeated glyphs stay intact."""
    assert repair_ligature_spaces("fi nd diffi culty refl exive infl uence fl esh") == (
        "find difficulty reflexive influence flesh"
    )
    assert repair_ligature_spaces("take it off the table and stuff of legends") == (
        "take it off the table and stuff of legends"
    )
    assert repair_ligature_spaces("sci-fi novel and wifi signal") == "sci-fi novel and wifi signal"

    raw = (
        "\uf04e\uf061\uf06d\uf065\uf03a Alice  "
        "Boxes: \uf06f\uf06f\uf06f  Arrow: \uf0e0  Dot: \uf09f  C1:\x88\x98ok"
    )
    norm = normalize_glyphs(raw)
    assert "Name: Alice" in norm
    assert "☐☐☐" in norm
    assert "→" in norm
    assert "●" in norm
    assert "\x88" not in norm
    assert "\x98" not in norm


def test_strip_fffc_and_collapse_double_bullets() -> None:
    """Object replacement chars strip cleanly and chained Docling bullets collapse."""
    assert clean_heading("Characters > Discipline Powers > \ufffcDominate") == (
        "Characters > Discipline Powers > Dominate"
    )
    raw = (
        "Power:\n- ■ ■ Cost: One Rouse Check\n■ ▪ Dice Pool: Dexterity + Athletics\nKeep ●●● inline"
    )
    norm = normalize_glyphs(raw)
    assert "\ufffc" not in norm
    assert "- Cost: One Rouse Check" in norm
    assert "- Dice Pool: Dexterity + Athletics" in norm
    assert "- ■" not in norm
    assert "Keep ●●● inline" in norm


@pytest.mark.parametrize(
    "raw_query",
    [
        "blood-potency",
        "non-lethal damage",
        "AND OR NOT NEAR",
        '"unclosed quote test',
        '"" ""',
        "!!! ??? ---",
        '"Rouse Check" frenzy',
    ],
)
def test_build_fts_queries_never_produces_invalid_syntax(raw_query: str) -> None:
    """All adversarial queries must yield valid or empty FTS5 expressions."""
    plan = build_fts_queries(raw_query)
    if plan.strict_query:
        assert plan.strict_query.count('"') % 2 == 0
    if plan.prefix_query:
        assert plan.prefix_query.count('"') % 2 == 0


def test_build_fts_queries_hyphenated_phrase_and_prefix() -> None:
    """Hyphenated tokens convert to quoted phrase literals for safe FTS5 matching."""
    plan = build_fts_queries("blood-potency")
    assert plan.strict_query == '"blood potency"'
    assert "blood" in plan.terms
    assert "potency" in plan.terms
