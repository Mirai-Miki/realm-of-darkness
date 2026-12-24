"""Table lookup, errata queries, TOC, catalog listing, and health metrics."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any

from realm_oracle.core.config import (
    EDITIONS,
    Edition,
    db_path_for_edition,
    validate_edition_system,
)
from realm_oracle.core.query_helpers import (
    append_book_filter,
    append_mechanics_filter,
    authority_multiplier,
    collect_errata_alerts,
    require_edition_db,
)
from realm_oracle.core.schema import has_vec_table, open_edition_db
from realm_oracle.core.text_clean import build_fts_queries


def search_tables(
    edition: Edition,
    query: str,
    *,
    system: str | None = None,
    prefer_system: str | None = None,
    book: str | None = None,
    mechanics_only: bool = False,
    limit: int = 5,
    db_path_override: Path | None = None,
) -> dict[str, Any]:
    """Search extracted Markdown tables by caption, column headers, or cell contents.

    Applies ``BOOK_ROLE_WEIGHTS`` authority multipliers and caption/header match boosts
    so canonical rule tables outrank adventure/story NPC statblocks.

    Args:
        edition: Target rules edition.
        query: Table lookup query (e.g., ``"blood potency"``, ``"weapon damage"``).
        system: Optional hard game-line filter inside the edition.
        prefer_system: Optional soft boost (1.15x) keeping shared edition lore visible.
        book: Optional substring matching book filename, path, or title.
        mechanics_only: Exclude ``story`` and ``sheet`` modules when ``True``.
        limit: Maximum number of tables to return.
        db_path_override: Optional SQLite DB path override for tests.

    Returns:
        Dict with matching ``tables`` and system-scoped ``errata_alerts``.
    """
    norm_sys = validate_edition_system(edition, system)
    norm_prefer = validate_edition_system(edition, prefer_system)
    plan = build_fts_queries(query)
    if not plan.strict_query:
        return {"edition": edition, "errata_alerts": [], "tables": []}

    conn, _ = open_edition_db(
        require_edition_db(edition, db_path_override), load_vec=False, read_only=True
    )
    try:
        pool_limit = max(limit * 5, 25)

        def _query(expr: str) -> list[sqlite3.Row]:
            clauses = ["tables_fts MATCH ?"]
            params: list[Any] = [expr]
            if norm_sys:
                clauses.append("t.system = ?")
                params.append(norm_sys)
            append_book_filter(clauses, params, book)
            if mechanics_only:
                append_mechanics_filter(clauses, book_alias="b", section_col="t.section_breadcrumb")
            params.append(pool_limit)
            return conn.execute(
                f"""
                SELECT
                    t.id AS table_id,
                    b.edition, b.system, b.filename, b.title, b.book_role,
                    t.pdf_page, t.printed_page, t.section_breadcrumb,
                    t.caption, t.headers, t.markdown,
                    bm25(tables_fts, 12.0, 4.0, 1.0) AS rank_score
                FROM tables_fts
                JOIN tables t ON t.id = tables_fts.rowid
                JOIN books b ON b.id = t.book_id
                WHERE {" AND ".join(clauses)}
                ORDER BY rank_score ASC
                LIMIT ?
                """,
                params,
            ).fetchall()

        rows = _query(plan.strict_query)
        # Merge prefix matches when strict AND under-recalls ("Experience Point Costs").
        if len(rows) < limit and plan.prefix_query != plan.strict_query:
            seen_ids = {int(r["table_id"]) for r in rows}
            merged = list(rows)
            for extra in _query(plan.prefix_query):
                tid = int(extra["table_id"])
                if tid not in seen_ids:
                    merged.append(extra)
                    seen_ids.add(tid)
                    if len(merged) >= pool_limit:
                        break
            rows = merged
        scored_rows: list[tuple[float, sqlite3.Row]] = []
        for r in rows:
            # SQLite bm25() is negative (more negative = better match).
            base = max(1e-6, -float(r["rank_score"]))
            mult = authority_multiplier(str(r["book_role"]), str(r["system"]), norm_prefer)
            cap_lower = str(r["caption"]).lower()
            hdr_lower = str(r["headers"]).lower()
            if plan.terms and all(t in cap_lower for t in plan.terms):
                cap_boost = 1.6
            elif plan.terms and all(t in hdr_lower for t in plan.terms):
                cap_boost = 1.25
            else:
                cap_boost = 1.0
            scored_rows.append((base * mult * cap_boost, r))

        scored_rows.sort(key=lambda item: item[0], reverse=True)
        tables: list[dict[str, Any]] = []
        pages_by_sys: dict[str, list[int]] = {}
        for _score, r in scored_rows[:limit]:
            cite_p = r["printed_page"] if r["printed_page"] is not None else r["pdf_page"]
            if r["printed_page"] is not None:
                pages_by_sys.setdefault(str(r["system"]), []).append(int(r["printed_page"]))
            tables.append(
                {
                    "edition": str(r["edition"]),
                    "system": str(r["system"]),
                    "book": str(r["filename"]),
                    "title": str(r["title"]),
                    "book_role": str(r["book_role"]),
                    "pdf_page": int(r["pdf_page"]),
                    "printed_page": r["printed_page"],
                    "section": str(r["section_breadcrumb"]) or "N/A",
                    "caption": str(r["caption"]),
                    "headers": str(r["headers"]),
                    "citation": f"[{r['title']}, p. {cite_p}]",
                    "markdown": str(r["markdown"]),
                }
            )

        alerts = collect_errata_alerts(
            conn,
            system_filter=norm_sys,
            pages_by_system=pages_by_sys,
            query=query,
            limit=3,
        )
        return {"edition": edition, "errata_alerts": alerts, "tables": tables}
    finally:
        conn.close()


def check_errata(
    edition: Edition,
    *,
    system: str | None = None,
    query: str | None = None,
    printed_page: int | None = None,
    limit: int = 10,
    db_path_override: Path | None = None,
) -> list[dict[str, Any]]:
    """Query indexed official errata and rules-update links directly.

    Args:
        edition: Target rules edition.
        system: Optional hard game-line filter inside the edition.
        query: Optional topic substring or keyword query.
        printed_page: Optional printed page number in the core rulebook.
        limit: Maximum number of errata records to return.
        db_path_override: Optional SQLite DB path override for tests.

    Returns:
        List of matching errata link records.
    """
    norm_sys = validate_edition_system(edition, system)
    conn, _ = open_edition_db(
        require_edition_db(edition, db_path_override), load_vec=False, read_only=True
    )
    try:
        clauses = ["1=1"]
        params: list[Any] = []
        if norm_sys:
            clauses.append("e.system = ?")
            params.append(norm_sys)
        if printed_page is not None:
            clauses.append("e.target_printed_page = ?")
            params.append(printed_page)
        if query:
            clauses.append("(LOWER(e.target_topic) LIKE ? OR LOWER(e.excerpt) LIKE ?)")
            params.extend([f"%{query.lower()}%", f"%{query.lower()}%"])
        params.append(limit)

        rows = conn.execute(
            f"""
            SELECT
                e.system, b.title AS errata_book, b.filename AS errata_filename,
                e.errata_pdf_page, e.errata_printed_page,
                e.target_book_role, e.target_printed_page, e.target_topic, e.excerpt
            FROM errata_links e
            JOIN books b ON b.id = e.errata_book_id
            WHERE {" AND ".join(clauses)}
            ORDER BY e.system ASC, e.target_printed_page ASC
            LIMIT ?
            """,
            params,
        ).fetchall()
        return [
            {
                "edition": edition,
                "system": str(r["system"]),
                "errata_book": str(r["errata_book"]),
                "errata_filename": str(r["errata_filename"]),
                "errata_page": r["errata_printed_page"] or r["errata_pdf_page"],
                "errata_pdf_page": int(r["errata_pdf_page"]),
                "target_book_role": str(r["target_book_role"]),
                "target_printed_page": r["target_printed_page"],
                "topic": str(r["target_topic"]),
                "excerpt": str(r["excerpt"]),
            }
            for r in rows
        ]
    finally:
        conn.close()


def get_toc(
    edition: Edition,
    book: str,
    *,
    system: str | None = None,
    max_depth: int | None = None,
    db_path_override: Path | None = None,
) -> dict[str, Any] | None:
    """Return the hierarchical table of contents for a single sourcebook.

    Args:
        edition: Target rules edition.
        book: Substring matching book filename, path, or title.
        system: Optional hard game-line filter inside the edition.
        max_depth: Optional maximum section nesting depth (0 = chapters only).
        db_path_override: Optional SQLite DB path override for tests.

    Returns:
        TOC dict with nested section spans or ``None`` if no book matched.
    """
    norm_sys = validate_edition_system(edition, system)
    conn, _ = open_edition_db(
        require_edition_db(edition, db_path_override), load_vec=False, read_only=True
    )
    try:
        clauses: list[str] = []
        params: list[Any] = []
        append_book_filter(clauses, params, book, alias="")
        if norm_sys:
            clauses.append("system = ?")
            params.append(norm_sys)
        row = conn.execute(
            f"""
            SELECT id, edition, system, filename, title, book_role, page_count, page_offset
            FROM books WHERE {" AND ".join(clauses)}
            ORDER BY CASE WHEN book_role = 'core' THEN 0 ELSE 1 END, filename ASC
            LIMIT 1
            """,
            params,
        ).fetchone()
        if row is None:
            return None

        sec_clauses = ["book_id = ?"]
        sec_params: list[Any] = [row["id"]]
        if max_depth is not None:
            sec_clauses.append("level <= ?")
            sec_params.append(max_depth)
        sec_rows = conn.execute(
            f"""
            SELECT title, breadcrumb, level, pdf_start_page, pdf_end_page,
                   printed_start_page, printed_end_page, source
            FROM sections
            WHERE {" AND ".join(sec_clauses)}
            ORDER BY pdf_start_page ASC, id ASC
            """,
            sec_params,
        ).fetchall()
        return {
            "edition": str(row["edition"]),
            "system": str(row["system"]),
            "book": str(row["filename"]),
            "title": str(row["title"]),
            "book_role": str(row["book_role"]),
            "page_count": int(row["page_count"]),
            "page_offset": int(row["page_offset"]),
            "sections": [
                {
                    "title": str(s["title"]),
                    "breadcrumb": str(s["breadcrumb"]),
                    "level": int(s["level"]),
                    "start_page": int(s["printed_start_page"] or s["pdf_start_page"]),
                    "end_page": int(s["printed_end_page"] or s["pdf_end_page"]),
                    "source": str(s["source"]),
                }
                for s in sec_rows
            ],
        }
    finally:
        conn.close()


def get_catalog(
    edition: Edition,
    *,
    system: str | None = None,
    role: str | None = None,
    db_path_override: Path | None = None,
) -> list[dict[str, Any]]:
    """List indexed sourcebooks, roles, page offsets, and section counts for an edition.

    Args:
        edition: Target rules edition.
        system: Optional hard game-line filter inside the edition.
        role: Optional ``book_role`` filter.
        db_path_override: Optional SQLite DB path override for tests.

    Returns:
        Sorted list of book metadata summaries.
    """
    norm_sys = validate_edition_system(edition, system)
    conn, _ = open_edition_db(
        require_edition_db(edition, db_path_override), load_vec=False, read_only=True
    )
    try:
        clauses = ["1=1"]
        params: list[Any] = []
        if norm_sys:
            clauses.append("b.system = ?")
            params.append(norm_sys)
        if role:
            clauses.append("b.book_role = ?")
            params.append(role.lower())

        rows = conn.execute(
            f"""
            SELECT
                b.edition, b.system, b.book_role, b.filename, b.title,
                b.page_count, b.page_offset, b.extractor_engine,
                (SELECT COUNT(*) FROM sections s WHERE s.book_id = b.id) AS section_count,
                (SELECT COUNT(*) FROM tables t WHERE t.book_id = b.id) AS table_count
            FROM books b
            WHERE {" AND ".join(clauses)}
            ORDER BY b.system ASC, b.book_role ASC, b.filename ASC
            """,
            params,
        ).fetchall()
        return [
            {
                "edition": str(r["edition"]),
                "system": str(r["system"]),
                "book_role": str(r["book_role"]),
                "book": str(r["filename"]),
                "title": str(r["title"]),
                "pages": int(r["page_count"]),
                "page_offset": int(r["page_offset"]),
                "extractor_engine": str(r["extractor_engine"]),
                "sections": int(r["section_count"]),
                "tables": int(r["table_count"]),
            }
            for r in rows
        ]
    finally:
        conn.close()


def get_stats(
    edition: Edition | None = None,
    *,
    db_path_override: Path | None = None,
) -> list[dict[str, Any]]:
    """Return health and coverage metrics for one or all edition databases.

    Args:
        edition: Optional single edition to inspect; inspects all editions when omitted.
        db_path_override: Optional DB path override when inspecting a single edition.

    Returns:
        List of per-edition health summary dicts.
    """
    targets: tuple[Edition, ...] = (edition,) if edition else EDITIONS
    summaries: list[dict[str, Any]] = []
    for ed in targets:
        db_path = (
            db_path_override if (db_path_override and ed == edition) else db_path_for_edition(ed)
        )
        if not db_path.exists():
            summaries.append({"edition": ed, "exists": False, "db_path": str(db_path)})
            continue

        conn, vec_loaded = open_edition_db(db_path, load_vec=True, read_only=True)
        try:
            books_cnt = int(conn.execute("SELECT COUNT(*) FROM books").fetchone()[0])
            pages_cnt = int(conn.execute("SELECT COUNT(*) FROM pages").fetchone()[0])
            sections_cnt = int(conn.execute("SELECT COUNT(*) FROM sections").fetchone()[0])
            chunks_cnt = int(conn.execute("SELECT COUNT(*) FROM chunks").fetchone()[0])
            tables_cnt = int(conn.execute("SELECT COUNT(*) FROM tables").fetchone()[0])
            errata_cnt = int(conn.execute("SELECT COUNT(*) FROM errata_links").fetchone()[0])
            vec_cnt = 0
            if vec_loaded and has_vec_table(conn):
                vec_cnt = int(conn.execute("SELECT COUNT(*) FROM chunks_vec").fetchone()[0])
            by_sys = {
                str(r["system"]): int(r["cnt"])
                for r in conn.execute(
                    "SELECT system, COUNT(*) AS cnt FROM books GROUP BY system ORDER BY system"
                ).fetchall()
            }
            summaries.append(
                {
                    "edition": ed,
                    "exists": True,
                    "db_path": str(db_path),
                    "db_size_mb": round(db_path.stat().st_size / (1024 * 1024), 2),
                    "books": books_cnt,
                    "books_by_system": by_sys,
                    "pages": pages_cnt,
                    "sections": sections_cnt,
                    "chunks": chunks_cnt,
                    "vectors": vec_cnt,
                    "tables": tables_cnt,
                    "errata_links": errata_cnt,
                }
            )
        finally:
            conn.close()
    return summaries
