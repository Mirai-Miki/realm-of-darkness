"""Developer and ops CLI for the edition-isolated Sourcebook Oracle."""

from __future__ import annotations

import argparse
import json
import logging
import sys
from dataclasses import asdict
from typing import Any

from realm_oracle.core.catalog import check_errata, get_catalog, get_stats, get_toc, search_tables
from realm_oracle.core.config import EDITIONS
from realm_oracle.core.reader import read_pages, read_section, search_sections
from realm_oracle.core.render import render_page_to_png
from realm_oracle.core.search import search_chunks


def _configure_utf8() -> None:
    """Force UTF-8 console streams on Windows so bullet/dot glyphs print cleanly."""
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def _print_alerts(alerts: list[dict[str, Any]]) -> None:
    """Render automatic ``[ERRATA ALERT]`` banners above CLI outputs."""
    for alert in alerts:
        print(f"!!! {alert['message']}")
    if alerts:
        print()


def _cmd_search(args: argparse.Namespace) -> None:
    data = search_chunks(
        args.edition,
        args.query,
        system=args.system,
        prefer_system=args.prefer_system,
        book=args.book,
        mechanics_only=args.mechanics_only,
        per_book=args.per_book,
        limit=args.limit,
        mode=args.mode,
        rerank=not args.no_rerank,
    )
    if args.json:
        print(json.dumps(data, indent=2))
        return
    _print_alerts(data["errata_alerts"])
    results = data["results"]
    if not results:
        print("NO_RESULTS_FOUND")
        return
    print(f"MODE: {data['mode_used']} | TIME: {data['elapsed_ms']} ms\n")
    for idx, r in enumerate(results, start=1):
        print(
            f"=== RESULT {idx}/{len(results)} [{r['edition']}/{r['system']}] ({r['book_role']}) ==="
        )
        print(f"CITATION: {r['citation']} | SECTION: {r['section']} | SCORE: {r['score']}")
        print(r["content"])
        print("=" * 40 + "\n")


def _cmd_sections(args: argparse.Namespace) -> None:
    rows = search_sections(
        args.edition, args.query, system=args.system, book=args.book, limit=args.limit
    )
    if args.json:
        print(json.dumps(rows, indent=2))
        return
    if not rows:
        print("NO_SECTIONS_FOUND")
        return
    current_book = ""
    for s in rows:
        if s["book"] != current_book:
            current_book = s["book"]
            print(
                f"\n[{s['edition'].upper()}/{s['system'].upper()}] {current_book} ({s['title']}):"
            )
        indent = "  " * max(1, int(s["level"]))
        print(
            f"{indent}- '{s['section']}' (pp. {s['start_page']}-{s['end_page']}) -> {s['citation']}"
        )


def _cmd_read_section(args: argparse.Namespace) -> None:
    sec = read_section(
        args.edition,
        args.book,
        args.section,
        system=args.system,
        max_pages=args.max_pages,
        page_offset=args.page_offset,
    )
    if sec is None:
        sys.stderr.write(f"ERROR: No section '{args.section}' found in '{args.book}'.\n")
        sys.exit(1)
    if args.json:
        print(json.dumps(sec, indent=2))
        return
    _print_alerts(sec["errata_alerts"])
    print(f"=== [{sec['edition']}/{sec['system']}] {sec['citation']} ===")
    if sec["continuation_hint"]:
        print(f"NOTE: {sec['continuation_hint']}")
    print()
    print(sec["content"])
    if sec["other_matches"]:
        print("\n--- OTHER MATCHES ---")
        for m in sec["other_matches"][:5]:
            print(
                f"  - [{m['system']}] {m['book']}: '{m['section']}' "
                f"(pp. {m['start_page']}-{m['end_page']})"
            )


def _cmd_page(args: argparse.Namespace) -> None:
    res = read_pages(
        args.edition,
        args.book,
        args.page,
        end_page=args.end_page,
        system=args.system,
        page_type="pdf" if args.pdf_page else "printed",
    )
    if res is None:
        sys.stderr.write(f"ERROR: Page {args.page} not found for '{args.book}' ({args.edition}).\n")
        sys.exit(1)
    if args.json:
        print(json.dumps(res, indent=2))
        return
    _print_alerts(res["errata_alerts"])
    print(
        f"=== [{res['edition']}/{res['system']}] {res['citation']} "
        f"| OFFSET: {res['page_offset']} ===\n"
    )
    print(res["content"])


def _cmd_tables(args: argparse.Namespace) -> None:
    data = search_tables(
        args.edition,
        args.query,
        system=args.system,
        book=args.book,
        mechanics_only=args.mechanics_only,
        limit=args.limit,
    )
    if args.json:
        print(json.dumps(data, indent=2))
        return
    _print_alerts(data["errata_alerts"])
    if not data["tables"]:
        print("NO_TABLES_FOUND")
        return
    for idx, t in enumerate(data["tables"], start=1):
        print(f"=== TABLE {idx}/{len(data['tables'])} {t['citation']} ({t['caption']}) ===")
        print(t["markdown"])
        print()


def _cmd_errata(args: argparse.Namespace) -> None:
    rows = check_errata(
        args.edition,
        system=args.system,
        query=args.query,
        printed_page=args.page,
        limit=args.limit,
    )
    if args.json:
        print(json.dumps(rows, indent=2))
        return
    if not rows:
        print("NO_ERRATA_FOUND")
        return
    for r in rows:
        print(
            f"[{r['system']}] {r['topic']} (core p. {r['target_printed_page'] or '?'}) "
            f"<- {r['errata_book']}, p. {r['errata_page']}"
        )
        print(f"  {r['excerpt']}\n")


def _cmd_render_page(args: argparse.Namespace) -> None:
    res = render_page_to_png(
        args.edition,
        args.book,
        args.page,
        system=args.system,
        page_type="pdf" if args.pdf_page else "printed",
        dpi=args.dpi,
    )
    print(json.dumps(res, indent=2) if args.json else f"{res['png_path']} ({res['citation']})")


def _cmd_toc(args: argparse.Namespace) -> None:
    toc = get_toc(args.edition, args.book, system=args.system, max_depth=args.max_depth)
    if toc is None:
        sys.stderr.write(f"ERROR: No book matched '{args.book}' ({args.edition}).\n")
        sys.exit(1)
    if args.json:
        print(json.dumps(toc, indent=2))
        return
    print(
        f"=== TOC: [{toc['edition']}/{toc['system']}] {toc['title']} "
        f"(offset={toc['page_offset']}) ==="
    )
    for s in toc["sections"]:
        indent = "  " * int(s["level"])
        print(f"{indent}- {s['title']} (pp. {s['start_page']}-{s['end_page']}) [{s['source']}]")


def _cmd_catalog(args: argparse.Namespace) -> None:
    rows = get_catalog(args.edition, system=args.system, role=args.role)
    if args.json:
        print(json.dumps(rows, indent=2))
        return
    print(f"CATALOG [{args.edition}] ({len(rows)} books):")
    for r in rows:
        print(
            f"  [{r['system']}|{r['book_role']}] {r['book']} "
            f"({r['pages']}p, offset={r['page_offset']}, {r['sections']} sec, {r['tables']} tbl)"
        )


def _cmd_stats(args: argparse.Namespace) -> None:
    stats = get_stats(args.edition)
    print(json.dumps(stats, indent=2))


def _cmd_ingest(args: argparse.Namespace) -> None:
    from realm_oracle.ingest.indexer import ingest_books

    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    summary = ingest_books(
        edition=args.edition,
        system=args.system,
        book_filter=args.book,
        engine=args.engine,
        ocr_mode=args.ocr,
        batch_pages=args.batch_pages,
        vram_fraction=args.vram_fraction,
        force=args.force,
        include_sheets=args.include_sheets,
        skip_embed=args.skip_embed,
    )
    print(json.dumps(asdict(summary), indent=2))


def _cmd_reindex(args: argparse.Namespace) -> None:
    from realm_oracle.ingest.indexer import reindex_from_cache

    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    summary = reindex_from_cache(
        edition=args.edition,
        system=args.system,
        skip_embed=args.skip_embed,
        refresh_offsets=not args.no_refresh_offsets,
    )
    print(json.dumps(asdict(summary), indent=2))


def build_parser() -> argparse.ArgumentParser:
    """Construct the CLI argument parser for ``oracle``.

    Returns:
        Configured ``ArgumentParser`` instance.
    """
    parser = argparse.ArgumentParser(description="Realm Edition-Isolated Sourcebook Oracle CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_s = sub.add_parser("search", help="Hybrid FTS5 + vector + cross-encoder search")
    p_s.add_argument("query")
    p_s.add_argument("--edition", required=True, choices=EDITIONS)
    p_s.add_argument("--system", default=None)
    p_s.add_argument("--prefer-system", default=None)
    p_s.add_argument("--book", default=None)
    p_s.add_argument("--mechanics-only", action="store_true")
    p_s.add_argument("--per-book", type=int, default=None)
    p_s.add_argument("--limit", type=int, default=5)
    p_s.add_argument("--mode", choices=("hybrid", "fts", "semantic"), default="hybrid")
    p_s.add_argument("--no-rerank", action="store_true")
    p_s.add_argument("--json", action="store_true")

    p_sec = sub.add_parser("sections", help="Search hierarchical section headings")
    p_sec.add_argument("query")
    p_sec.add_argument("--edition", required=True, choices=EDITIONS)
    p_sec.add_argument("--system", default=None)
    p_sec.add_argument("--book", default=None)
    p_sec.add_argument("--limit", type=int, default=50)
    p_sec.add_argument("--json", action="store_true")

    p_rs = sub.add_parser("read-section", help="Read full contiguous section with pagination")
    p_rs.add_argument("--edition", required=True, choices=EDITIONS)
    p_rs.add_argument("--book", required=True)
    p_rs.add_argument("--section", required=True)
    p_rs.add_argument("--system", default=None)
    p_rs.add_argument("--max-pages", type=int, default=10)
    p_rs.add_argument("--page-offset", type=int, default=0)
    p_rs.add_argument("--json", action="store_true")

    p_pg = sub.add_parser("page", help="Read printed or PDF page range")
    p_pg.add_argument("--edition", required=True, choices=EDITIONS)
    p_pg.add_argument("--book", required=True)
    p_pg.add_argument("--page", type=int, required=True)
    p_pg.add_argument("--end-page", type=int, default=None)
    p_pg.add_argument("--system", default=None)
    p_pg.add_argument("--pdf-page", action="store_true")
    p_pg.add_argument("--json", action="store_true")

    p_tb = sub.add_parser("tables", help="Search TableFormer Markdown tables")
    p_tb.add_argument("query")
    p_tb.add_argument("--edition", required=True, choices=EDITIONS)
    p_tb.add_argument("--system", default=None)
    p_tb.add_argument("--book", default=None)
    p_tb.add_argument("--mechanics-only", action="store_true")
    p_tb.add_argument("--limit", type=int, default=5)
    p_tb.add_argument("--json", action="store_true")

    p_er = sub.add_parser("errata", help="Look up official errata links")
    p_er.add_argument("--edition", required=True, choices=EDITIONS)
    p_er.add_argument("--system", default=None)
    p_er.add_argument("--query", default=None)
    p_er.add_argument("--page", type=int, default=None)
    p_er.add_argument("--limit", type=int, default=10)
    p_er.add_argument("--json", action="store_true")

    p_rp = sub.add_parser("render-page", help="Render PDF page to PNG for visual inspection")
    p_rp.add_argument("--edition", required=True, choices=EDITIONS)
    p_rp.add_argument("--book", required=True)
    p_rp.add_argument("--page", type=int, required=True)
    p_rp.add_argument("--system", default=None)
    p_rp.add_argument("--pdf-page", action="store_true")
    p_rp.add_argument("--dpi", type=int, default=150)
    p_rp.add_argument("--json", action="store_true")

    p_toc = sub.add_parser("toc", help="View book table of contents")
    p_toc.add_argument("--edition", required=True, choices=EDITIONS)
    p_toc.add_argument("--book", required=True)
    p_toc.add_argument("--system", default=None)
    p_toc.add_argument("--max-depth", type=int, default=None)
    p_toc.add_argument("--json", action="store_true")

    p_cat = sub.add_parser("catalog", help="List indexed books in an edition")
    p_cat.add_argument("--edition", required=True, choices=EDITIONS)
    p_cat.add_argument("--system", default=None)
    p_cat.add_argument("--role", default=None)
    p_cat.add_argument("--json", action="store_true")

    p_st = sub.add_parser("stats", help="Show index health metrics")
    p_st.add_argument("--edition", choices=EDITIONS, default=None)

    p_in = sub.add_parser("ingest", help="Extract new/changed PDFs and sync edition DBs")
    p_in.add_argument("--edition", choices=EDITIONS, default=None)
    p_in.add_argument("--system", default=None)
    p_in.add_argument("--book", default=None)
    p_in.add_argument("--engine", choices=("docling", "pymupdf"), default="docling")
    p_in.add_argument("--ocr", choices=("auto", "always", "never"), default="auto")
    p_in.add_argument("--batch-pages", type=int, default=None)
    p_in.add_argument(
        "--vram-fraction",
        type=float,
        default=0.85,
        help="Max fraction of GPU VRAM to use (0.25-0.95, default 0.85)",
    )
    p_in.add_argument("--force", action="store_true")
    p_in.add_argument("--include-sheets", action="store_true")
    p_in.add_argument("--skip-embed", action="store_true")

    p_ri = sub.add_parser("reindex", help="Rebuild edition DBs from cached JSON without Docling")
    p_ri.add_argument("--edition", choices=EDITIONS, default=None)
    p_ri.add_argument("--system", default=None)
    p_ri.add_argument("--skip-embed", action="store_true")
    p_ri.add_argument(
        "--no-refresh-offsets",
        action="store_true",
        help="Skip recomputing printed-page offsets from source PDFs",
    )

    return parser


def main(argv: list[str] | None = None) -> None:
    """Entrypoint for the ``oracle`` command-line tool.

    Args:
        argv: Optional argument list (defaults to ``sys.argv[1:]``).
    """
    _configure_utf8()
    parser = build_parser()
    args = parser.parse_args(argv)
    dispatch = {
        "search": _cmd_search,
        "sections": _cmd_sections,
        "read-section": _cmd_read_section,
        "page": _cmd_page,
        "tables": _cmd_tables,
        "errata": _cmd_errata,
        "render-page": _cmd_render_page,
        "toc": _cmd_toc,
        "catalog": _cmd_catalog,
        "stats": _cmd_stats,
        "ingest": _cmd_ingest,
        "reindex": _cmd_reindex,
    }
    dispatch[args.command](args)


if __name__ == "__main__":
    main()
