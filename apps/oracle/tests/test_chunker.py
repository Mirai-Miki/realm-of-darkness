"""Unit tests for rule-aware chunking, table atomicity, and contextual headers."""

from __future__ import annotations

from realm_oracle.core.chunker import (
    ExtractedBlock,
    ExtractedPage,
    chunk_page_blocks,
    format_contextual_embedding_text,
)


def test_chunk_page_keeps_tables_atomic_and_extracts_headers() -> None:
    """Tables must emit as dedicated intact chunks and structured TableRecord rows."""
    table_md = (
        "| Level | Surge | Mended |\n| --- | --- | --- |\n| 1 | +1 die | 1 |\n| 2 | +1 die | 2 |"
    )
    page = ExtractedPage(
        pdf_page=218,
        printed_page=216,
        printed_label="216",
        blocks=[
            ExtractedBlock(kind="heading", text="Blood Potency", level=2),
            ExtractedBlock(kind="text", text="Overview text for Blood Potency."),
            ExtractedBlock(kind="table", text=table_md, caption="Blood Potency Table"),
            ExtractedBlock(kind="text", text="Closing paragraph after table."),
        ],
    )
    page_md, chunks, tables = chunk_page_blocks(page, "The Blood > Blood Potency")

    assert table_md in page_md
    assert len(tables) == 1
    assert tables[0].caption == "Blood Potency Table"
    assert tables[0].headers == "Level | Surge | Mended"
    assert tables[0].markdown == table_md

    table_chunks = [c for c in chunks if c.has_table]
    assert len(table_chunks) == 1
    assert table_md in table_chunks[0].content


def test_chunk_page_splits_long_prose_on_headings() -> None:
    """Long prose followed by a new rule heading must split cleanly into separate chunks."""
    long_prose = " ".join(["word"] * 150)
    page = ExtractedPage(
        pdf_page=10,
        printed_page=8,
        printed_label="8",
        blocks=[
            ExtractedBlock(kind="heading", text="Power One", level=3),
            ExtractedBlock(kind="text", text=long_prose),
            ExtractedBlock(kind="heading", text="Power Two", level=3),
            ExtractedBlock(kind="text", text="Short description of power two."),
        ],
    )
    _, chunks, _ = chunk_page_blocks(page, "Disciplines > Auspex", target_words=200)
    assert len(chunks) == 2
    assert "Power One" in chunks[0].content
    assert "Power Two" in chunks[1].content


def test_contextual_embedding_header_format() -> None:
    """Contextual embedding prefix includes edition, system, book, breadcrumb, and page."""
    text = format_contextual_embedding_text(
        "5th", "v5", "Core Book", "The Blood > Blood Potency", 216, "Add 1 die."
    )
    assert text.startswith("[5th/v5] Core Book | The Blood > Blood Potency | p. 216\n")
    assert text.endswith("Add 1 die.")


def test_chunk_page_captures_pre_table_banner_headers_and_cleans_cells() -> None:
    """Short dark-banner text blocks above a table become searchable headers and chunk context."""
    table_md = (
        "| 0 | None | 1 point of Super- ficial damage |\n"
        "| --- | --- | --- |\n"
        "| 1 | 1 die | 1 point of Super- ficial damage |"
    )
    page = ExtractedPage(
        pdf_page=218,
        printed_page=216,
        printed_label="216",
        blocks=[
            ExtractedBlock(kind="text", text="This introductory sentence ends with a period."),
            ExtractedBlock(kind="text", text="blood"),
            ExtractedBlock(kind="text", text="potency blood surge damage"),
            ExtractedBlock(kind="text", text="mended (per rouse)"),
            ExtractedBlock(kind="table", text=table_md, caption=""),
        ],
    )
    _, chunks, tables = chunk_page_blocks(page, "The Blood")

    assert len(tables) == 1
    assert "blood potency blood surge damage mended (per rouse)" in tables[0].headers
    assert "introductory sentence" not in tables[0].headers
    assert "Superficial" in tables[0].markdown
    assert "Super- ficial" not in tables[0].markdown

    table_chunks = [c for c in chunks if c.has_table]
    assert len(table_chunks) == 1
    assert "blood potency blood surge damage mended (per rouse)" in table_chunks[0].content
    assert "Superficial" in table_chunks[0].content


def test_chunk_page_merges_cross_block_hyphens_and_drops_noise() -> None:
    """Adjacent text blocks with trailing hyphens join cleanly and running noise drops."""
    page = ExtractedPage(
        pdf_page=12,
        printed_page=10,
        printed_label="10",
        blocks=[
            ExtractedBlock(kind="text", text="C L A N S"),
            ExtractedBlock(kind="text", text="1 0"),
            ExtractedBlock(kind="text", text="Use Per-"),
            ExtractedBlock(kind="text", text="suasion to convince the guard."),
        ],
    )
    page_md, chunks, _ = chunk_page_blocks(page, "Skills")
    assert "C L A N S" not in page_md
    assert "Persuasion" in page_md
    assert "Per-\n\nsuasion" not in page_md
    assert len(chunks) == 1


def test_chunk_page_ignores_callout_captions_folds_headings_and_skips_index_tables() -> None:
    """Callout headings don't overwrite table captions, orphan headings fold, Index skips."""
    tbl = "| 0 | Add 1 die |\n| --- | --- |\n| 1 | Add 2 dice |"
    page = ExtractedPage(
        pdf_page=63,
        printed_page=63,
        printed_label="63",
        blocks=[
            ExtractedBlock(kind="heading", text="Blood Potency", level=2),
            ExtractedBlock(kind="heading", text="DESIGNER'S COMMENT:", level=3),
            ExtractedBlock(kind="table", text=tbl, caption=""),
        ],
    )
    _, chunks, tables = chunk_page_blocks(page, "Errata")
    assert len(tables) == 1
    assert tables[0].caption == "Blood Potency"
    assert len([c for c in chunks if not c.has_table]) == 0

    idx_page = ExtractedPage(
        pdf_page=152,
        printed_page=150,
        printed_label="150",
        blocks=[
            ExtractedBlock(kind="heading", text="INDEX", level=1),
            ExtractedBlock(kind="table", text="| A | B |\n| --- | --- |\n| Alpha, 1 | Beta, 2 |"),
        ],
    )
    idx_md, idx_chunks, idx_tables = chunk_page_blocks(idx_page, "INDEX")
    assert "Alpha, 1" in idx_md
    assert idx_tables == []
    assert [c for c in idx_chunks if c.has_table] == []


def test_chunk_page_skips_embedded_character_sheet_tables() -> None:
    """Embedded fill-in-the-blank and dot-grid sheet tables stay out of tables_fts."""
    sheet_md = (
        "| Trait | Rating |\n"
        "| --- | --- |\n"
        "| Strength ____________ | OOOOO |\n"
        "| Dexterity ____________ | OOOOO |\n"
        "| Stamina ____________ | OOOOO |"
    )
    page = ExtractedPage(
        pdf_page=128,
        printed_page=128,
        printed_label="128",
        blocks=[
            ExtractedBlock(kind="heading", text="humanity blood potency OOOOOOOOOO", level=2),
            ExtractedBlock(kind="table", text=sheet_md, caption=""),
        ],
    )
    page_md, chunks, tables = chunk_page_blocks(page, "Character Sheet")
    assert "Strength" in page_md
    assert tables == []
    assert [c for c in chunks if c.has_table] == []


def test_chunk_page_skips_table_of_contents_tables() -> None:
    """TOC tables stay readable in page_md but are excluded from tables and table chunks."""
    toc_md = "| Chapter | Page |\n| --- | --- |\n| Introduction | 12 |\n| Rules | 120 |"
    page = ExtractedPage(
        pdf_page=6,
        printed_page=6,
        printed_label="6",
        blocks=[
            ExtractedBlock(kind="heading", text="Table of Contents", level=2),
            ExtractedBlock(kind="table", text=toc_md, caption="Table of Contents"),
        ],
    )
    page_md, chunks, tables = chunk_page_blocks(page, "Front Matter > Table of Contents")
    assert "Introduction" in page_md
    assert tables == []
    assert [c for c in chunks if c.has_table] == []

    short_page = ExtractedPage(
        pdf_page=7,
        printed_page=7,
        printed_label="7",
        blocks=[ExtractedBlock(kind="table", text=toc_md, caption="Contents")],
    )
    short_md, short_chunks, short_tables = chunk_page_blocks(short_page, "Contents")
    assert "Rules" in short_md
    assert short_tables == []
    assert [c for c in short_chunks if c.has_table] == []
