"""FastMCP v2 server (``MCPServer``) supporting stdio and streamable-http transports.

All logging is strictly routed to ``stderr`` so ``stdio`` JSON-RPC frames on
``stdout`` are never corrupted. This module never imports ``torch`` or ``docling``.
"""

from __future__ import annotations

import argparse
import logging
import sys
from collections.abc import Callable
from typing import Any, Literal

from mcp.server.mcpserver import MCPServer

from realm_oracle.core.catalog import (
    check_errata,
    get_catalog,
    get_stats,
    get_toc,
    search_tables,
)
from realm_oracle.core.config import Edition
from realm_oracle.core.reader import read_pages, read_section, search_sections
from realm_oracle.core.render import render_page_to_png
from realm_oracle.core.search import SearchMode, search_chunks

# Route all diagnostics strictly to stderr so stdio MCP protocol frames stay clean.
logging.basicConfig(
    level=logging.INFO,
    stream=sys.stderr,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

mcp = MCPServer("sourcebook-oracle")


def _safe_call(fn: Callable[..., Any], *args: Any, **kwargs: Any) -> Any:
    """Convert expected validation/not-found errors into structured MCP error dicts."""
    try:
        return fn(*args, **kwargs)
    except (ValueError, FileNotFoundError) as exc:
        return {"error": str(exc)}


@mcp.tool()
def oracle_search(
    edition: Edition,
    query: str,
    system: str | None = None,
    prefer_system: str | None = None,
    book: str | None = None,
    mechanics_only: bool = False,
    per_book: int | None = None,
    limit: int = 5,
    mode: SearchMode = "hybrid",
    rerank: bool = True,
) -> dict[str, Any]:
    """Search official TTRPG sourcebooks within a single physically isolated edition.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
            Prevents cross-edition contamination while keeping intra-edition lore shared.
        query: Search query for rules, mechanics, traits, or lore.
        system: Optional hard game-line filter inside the edition (e.g., ``"v5"``).
        prefer_system: Optional soft boost (1.15x) keeping shared edition lore visible.
        book: Optional book filename/title substring filter.
        mechanics_only: Exclude adventure/story modules and character sheets when ``True``.
        per_book: Optional cap on hits per matching sourcebook (sweep mode).
        limit: Maximum number of results to return.
        mode: Retrieval strategy (``"hybrid"``, ``"fts"``, or ``"semantic"``).
        rerank: Apply ``Xenova/ms-marco-MiniLM-L-6-v2`` cross-encoder reranking.

    Returns:
        Structured dict with ``results``, ``errata_alerts``, ``mode_used``, and ``elapsed_ms``.
    """
    result: dict[str, Any] = _safe_call(
        search_chunks,
        edition,
        query,
        system=system,
        prefer_system=prefer_system,
        book=book,
        mechanics_only=mechanics_only,
        per_book=per_book,
        limit=limit,
        mode=mode,
        rerank=rerank,
    )
    return result


@mcp.tool()
def oracle_sections(
    edition: Edition,
    query: str,
    system: str | None = None,
    book: str | None = None,
    limit: int = 50,
) -> list[dict[str, Any]] | dict[str, Any]:
    """Discover chapter and section headings with hierarchical printed page spans.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        query: Section heading query (e.g., ``"Advantage"``, ``"Frenzy"``, ``"Gift"``).
        system: Optional hard game-line filter inside the edition.
        book: Optional book filename/title substring filter.
        limit: Maximum number of section matches.

    Returns:
        List of matching sections with breadcrumbs and printed page ranges.
    """
    result: list[dict[str, Any]] | dict[str, Any] = _safe_call(
        search_sections, edition, query, system=system, book=book, limit=limit
    )
    return result


@mcp.tool()
def oracle_read_section(
    edition: Edition,
    book: str,
    section: str,
    system: str | None = None,
    max_pages: int = 10,
    page_offset: int = 0,
) -> dict[str, Any]:
    """Read a full contiguous section across page boundaries with pagination and alerts.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        book: Book filename, title, or relative path substring.
        section: Section heading or breadcrumb substring (falls back to stemmed FTS5).
        system: Optional hard game-line filter inside the edition.
        max_pages: Maximum pages returned in this call (default 10, max 30).
        page_offset: Page offset for continuing truncated long chapters.

    Returns:
        Section Markdown content, ``errata_alerts``, ``other_matches``, and pagination hints.
    """
    result: dict[str, Any] | None = _safe_call(
        read_section,
        edition,
        book,
        section,
        system=system,
        max_pages=max_pages,
        page_offset=page_offset,
    )
    if result is None:
        return {"error": f"No section matching '{section}' found in '{book}' ({edition})."}
    return result


@mcp.tool()
def oracle_read_pages(
    edition: Edition,
    book: str,
    start_page: int,
    end_page: int | None = None,
    system: str | None = None,
    page_type: Literal["printed", "pdf"] = "printed",
) -> dict[str, Any]:
    """Read one or more contiguous pages (defaulting to printed book page numbering).

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        book: Book filename, title, or relative path substring.
        start_page: First page number (inclusive).
        end_page: Optional final page number (inclusive, max 15 pages per call).
        system: Optional hard game-line filter inside the edition.
        page_type: ``"printed"`` (default) or ``"pdf"``.

    Returns:
        Markdown page content with printed/PDF citation and ``errata_alerts``.
    """
    result: dict[str, Any] | None = _safe_call(
        read_pages,
        edition,
        book,
        start_page,
        end_page=end_page,
        system=system,
        page_type=page_type,
    )
    if result is None:
        return {
            "error": (
                f"No {page_type} page range {start_page}-{end_page or start_page} "
                f"found for '{book}' ({edition})."
            )
        }
    return result


@mcp.tool()
def oracle_lookup_tables(
    edition: Edition,
    query: str,
    system: str | None = None,
    prefer_system: str | None = None,
    book: str | None = None,
    mechanics_only: bool = False,
    limit: int = 5,
) -> dict[str, Any]:
    """Search extracted TableFormer Markdown tables by caption, headers, or cells.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        query: Table query (e.g., ``"blood potency"``, ``"weapon damage"``).
        system: Optional hard game-line filter inside the edition.
        prefer_system: Optional soft boost (1.15x) keeping shared edition lore visible.
        book: Optional book filename/title substring filter.
        mechanics_only: Exclude adventure/story modules and character sheets when ``True``.
        limit: Maximum number of tables to return.

    Returns:
        Dict containing intact GFM Markdown tables and system-scoped ``errata_alerts``.
    """
    result: dict[str, Any] = _safe_call(
        search_tables,
        edition,
        query,
        system=system,
        prefer_system=prefer_system,
        book=book,
        mechanics_only=mechanics_only,
        limit=limit,
    )
    return result


@mcp.tool()
def oracle_check_errata(
    edition: Edition,
    system: str | None = None,
    query: str | None = None,
    printed_page: int | None = None,
    limit: int = 10,
) -> list[dict[str, Any]] | dict[str, Any]:
    """Look up official errata and rules updates by system, topic, or core printed page.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        system: Optional hard game-line filter (recommended, e.g., ``"v5"``).
        query: Optional topic keyword substring.
        printed_page: Optional printed page number in the core rulebook.
        limit: Maximum number of errata entries to return.

    Returns:
        List of official errata links with source book, page, topic, and excerpt.
    """
    result: list[dict[str, Any]] | dict[str, Any] = _safe_call(
        check_errata,
        edition,
        system=system,
        query=query,
        printed_page=printed_page,
        limit=limit,
    )
    return result


@mcp.tool()
def oracle_render_page(
    edition: Edition,
    book: str,
    page: int,
    system: str | None = None,
    page_type: Literal["printed", "pdf"] = "printed",
    dpi: int = 150,
) -> dict[str, Any]:
    """Render an exact sourcebook page to PNG for visual inspection via ``read_file``.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        book: Book filename, title, or relative path substring.
        page: Page number to render.
        system: Optional hard game-line filter inside the edition.
        page_type: ``"printed"`` (default) or ``"pdf"``.
        dpi: Render DPI (clamped between 72 and 300).

    Returns:
        Dict with ``png_path``, image dimensions, and citation metadata.
    """
    result: dict[str, Any] = _safe_call(
        render_page_to_png,
        edition,
        book,
        page,
        system=system,
        page_type=page_type,
        dpi=dpi,
    )
    return result


@mcp.tool()
def oracle_toc(
    edition: Edition,
    book: str,
    system: str | None = None,
    max_depth: int | None = None,
) -> dict[str, Any]:
    """Return the hierarchical table of contents for a sourcebook.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        book: Book filename, title, or relative path substring.
        system: Optional hard game-line filter inside the edition.
        max_depth: Optional max heading depth (0 = chapters only).

    Returns:
        TOC dict or error message if no matching book was found.
    """
    result: dict[str, Any] | None = _safe_call(
        get_toc, edition, book, system=system, max_depth=max_depth
    )
    if result is None:
        return {"error": f"No book matched '{book}' in edition '{edition}'."}
    return result


@mcp.tool()
def oracle_catalog(
    edition: Edition,
    system: str | None = None,
    role: str | None = None,
) -> list[dict[str, Any]] | dict[str, Any]:
    """List indexed sourcebooks, roles, page offsets, and counts for an edition.

    Args:
        edition: Required rules edition (``"5th"``, ``"20th"``, or ``"cod"``).
        system: Optional hard game-line filter inside the edition.
        role: Optional ``book_role`` filter (``core``, ``errata``, ``supplement``, etc.).

    Returns:
        Sorted list of indexed sourcebook summaries.
    """
    result: list[dict[str, Any]] | dict[str, Any] = _safe_call(
        get_catalog, edition, system=system, role=role
    )
    return result


@mcp.tool()
def oracle_stats(edition: Edition | None = None) -> list[dict[str, Any]] | dict[str, Any]:
    """Return index health, DB sizes, book counts, and coverage metrics across editions.

    Args:
        edition: Optional single edition to inspect; returns all editions when omitted.

    Returns:
        List of per-edition health summary dicts.
    """
    result: list[dict[str, Any]] | dict[str, Any] = _safe_call(get_stats, edition)
    return result


def main(argv: list[str] | None = None) -> None:
    """Launch the Sourcebook Oracle MCP server over stdio or streamable-http.

    Args:
        argv: Optional command-line arguments (defaults to ``sys.argv[1:]``).
    """
    parser = argparse.ArgumentParser(description="Realm Sourcebook Oracle MCP Server")
    parser.add_argument(
        "--transport",
        choices=("stdio", "streamable-http"),
        default="stdio",
        help="MCP transport protocol (default: stdio)",
    )
    parser.add_argument("--host", type=str, default="127.0.0.1", help="HTTP bind host")
    parser.add_argument("--port", type=int, default=8090, help="HTTP bind port")
    args = parser.parse_args(argv)

    if args.transport == "streamable-http":
        mcp.run(transport="streamable-http", host=args.host, port=args.port)
    else:
        mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
