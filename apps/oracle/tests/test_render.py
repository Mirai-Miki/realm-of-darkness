"""Unit tests for on-demand PyMuPDF page-to-PNG visual verification rendering."""

from __future__ import annotations

from pathlib import Path

from helpers import make_synthetic_pdf

from realm_oracle.core.config import db_path_for_edition, detect_metadata
from realm_oracle.core.render import render_page_to_png
from realm_oracle.ingest.indexer import ingest_books


def test_render_page_to_png_writes_valid_png(tmp_path: Path) -> None:
    """Rendering by printed page produces a valid non-empty PNG file."""
    rel = Path("5th/w5/Corebook.pdf")
    pdf_path = tmp_path / "notes" / "books" / rel
    make_synthetic_pdf(
        pdf_path,
        [f"Page {i} content" for i in range(1, 13)],
        toc=[[1, "Rules", 3]],
        page_offset=2,
    )
    meta = detect_metadata(rel)
    assert meta.edition == "5th"

    summary = ingest_books(
        edition="5th",
        engine="pymupdf",
        skip_embed=True,
        workspace_root=tmp_path,
    )
    assert summary.indexed_books == 1

    out = render_page_to_png(
        "5th",
        "Corebook",
        1,
        system="w5",
        page_type="printed",
        dpi=100,
        db_path_override=db_path_for_edition("5th", tmp_path),
        books_root_override=tmp_path / "notes" / "books",
        output_dir_override=tmp_path / "rendered",
    )
    png_file = Path(out["png_path"])
    assert png_file.exists()
    assert png_file.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n"
    assert out["pdf_page"] == 3
    assert out["printed_page"] == 1
