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
    normalize_glyphs,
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
