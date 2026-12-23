"""Reusable test helpers for building synthetic born-digital PDFs."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pymupdf


def make_synthetic_pdf(
    path: Path,
    pages_text: list[str],
    *,
    toc: list[list[Any]] | None = None,
    page_offset: int = 0,
) -> Path:
    """Create a born-digital PDF with optional bookmarks and printed margin page numbers."""
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open()
    try:
        for idx, body in enumerate(pages_text):
            page = doc.new_page(width=612, height=792)
            printed = (idx + 1) - page_offset
            if printed >= 1:
                page.insert_text((300, 36), str(printed), fontsize=10)
            page.insert_text((72, 120), body, fontsize=11)
        if toc:
            doc.set_toc(toc)
        doc.save(str(path))
    finally:
        doc.close()
    return path
