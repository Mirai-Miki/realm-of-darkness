"""Unit tests for printed page offsets, hierarchical outlines, and PyMuPDF extraction."""

from __future__ import annotations

from pathlib import Path

import pymupdf as fitz
from helpers import make_synthetic_pdf

from realm_oracle.core.config import detect_metadata
from realm_oracle.ingest.extractor import (
    build_hierarchical_sections,
    detect_printed_page_offset,
    extract_book_pymupdf,
)


def test_detect_printed_page_offset_from_margins(tmp_path: Path) -> None:
    """Modal offset detector must recover exact pdf_page - printed_page offset."""
    pdf = make_synthetic_pdf(
        tmp_path / "offset.pdf",
        [f"Body text for page {i}." for i in range(1, 21)],
        page_offset=2,
    )
    doc = fitz.open(str(pdf))
    try:
        offset, labels = detect_printed_page_offset(doc)
    finally:
        doc.close()
    assert offset == 2
    assert labels[0][0] is None
    assert labels[2][0] == 1
    assert labels[19][0] == 18


def test_build_hierarchical_sections_fixes_end_pages() -> None:
    """Chapters must span all nested children and the final section must reach page_count."""
    raw = [
        ("Chapter One\nBasics", 3, 0),
        ("Attributes", 4, 1),
        ("Skills", 8, 1),
        ("Chapter Two: Rules", 12, 0),
        ("Rage Checks", 15, 1),
    ]
    sections = build_hierarchical_sections(raw, page_count=20, page_offset=2, source="outline")

    ch1 = sections[0]
    assert ch1["title"] == "Chapter One Basics"
    assert ch1["pdf_start_page"] == 3
    assert ch1["pdf_end_page"] == 11
    assert ch1["printed_start_page"] == 1
    assert ch1["printed_end_page"] == 9

    skills = sections[2]
    assert skills["breadcrumb"] == "Chapter One Basics > Skills"
    assert skills["pdf_end_page"] == 11

    ch2 = sections[3]
    assert ch2["pdf_start_page"] == 12
    assert ch2["pdf_end_page"] == 20

    rage = sections[4]
    assert rage["pdf_start_page"] == 15
    assert rage["pdf_end_page"] == 20
    assert rage["printed_start_page"] == 13
    assert rage["printed_end_page"] == 18


def test_extract_book_pymupdf_synthetic_pdf(tmp_path: Path) -> None:
    """Fallback PyMuPDF extractor outputs canonical schema with bookmarks and offsets."""
    rel = Path("5th/w5/Corebook.pdf")
    pdf = make_synthetic_pdf(
        tmp_path / rel,
        ["Cover", "Credits", "Rage Check rules: 1d10 vs Difficulty 6.", "Forms summary."],
        toc=[[1, "Chapter Five: Rules", 3], [2, "Rage Checks", 3]],
        page_offset=2,
    )
    meta = detect_metadata(rel)
    payload = extract_book_pymupdf(pdf, str(rel).replace("\\", "/"), meta)

    assert payload["edition"] == "5th"
    assert payload["system"] == "w5"
    assert payload["book_role"] == "core"
    assert payload["page_count"] == 4
    assert len(payload["sections"]) == 2
    assert payload["sections"][0]["pdf_end_page"] == 4
    assert any("Rage Check" in b["text"] for b in payload["pages"][2]["blocks"])
