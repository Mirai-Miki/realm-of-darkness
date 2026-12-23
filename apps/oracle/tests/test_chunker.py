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
