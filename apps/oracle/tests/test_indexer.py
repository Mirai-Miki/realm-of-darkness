"""Unit tests for incremental SHA-256 caching, reindexing, and deleted-book pruning."""

from __future__ import annotations

from pathlib import Path

from helpers import make_synthetic_pdf

from realm_oracle.core.catalog import get_catalog
from realm_oracle.ingest.indexer import ingest_books, reindex_from_cache


def test_incremental_ingest_skips_unchanged_and_prunes_deleted(tmp_path: Path) -> None:
    """Second ingest skips unchanged PDFs; deleting a PDF prunes it from the edition DB."""
    books = tmp_path / "notes" / "books" / "5th" / "v5"
    p1 = make_synthetic_pdf(books / "Book One.pdf", ["Alpha rules"], page_offset=0)
    p2 = make_synthetic_pdf(books / "Book Two.pdf", ["Beta rules"], page_offset=0)
    assert p1.exists() and p2.exists()

    first = ingest_books(edition="5th", engine="pymupdf", skip_embed=True, workspace_root=tmp_path)
    assert first.extracted == 2
    assert first.indexed_books == 2

    second = ingest_books(edition="5th", engine="pymupdf", skip_embed=True, workspace_root=tmp_path)
    assert second.extracted == 0
    assert second.skipped_cached == 2
    assert second.indexed_books == 0

    # Delete Book Two and re-run full edition sweep -> must prune it cleanly.
    p2.unlink()
    third = ingest_books(edition="5th", engine="pymupdf", skip_embed=True, workspace_root=tmp_path)
    assert third.pruned_books == 1
    cat = get_catalog(
        "5th",
        db_path_override=tmp_path / ".cache" / "oracle" / "db" / "5th.db",
    )
    assert [r["book"] for r in cat] == ["Book One.pdf"]


def test_reindex_from_cache_rebuilds_without_pdfs(temp_workspace: Path) -> None:
    """Stage-2 reindex rebuilds edition DB purely from cached JSON files."""
    summary = reindex_from_cache(edition="5th", skip_embed=True, workspace_root=temp_workspace)
    assert summary.indexed_books == 4
