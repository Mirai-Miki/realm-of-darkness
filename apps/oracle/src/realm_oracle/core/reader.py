"""Section discovery and contiguous section/page reading."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any, Literal

from realm_oracle.core.config import Edition, validate_edition_system
from realm_oracle.core.errata import find_errata_alerts
from realm_oracle.core.query_helpers import append_book_filter, require_edition_db
from realm_oracle.core.schema import open_edition_db
from realm_oracle.core.text_clean import build_fts_queries


def _format_page_span(
    pdf_start: int,
    pdf_end: int,
    printed_start: int | None,
    printed_end: int | None,
) -> tuple[int, int]:
    """Return printed page span when available, falling back to PDF numbering."""
    if printed_start is not None and printed_end is not None:
        return printed_start, printed_end
    return pdf_start, pdf_end


def search_sections(
    edition: Edition,
    query: str,
    *,
    system: str | None = None,
    book: str | None = None,
    limit: int = 50,
    db_path_override: Path | None = None,
) -> list[dict[str, Any]]:
    """Search hierarchical chapter and section headings using Porter-stemmed FTS5.

    Args:
        edition: Target rules edition.
        query: Section title query (e.g., ``"Advantage"``, ``"Frenzy"``).
        system: Optional hard game-line filter inside the edition.
        book: Optional substring matching book filename, path, or title.
        limit: Maximum number of matching sections.
        db_path_override: Optional SQLite DB path override for tests.

    Returns:
        List of matching section records with true hierarchical printed page spans.
    """
    norm_sys = validate_edition_system(edition, system)
    plan = build_fts_queries(query)
    if not plan.strict_query:
        return []

    conn, _ = open_edition_db(
        require_edition_db(edition, db_path_override), load_vec=False, read_only=True
    )
    try:

        def _query(expr: str) -> list[sqlite3.Row]:
            clauses = ["sections_fts MATCH ?"]
            params: list[Any] = [expr]
            if norm_sys:
                clauses.append("s.system = ?")
                params.append(norm_sys)
            append_book_filter(clauses, params, book)
            params.append(limit)
            return conn.execute(
                f"""
                SELECT
                    b.edition, b.system, b.filename, b.title,
                    s.id, s.title AS section_title, s.breadcrumb, s.level,
                    s.pdf_start_page, s.pdf_end_page,
                    s.printed_start_page, s.printed_end_page, s.source
                FROM sections_fts
                JOIN sections s ON s.id = sections_fts.rowid
                JOIN books b ON b.id = s.book_id
                WHERE {" AND ".join(clauses)}
                ORDER BY bm25(sections_fts, 4.0, 1.0) ASC, b.filename ASC, s.pdf_start_page ASC
                LIMIT ?
                """,
                params,
            ).fetchall()

        rows = _query(plan.strict_query) or _query(plan.prefix_query)
        results: list[dict[str, Any]] = []
        for r in rows:
            sp, ep = _format_page_span(
                int(r["pdf_start_page"]),
                int(r["pdf_end_page"]),
                r["printed_start_page"],
                r["printed_end_page"],
            )
            results.append(
                {
                    "edition": str(r["edition"]),
                    "system": str(r["system"]),
                    "book": str(r["filename"]),
                    "title": str(r["title"]),
                    "section": str(r["section_title"]),
                    "breadcrumb": str(r["breadcrumb"]),
                    "level": int(r["level"]),
                    "start_page": sp,
                    "end_page": ep,
                    "pdf_start_page": int(r["pdf_start_page"]),
                    "pdf_end_page": int(r["pdf_end_page"]),
                    "source": str(r["source"]),
                    "citation": f"[{r['title']}, '{r['section_title']}', pp. {sp}-{ep}]",
                }
            )
        return results
    finally:
        conn.close()


def read_section(
    edition: Edition,
    book: str,
    section: str,
    *,
    system: str | None = None,
    max_pages: int = 10,
    page_offset: int = 0,
    db_path_override: Path | None = None,
) -> dict[str, Any] | None:
    """Read a contiguous hierarchical section with pagination and disambiguation.

    Uses the precomputed hierarchical ``pdf_end_page`` (next sibling/ancestor at
    ``level <= s.level``), returns ``other_matches`` if multiple sections match,
    and automatically attaches system-scoped ``[ERRATA ALERT]`` entries.

    Args:
        edition: Target rules edition.
        book: Substring matching book filename, path, or title.
        section: Substring matching the desired section heading or breadcrumb.
        system: Optional hard game-line filter inside the edition.
        max_pages: Maximum number of pages returned per call.
        page_offset: Number of pages to skip from the start of the section.
        db_path_override: Optional SQLite DB path override for tests.

    Returns:
        Section payload dict or ``None`` if no matching section exists.
    """
    norm_sys = validate_edition_system(edition, system)
    conn, _ = open_edition_db(
        require_edition_db(edition, db_path_override), load_vec=False, read_only=True
    )
    try:
        clauses: list[str] = ["(s.title LIKE ? OR s.breadcrumb LIKE ?)"]
        params: list[Any] = [f"%{section}%", f"%{section}%"]
        append_book_filter(clauses, params, book)
        if norm_sys:
            clauses.append("b.system = ?")
            params.append(norm_sys)

        matches = conn.execute(
            f"""
            SELECT
                b.id AS book_id, b.edition, b.system, b.filename, b.title,
                s.id AS section_id, s.title AS section_title, s.breadcrumb, s.level,
                s.pdf_start_page, s.pdf_end_page,
                s.printed_start_page, s.printed_end_page
            FROM sections s
            JOIN books b ON b.id = s.book_id
            WHERE {" AND ".join(clauses)}
            ORDER BY
                CASE WHEN LOWER(s.title) = LOWER(?) THEN 0
                     WHEN LOWER(s.title) LIKE LOWER(?) THEN 1
                     ELSE 2 END,
                CASE WHEN b.book_role = 'core' THEN 0 ELSE 1 END,
                (s.pdf_end_page - s.pdf_start_page) DESC,
                s.pdf_start_page ASC
            LIMIT 10
            """,
            [*params, section, f"{section}%"],
        ).fetchall()

        if not matches:
            # Fall back to Porter-stemmed sections_fts (e.g., "Rage Checks" -> "Rage").
            plan = build_fts_queries(section)
            for fts_expr in (plan.strict_query, plan.prefix_query):
                if not fts_expr:
                    continue
                fts_clauses: list[str] = ["sections_fts MATCH ?"]
                fts_params: list[Any] = [fts_expr]
                append_book_filter(fts_clauses, fts_params, book)
                if norm_sys:
                    fts_clauses.append("b.system = ?")
                    fts_params.append(norm_sys)
                matches = conn.execute(
                    f"""
                    SELECT
                        b.id AS book_id, b.edition, b.system, b.filename, b.title,
                        s.id AS section_id, s.title AS section_title, s.breadcrumb, s.level,
                        s.pdf_start_page, s.pdf_end_page,
                        s.printed_start_page, s.printed_end_page
                    FROM sections_fts
                    JOIN sections s ON s.id = sections_fts.rowid
                    JOIN books b ON b.id = s.book_id
                    WHERE {" AND ".join(fts_clauses)}
                    ORDER BY
                        CASE WHEN b.book_role = 'core' THEN 0 ELSE 1 END,
                        bm25(sections_fts, 4.0, 1.0) ASC,
                        s.pdf_start_page ASC
                    LIMIT 10
                    """,
                    fts_params,
                ).fetchall()
                if matches:
                    break

        if not matches:
            return None

        primary = matches[0]
        full_start_pdf = int(primary["pdf_start_page"])
        full_end_pdf = int(primary["pdf_end_page"])
        safe_offset = max(0, page_offset)
        safe_max = max(1, min(max_pages, 30))
        slice_start_pdf = full_start_pdf + safe_offset
        slice_end_pdf = min(full_end_pdf, slice_start_pdf + safe_max - 1)
        truncated = slice_end_pdf < full_end_pdf

        pages = conn.execute(
            """
            SELECT pdf_page, printed_page, content_md
            FROM pages
            WHERE book_id = ? AND pdf_page BETWEEN ? AND ?
            ORDER BY pdf_page ASC
            """,
            (primary["book_id"], slice_start_pdf, slice_end_pdf),
        ).fetchall()

        printed_pages = [int(p["printed_page"]) for p in pages if p["printed_page"] is not None]
        sp, ep = _format_page_span(
            full_start_pdf,
            full_end_pdf,
            primary["printed_start_page"],
            primary["printed_end_page"],
        )
        shown_sp = int(pages[0]["printed_page"] or pages[0]["pdf_page"]) if pages else sp
        shown_ep = int(pages[-1]["printed_page"] or pages[-1]["pdf_page"]) if pages else ep

        content = "\n\n---\n\n".join(
            f"<!-- p. {p['printed_page'] if p['printed_page'] is not None else p['pdf_page']} "
            f"(PDF {p['pdf_page']}) -->\n{p['content_md']}"
            for p in pages
        )

        other_matches = [
            {
                "system": str(m["system"]),
                "book": str(m["filename"]),
                "section": str(m["section_title"]),
                "breadcrumb": str(m["breadcrumb"]),
                "start_page": int(m["printed_start_page"] or m["pdf_start_page"]),
                "end_page": int(m["printed_end_page"] or m["pdf_end_page"]),
            }
            for m in matches[1:]
        ]

        alerts = find_errata_alerts(
            conn,
            str(primary["system"]),
            printed_pages=printed_pages,
            query=str(primary["section_title"]),
            limit=5,
        )

        # Advance by PDF page span so blank art pages inside chapters never cause overlap.
        next_offset = (slice_end_pdf - full_start_pdf) + 1
        hint = (
            f"Showing pp. {shown_sp}-{shown_ep} of pp. {sp}-{ep}. "
            f"Pass page_offset={next_offset} to continue reading."
            if truncated
            else None
        )

        return {
            "edition": str(primary["edition"]),
            "system": str(primary["system"]),
            "book": str(primary["filename"]),
            "title": str(primary["title"]),
            "section": str(primary["section_title"]),
            "breadcrumb": str(primary["breadcrumb"]),
            "start_page": sp,
            "end_page": ep,
            "shown_start_page": shown_sp,
            "shown_end_page": shown_ep,
            "truncated": truncated,
            "continuation_hint": hint,
            "citation": f"[{primary['title']}, '{primary['section_title']}', pp. {sp}-{ep}]",
            "errata_alerts": alerts,
            "other_matches": other_matches,
            "content": content,
        }
    finally:
        conn.close()


def read_pages(
    edition: Edition,
    book: str,
    start_page: int,
    *,
    end_page: int | None = None,
    system: str | None = None,
    page_type: Literal["printed", "pdf"] = "printed",
    db_path_override: Path | None = None,
) -> dict[str, Any] | None:
    """Read a single page or contiguous page range using printed or PDF numbering.

    Args:
        edition: Target rules edition.
        book: Substring matching book filename, path, or title.
        start_page: First page to read (inclusive).
        end_page: Optional last page (inclusive, capped at 15 pages per call).
        system: Optional hard game-line filter inside the edition.
        page_type: ``"printed"`` (default) or ``"pdf"`` numbering.
        db_path_override: Optional SQLite DB path override for tests.

    Returns:
        Page content dict with ``errata_alerts`` or ``None`` if not found.
    """
    norm_sys = validate_edition_system(edition, system)
    final_end = max(start_page, min(end_page or start_page, start_page + 14))
    page_col = "p.printed_page" if page_type == "printed" else "p.pdf_page"

    conn, _ = open_edition_db(
        require_edition_db(edition, db_path_override), load_vec=False, read_only=True
    )
    try:
        clauses: list[str] = []
        params: list[Any] = []
        append_book_filter(clauses, params, book)
        if norm_sys:
            clauses.append("b.system = ?")
            params.append(norm_sys)
        clauses.append(f"{page_col} BETWEEN ? AND ?")
        params.extend([start_page, final_end])

        book_row = conn.execute(
            f"""
            SELECT b.id, b.edition, b.system, b.filename, b.title, b.page_offset
            FROM pages p
            JOIN books b ON b.id = p.book_id
            WHERE {" AND ".join(clauses)}
            ORDER BY CASE WHEN b.book_role = 'core' THEN 0 ELSE 1 END, b.filename ASC
            LIMIT 1
            """,
            params,
        ).fetchone()
        if book_row is None:
            return None

        col_unqualified = "printed_page" if page_type == "printed" else "pdf_page"
        rows = conn.execute(
            f"""
            SELECT pdf_page, printed_page, section_breadcrumb, content_md
            FROM pages
            WHERE book_id = ? AND {col_unqualified} BETWEEN ? AND ?
            ORDER BY pdf_page ASC
            """,
            (book_row["id"], start_page, final_end),
        ).fetchall()
        if not rows:
            return None

        printed_pages = [int(r["printed_page"]) for r in rows if r["printed_page"] is not None]
        first_p = int(rows[0]["printed_page"] or rows[0]["pdf_page"])
        last_p = int(rows[-1]["printed_page"] or rows[-1]["pdf_page"])
        cite = (
            f"[{book_row['title']}, p. {first_p}]"
            if first_p == last_p
            else f"[{book_row['title']}, pp. {first_p}-{last_p}]"
        )
        content = "\n\n---\n\n".join(
            f"<!-- p. {r['printed_page'] if r['printed_page'] is not None else r['pdf_page']} "
            f"(PDF {r['pdf_page']}) -->\n{r['content_md']}"
            for r in rows
        )

        alerts = find_errata_alerts(
            conn, str(book_row["system"]), printed_pages=printed_pages, limit=5
        )
        return {
            "edition": str(book_row["edition"]),
            "system": str(book_row["system"]),
            "book": str(book_row["filename"]),
            "title": str(book_row["title"]),
            "page_offset": int(book_row["page_offset"]),
            "page_type": page_type,
            "start_page": first_p,
            "end_page": last_p,
            "section": str(rows[0]["section_breadcrumb"]) or "N/A",
            "citation": cite,
            "errata_alerts": alerts,
            "content": content,
        }
    finally:
        conn.close()
