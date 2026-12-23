"""On-demand PyMuPDF page-to-PNG renderer for visual ground-truth verification."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Literal, cast

from realm_oracle.core.config import (
    Edition,
    books_root,
    db_path_for_edition,
    render_dir,
    validate_edition_system,
)
from realm_oracle.core.schema import open_edition_db


def _safe_filename_part(value: str) -> str:
    """Restrict generated PNG filenames to portable ASCII characters."""
    return re.sub(r"[^a-zA-Z0-9._-]+", "-", value).strip("-").lower() or "book"


def render_page_to_png(
    edition: Edition,
    book: str,
    page: int,
    *,
    system: str | None = None,
    page_type: Literal["printed", "pdf"] = "printed",
    dpi: int = 150,
    db_path_override: Path | None = None,
    books_root_override: Path | None = None,
    output_dir_override: Path | None = None,
) -> dict[str, Any]:
    """Render a specific sourcebook page to PNG for visual inspection via ``read_file``.

    Args:
        edition: Target rules edition (physically selects ``<edition>.db``).
        book: Substring matching book filename, title, or relative path.
        page: Printed book page number (default) or 1-indexed PDF page number.
        system: Optional hard system filter within the edition.
        page_type: Whether ``page`` refers to ``"printed"`` or ``"pdf"`` numbering.
        dpi: Render resolution (clamped to ``72..300``).
        db_path_override: Optional override database path (used by tests).
        books_root_override: Optional override root containing source PDFs.
        output_dir_override: Optional override output directory for rendered PNGs.

    Returns:
        Dict containing ``png_path``, dimensions, and exact citation metadata.

    Raises:
        FileNotFoundError: If the edition DB, matching book/page, or PDF is missing.
        ValueError: If ``system`` does not belong to ``edition``.
    """
    import pymupdf

    norm_sys = validate_edition_system(edition, system)
    db_path = db_path_override or db_path_for_edition(edition)
    if not db_path.exists():
        raise FileNotFoundError(
            f"Edition database not found: {db_path}. Run `oracle ingest --edition {edition}` first."
        )

    conn, _ = open_edition_db(db_path, load_vec=False, read_only=True)
    try:
        clauses = ["(b.filename LIKE ? OR b.relative_path LIKE ? OR b.title LIKE ?)"]
        params: list[Any] = [f"%{book}%", f"%{book}%", f"%{book}%"]
        if norm_sys:
            clauses.append("b.system = ?")
            params.append(norm_sys)
        page_col = "p.printed_page" if page_type == "printed" else "p.pdf_page"
        clauses.append(f"{page_col} = ?")
        params.append(page)

        row = conn.execute(
            f"""
            SELECT b.relative_path, b.filename, b.title, b.system, p.pdf_page, p.printed_page
            FROM pages p
            JOIN books b ON b.id = p.book_id
            WHERE {" AND ".join(clauses)}
            ORDER BY CASE WHEN b.book_role = 'core' THEN 0 ELSE 1 END, b.filename ASC
            LIMIT 1
            """,
            params,
        ).fetchone()
    finally:
        conn.close()

    if row is None:
        raise FileNotFoundError(
            f"No {page_type} page {page} found matching '{book}' in edition '{edition}'."
        )

    pdf_path = (books_root_override or books_root()) / str(row["relative_path"])
    if not pdf_path.exists():
        raise FileNotFoundError(f"Source PDF missing on disk: {pdf_path}")

    clamped_dpi = max(72, min(dpi, 300))
    out_dir = output_dir_override or render_dir()
    out_dir.mkdir(parents=True, exist_ok=True)

    pdf_page = int(row["pdf_page"])
    printed_page = row["printed_page"]
    page_tag = f"p{printed_page}" if printed_page is not None else f"pdf{pdf_page}"
    stem = _safe_filename_part(Path(str(row["filename"])).stem)
    out_path = out_dir / f"{edition}_{row['system']}_{stem}_{page_tag}_{clamped_dpi}dpi.png"

    pdf_mod: Any = cast(Any, pymupdf)
    doc: Any = pdf_mod.open(str(pdf_path))
    try:
        pix = doc[pdf_page - 1].get_pixmap(dpi=clamped_dpi)
        pix.save(str(out_path))
        width, height = int(pix.width), int(pix.height)
    finally:
        doc.close()

    cite_page = printed_page if printed_page is not None else pdf_page
    return {
        "edition": edition,
        "system": str(row["system"]),
        "book": str(row["filename"]),
        "title": str(row["title"]),
        "pdf_page": pdf_page,
        "printed_page": printed_page,
        "citation": f"[{row['title']}, p. {cite_page}]",
        "png_path": str(out_path.resolve()),
        "width": width,
        "height": height,
        "dpi": clamped_dpi,
    }
