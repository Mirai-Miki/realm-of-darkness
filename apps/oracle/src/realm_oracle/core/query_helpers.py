"""Shared SQLite query helpers for edition-isolated Oracle retrieval modules."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from typing import Any, cast

from realm_oracle.core.config import (
    BOOK_ROLE_WEIGHTS,
    PREFER_SYSTEM_BOOST,
    BookRole,
    Edition,
    db_path_for_edition,
)
from realm_oracle.core.errata import find_errata_alerts


def require_edition_db(edition: Edition, db_path_override: Path | None = None) -> Path:
    """Resolve and verify that an edition database exists on disk.

    Args:
        edition: Target rules edition (``5th``, ``20th``, or ``cod``).
        db_path_override: Optional override path used in automated tests.

    Returns:
        Existing path to the SQLite database file.

    Raises:
        FileNotFoundError: If the edition database has not been ingested yet.
    """
    db_path = db_path_override or db_path_for_edition(edition)
    if not db_path.exists():
        raise FileNotFoundError(
            f"Edition database not found: {db_path}. Run `oracle ingest --edition {edition}` first."
        )
    return db_path


def append_book_filter(
    clauses: list[str],
    params: list[Any],
    book: str | None,
    *,
    alias: str = "b",
) -> None:
    """Append a case-insensitive substring book filter to SQL ``WHERE`` clauses.

    Args:
        clauses: Mutable list of SQL predicate strings.
        params: Mutable list of bound SQL parameter values.
        book: Optional substring matching filename, relative path, or title.
        alias: SQL table alias for the ``books`` table (empty string for unaliased).
    """
    if not book:
        return
    prefix = f"{alias}." if alias else ""
    clauses.append(
        f"({prefix}filename LIKE ? OR {prefix}relative_path LIKE ? OR {prefix}title LIKE ?)"
    )
    pattern = f"%{book}%"
    params.extend([pattern, pattern, pattern])


def append_mechanics_filter(
    clauses: list[str],
    *,
    book_alias: str = "b",
    section_col: str | None = None,
) -> None:
    """Exclude non-rules books and back-of-book sections for ``mechanics_only`` queries.

    Args:
        clauses: Mutable list of SQL predicate strings.
        book_alias: SQL table alias for the ``books`` table (empty string for unaliased).
        section_col: Optional SQL column expression for ``section_breadcrumb``.
    """
    prefix = f"{book_alias}." if book_alias else ""
    clauses.append(f"{prefix}book_role NOT IN ('story', 'sheet')")
    if section_col:
        clauses.append(
            f"(LOWER({section_col}) NOT LIKE '%character sheet%'"
            f" AND LOWER({section_col}) NOT LIKE '%table of contents%'"
            f" AND LOWER({section_col}) != 'index'"
            f" AND LOWER({section_col}) NOT LIKE '%> index'"
            f" AND LOWER({section_col}) != 'contents'"
            f" AND LOWER({section_col}) NOT LIKE '%> contents')"
        )


def authority_multiplier(
    book_role: str,
    row_system: str,
    prefer_system: str | None = None,
) -> float:
    """Compute authority prior multiplier combining book role and preferred system.

    Args:
        book_role: Classified role of the sourcebook (``core``, ``errata``, ``story``, etc.).
        row_system: Game line identifier of the matched row.
        prefer_system: Optional soft-boosted game line inside the edition.

    Returns:
        Positive multiplicative ranking weight.
    """
    role_weight = float(BOOK_ROLE_WEIGHTS.get(cast(BookRole, book_role), 1.0))
    if prefer_system and row_system == prefer_system:
        return role_weight * PREFER_SYSTEM_BOOST
    return role_weight


def collect_errata_alerts(
    conn: sqlite3.Connection,
    *,
    system_filter: str | None,
    pages_by_system: dict[str, list[int]],
    query: str | None = None,
    limit: int = 3,
) -> list[dict[str, Any]]:
    """Collect deduplicated, strictly system-scoped errata alerts for query results.

    Args:
        conn: Open edition SQLite connection.
        system_filter: Optional hard system filter (limits alerts to that game line).
        pages_by_system: Mapping of ``system -> list[printed_page]`` from matched rows.
        query: Optional search query string for topic-level errata matching.
        limit: Maximum alerts requested per system.

    Returns:
        Deduplicated list of ``[ERRATA ALERT]`` dicts.
    """
    alerts: list[dict[str, Any]] = []
    seen_msgs: set[str] = set()
    alert_systems = [system_filter] if system_filter else sorted(pages_by_system.keys())
    for alert_sys in alert_systems:
        for alert in find_errata_alerts(
            conn,
            alert_sys,
            printed_pages=pages_by_system.get(alert_sys),
            query=query,
            limit=limit,
        ):
            msg = str(alert["message"])
            if msg not in seen_msgs:
                seen_msgs.add(msg)
                alerts.append(alert)
    return alerts
