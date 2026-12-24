"""System-scoped errata extraction and automatic ``[ERRATA ALERT]`` resolution."""

from __future__ import annotations

import re
import sqlite3
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from realm_oracle.core.text_clean import clean_heading

# Matches refs like "Bite Attacks (p. 213):", "# Mawla (p. 192):", or "Humanity (pp. 241-242)".
_ERRATA_REF_RE = re.compile(
    r"(?m)^(?:#+\s*)?(?P<topic>[A-Z][A-Za-z0-9'\u2019:/&\- ]{2,70}?)"
    r"\s*\(\s*pp?\.\s*(?P<start>\d{1,4})"
    r"(?:\s*[\u2013\-]\s*(?P<end>\d{1,4}))?\s*\)\s*:?"
)

# Matches CoD / older White Wolf errata like "Page 208: The EOD Merit should be 2 dots."
_ERRATA_PAGE_PREFIX_RE = re.compile(
    r"(?m)^(?:#+\s*)?Pages?\s+(?P<start>\d{1,4})"
    r"(?:\s*[\u2013\-]\s*(?P<end>\d{1,4}))?\s*:\s*(?P<snippet>[^\n]{4,140})"
)

_ERRATA_HEADER_KEYWORDS: tuple[str, ...] = (
    "errata",
    "rules update",
    "core errata",
)

# High-impact rules tables/mechanics updated in official supplements without always
# repeating "(p. XXX)" inline (e.g., V5 Companion Part IV Blood Potency table update).
_KNOWN_UPDATED_TOPICS: tuple[tuple[str, str, int | None], ...] = (
    ("v5", "blood potency", 216),
    ("v5", "blood surge", 216),
    ("v5", "messy critical", 207),
    ("v5", "compulsion", 208),
    ("v5", "bite attack", 213),
    ("v5", "diablerie", 235),
    ("v5", "humanity table", 239),
)


@dataclass(frozen=True, slots=True)
class ErrataLinkRecord:
    """Normalized link between an errata/update entry and the core page/topic it amends.

    Attributes:
        system: Game line identifier inside the edition (prevents V5 errata alerting W5).
        errata_pdf_page: 1-indexed PDF page inside the errata/supplement source.
        errata_printed_page: Printed page number inside the errata/supplement source.
        target_book_role: Role of the book amended (typically ``core``).
        target_printed_page: Printed page number in the amended target book, if known.
        target_topic: Topic/heading amended by the errata.
        excerpt: Short summary excerpt shown inside ``[ERRATA ALERT]`` banners.
    """

    system: str
    errata_pdf_page: int
    errata_printed_page: int | None
    target_book_role: str
    target_printed_page: int | None
    target_topic: str
    excerpt: str


def _is_errata_page(book_role: str, section_breadcrumb: str, content_md: str) -> bool:
    """Determine whether a page contains errata or official rules updates."""
    if book_role == "errata":
        return True
    sec_lower = re.sub(r"\s+", " ", section_breadcrumb.lower())
    if any(kw in sec_lower for kw in _ERRATA_HEADER_KEYWORDS):
        return True
    # Collapse Docling line breaks so split titles like "errata and\n\nrules update" match.
    head_lower = re.sub(r"\s+", " ", content_md[:400].lower())
    return any(kw in head_lower for kw in ("errata and rules update", "official errata"))


def extract_errata_links(
    system: str,
    book_role: str,
    pages: Sequence[tuple[int, int | None, str, str]],
) -> list[ErrataLinkRecord]:
    """Parse errata and rules-update pages into cross-referenced ``ErrataLinkRecord`` rows.

    Args:
        system: Game line identifier (e.g., ``v5``).
        book_role: Classified role of the sourcebook.
        pages: Sequence of ``(pdf_page, printed_page, section_breadcrumb, content_md)`` tuples.

    Returns:
        Deduplicated list of extracted errata links.
    """
    records: list[ErrataLinkRecord] = []
    seen: set[tuple[str, int, int | None, str]] = set()
    in_errata_chapter = book_role == "errata"

    for pdf_page, printed_page, breadcrumb, content_md in pages:
        if _is_errata_page(book_role, breadcrumb, content_md):
            in_errata_chapter = True
        elif (
            book_role != "errata"
            and breadcrumb
            and "part " in breadcrumb.lower()
            and "errata" not in breadcrumb.lower()
        ):
            # Stop sticky errata flag only if a clear new non-errata top-level part begins.
            in_errata_chapter = False

        if not in_errata_chapter:
            continue

        # 1. Explicit "(p. NNN)" or "(pp. NNN-MMM)" citations in errata prose.
        for match in _ERRATA_REF_RE.finditer(content_md):
            topic = clean_heading(match.group("topic").lstrip("#-•* "))
            if len(topic) < 3:
                continue
            start_page = int(match.group("start"))
            end_page = int(match.group("end")) if match.group("end") else start_page
            # Guard against huge bogus page spans from unrelated regex matches.
            span_end = min(end_page, start_page + 5)
            excerpt_start = match.start()
            excerpt = re.sub(r"\s+", " ", content_md[excerpt_start : excerpt_start + 220]).strip()

            for target_page in range(start_page, span_end + 1):
                key: tuple[str, int, int | None, str] = (
                    system,
                    pdf_page,
                    target_page,
                    topic.lower(),
                )
                if key in seen:
                    continue
                seen.add(key)
                records.append(
                    ErrataLinkRecord(
                        system=system,
                        errata_pdf_page=pdf_page,
                        errata_printed_page=printed_page,
                        target_book_role="core",
                        target_printed_page=target_page,
                        target_topic=topic,
                        excerpt=excerpt,
                    )
                )

        # 1b. "Page NNN: ..." prefix errata format used in CoD & older White Wolf PDFs.
        for match in _ERRATA_PAGE_PREFIX_RE.finditer(content_md):
            raw_snippet = match.group("snippet")
            topic = clean_heading(raw_snippet.split(".")[0])[:70]
            if len(topic) < 3:
                continue
            start_page = int(match.group("start"))
            end_page = int(match.group("end")) if match.group("end") else start_page
            span_end = min(end_page, start_page + 5)
            excerpt_start = match.start()
            excerpt = re.sub(r"\s+", " ", content_md[excerpt_start : excerpt_start + 220]).strip()
            for target_page in range(start_page, span_end + 1):
                key = (system, pdf_page, target_page, topic.lower())
                if key in seen:
                    continue
                seen.add(key)
                records.append(
                    ErrataLinkRecord(
                        system=system,
                        errata_pdf_page=pdf_page,
                        errata_printed_page=printed_page,
                        target_book_role="core",
                        target_printed_page=target_page,
                        target_topic=topic,
                        excerpt=excerpt,
                    )
                )

        # 2. Known updated rules tables inside errata chapters lacking inline "(p. NNN)".
        content_flat = re.sub(r"\s+", " ", content_md)
        content_lower = content_flat.lower()
        for known_sys, known_topic, known_page in _KNOWN_UPDATED_TOPICS:
            if known_sys != system:
                continue
            if known_topic in content_lower:
                # Skip fallback if an explicit "(p. NNN)" link already covers this page & topic.
                already_covered = any(
                    r_sys == system
                    and r_pdf == pdf_page
                    and r_tgt == known_page
                    and (known_topic in r_topic or r_topic in known_topic)
                    for r_sys, r_pdf, r_tgt, r_topic in seen
                )
                if already_covered:
                    continue
                key = (system, pdf_page, known_page, known_topic)
                if key in seen:
                    continue
                seen.add(key)
                pos = content_lower.find(known_topic)
                excerpt = content_flat[max(0, pos - 40) : pos + 180].strip()
                records.append(
                    ErrataLinkRecord(
                        system=system,
                        errata_pdf_page=pdf_page,
                        errata_printed_page=printed_page,
                        target_book_role="core",
                        target_printed_page=known_page,
                        target_topic=known_topic.title(),
                        excerpt=excerpt,
                    )
                )

    return records


def find_errata_alerts(
    conn: sqlite3.Connection,
    system: str,
    *,
    printed_pages: Sequence[int] | None = None,
    query: str | None = None,
    limit: int = 3,
) -> list[dict[str, Any]]:
    """Find official errata alerts applicable to the given system, pages, or topic.

    Strictly scoped by ``system`` so V5 errata never fires on W5 or H5 pages
    inside the shared ``5th.db`` database.

    Args:
        conn: Open edition SQLite connection.
        system: Canonical game line ID.
        printed_pages: Optional sequence of printed page numbers being inspected.
        query: Optional search query text for topic-level matching.
        limit: Maximum number of alerts to return.

    Returns:
        List of structured errata alert dicts with source book, page, topic, and excerpt.
    """
    clauses: list[str] = []
    params: list[Any] = [system.lower()]

    if printed_pages:
        valid_pages = sorted({p for p in printed_pages if p is not None})
        if valid_pages:
            placeholders = ", ".join("?" for _ in valid_pages)
            clauses.append(f"e.target_printed_page IN ({placeholders})")
            params.extend(valid_pages)

    if query:
        tokens = [t.lower() for t in re.findall(r"[A-Za-z0-9]{4,}", query)][:5]
        for tok in tokens:
            clauses.append("LOWER(e.target_topic) LIKE ?")
            params.append(f"%{tok}%")

    if not clauses:
        return []

    sql = f"""
        SELECT DISTINCT
            b.title AS errata_book,
            b.filename AS errata_filename,
            e.errata_pdf_page,
            e.errata_printed_page,
            e.target_printed_page,
            e.target_topic,
            e.excerpt
        FROM errata_links e
        JOIN books b ON b.id = e.errata_book_id
        WHERE e.system = ?
          AND ({" OR ".join(clauses)})
        ORDER BY e.target_printed_page ASC, b.book_role ASC
        LIMIT ?
    """
    params.append(limit)
    rows = conn.execute(sql, params).fetchall()

    alerts: list[dict[str, Any]] = []
    for row in rows:
        err_page = (
            row["errata_printed_page"]
            if row["errata_printed_page"] is not None
            else row["errata_pdf_page"]
        )
        alerts.append(
            {
                "errata_book": row["errata_book"],
                "errata_filename": row["errata_filename"],
                "errata_page": err_page,
                "errata_pdf_page": row["errata_pdf_page"],
                "target_printed_page": row["target_printed_page"],
                "topic": row["target_topic"],
                "excerpt": row["excerpt"],
                "message": (
                    f"[ERRATA ALERT] '{row['target_topic']}' "
                    f"(p. {row['target_printed_page'] or '?'}) may be amended by "
                    f"{row['errata_book']}, p. {err_page}."
                ),
            }
        )
    return alerts
