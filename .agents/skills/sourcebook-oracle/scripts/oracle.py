#!/usr/bin/env python3
"""
TTRPG Sourcebook Oracle - Agent-Optimized CLI for Dev AI Cross-Referencing.
Provides section navigation, multi-book sweeps, and continuous reading.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# Ensure UTF-8 output on Windows consoles
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

import engine


def cmd_search(args: argparse.Namespace) -> None:
    data = engine.search_pages(
        db_path=args.db,
        query=args.query,
        system_filter=args.system,
        edition_filter=args.edition,
        book_filter=args.book,
        limit=args.limit,
        per_book=args.per_book,
    )
    if args.json:
        print(json.dumps(data, indent=2))
        return

    if data["cross_contamination_hazard"]:
        print("!" * 72)
        print("! WARNING: CROSS-CONTAMINATION HAZARD                                  !")
        print("! Results span multiple incompatible game editions!                    !")
        print("! Always specify --system (e.g. --system w5 vs v20) to isolate rules.  !")
        print("!" * 72 + "\n")

    results = data["results"]
    if not results:
        print("NO_RESULTS_FOUND")
        return

    for idx, r in enumerate(results, start=1):
        print(f"=== RESULT {idx}/{len(results)} ===")
        print(f"EDITION:  {r['edition']}")
        print(f"SYSTEM:   {r['system']}")
        print(f"BOOK:     {r['book']} ({r['path']})")
        print(f"PAGE:     {r['page']}")
        print(f"SECTION:  {r['section']}")
        print(f"CITATION: {r['citation']}")
        print(f"EXCERPT:\n{r['snippet']}")
        print("=" * 18 + "\n")


def cmd_sections(args: argparse.Namespace) -> None:
    sections = engine.search_sections(
        db_path=args.db,
        query=args.query,
        system_filter=args.system,
        edition_filter=args.edition,
        book_filter=args.book,
        limit=args.limit,
    )
    if args.json:
        print(json.dumps(sections, indent=2))
        return

    if not sections:
        print("NO_SECTIONS_FOUND")
        return

    print(f"MATCHED SECTIONS ({len(sections)} matches):")
    current_book = None
    for s in sections:
        if s["book"] != current_book:
            current_book = s["book"]
            print(f"\n[{s['edition'].upper()}/{s['system'].upper()}] {current_book} ({s['title']}):")
        indent = "  " * max(1, s["level"])
        print(f"{indent}- '{s['section']}' (pp. {s['start_page']}–{s['end_page']}) -> {s['citation']}")


def cmd_read_section(args: argparse.Namespace) -> None:
    sec = engine.get_section_content(
        db_path=args.db,
        book_filter=args.book,
        section_filter=args.section,
    )
    if not sec:
        sys.stderr.write(f"ERROR: No section matching '{args.section}' found in '{args.book}'.\n")
        sys.exit(1)

    if args.json:
        print(json.dumps(sec, indent=2))
        return

    print(f"=== SECTION: [{sec['edition']}/{sec['system']}] {sec['book']} ===")
    print(f"TITLE:    {sec['section']}")
    print(f"PAGES:    pp. {sec['start_page']}–{sec['end_page']}")
    print(f"CITATION: {sec['citation']}\n")
    print(sec["content"])
    print("=" * 60)


def cmd_page(args: argparse.Namespace) -> None:
    p = engine.get_page_content(
        db_path=args.db,
        book_filter=args.book,
        page_number=args.page,
    )
    if not p:
        sys.stderr.write(f"ERROR: Page {args.page} not found for book matching '{args.book}'.\n")
        sys.exit(1)

    if args.json:
        print(json.dumps(p, indent=2))
        return

    print(f"=== [EDITION: {p['edition']}] [SYSTEM: {p['system']}] [BOOK: {p['book']}] [PAGE: {p['page']}] ===")
    print(f"SECTION:  {p['section'] or 'N/A'}")
    print(f"CITATION: {p['citation']}\n")
    print(p["content"])
    print("=" * 60)


def cmd_toc(args: argparse.Namespace) -> None:
    toc = engine.get_toc(db_path=args.db, book_filter=args.book)
    if not toc:
        sys.stderr.write(f"ERROR: No book matched '{args.book}'.\n")
        sys.exit(1)

    if args.json:
        print(json.dumps(toc, indent=2))
        return

    print(f"=== TABLE OF CONTENTS: [{toc['edition']}/{toc['system']}] {toc['title']} ({toc['book']}) ===")
    for s in toc["sections"]:
        indent = "  " * s["level"]
        print(f"{indent}- {s['title']} (p. {s['page']})")
    print("=" * 60)


def cmd_map(args: argparse.Namespace) -> None:
    maps = engine.get_map(
        db_path=args.db,
        system_filter=args.system,
        edition_filter=args.edition,
    )
    if args.json:
        print(json.dumps(maps, indent=2))
        return

    print(f"SOURCEBOOK MAP ({len(maps)} books):")
    for b in maps:
        print(f"\n=== [{b['edition'].upper()}/{b['system'].upper()}] {b['book']} ({b['pages']}p) ===")
        for c in b["chapters"]:
            print(f"  • {c['title']} (p. {c['page']})")


def cmd_list(args: argparse.Namespace) -> None:
    books = engine.get_books_list(db_path=args.db)
    if args.json:
        print(json.dumps(books, indent=2))
        return

    print(f"INDEXED SOURCEBOOKS ({len(books)} books total):")
    current_system = None
    for b in books:
        sys_key = f"[{b['edition'].upper()}] {b['system'].upper()}"
        if sys_key != current_system:
            current_system = sys_key
            print(f"\n--- {sys_key} ---")
        print(f"  {b['book']} ({b['pages']} pages)")


def cmd_index(args: argparse.Namespace) -> None:
    print(f"Indexing sourcebooks from: {args.root.resolve()}")
    indexed, skipped = engine.index_books(
        books_root=args.root,
        db_path=args.db,
        force=args.force,
        system_filter=args.system,
    )
    print(f"\nIndexing complete! {indexed} books indexed, {skipped} unchanged books skipped.")


def main() -> None:
    parser = argparse.ArgumentParser(description="TTRPG Sourcebook Oracle for Dev AI Cross-Referencing")
    parser.add_argument("--db", type=Path, default=engine.DEFAULT_DB_PATH, help="Path to SQLite FTS5 database")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # search
    p_search = subparsers.add_parser("search", help="Full-text search across book content")
    p_search.add_argument("query", type=str, help="Search query")
    p_search.add_argument("--system", type=str, default=None, help="System filter (w5, v5, v20, etc.)")
    p_search.add_argument("--edition", type=str, default=None, help="Edition filter (5th, 20th, cod)")
    p_search.add_argument("--book", type=str, default=None, help="Book name filter")
    p_search.add_argument("--limit", type=int, default=5, help="Max results")
    p_search.add_argument("--per-book", type=int, default=None, help="Max results PER matching book")
    p_search.add_argument("--json", action="store_true", help="Output JSON")

    # sections
    p_sec = subparsers.add_parser("sections", help="Search chapter and section titles across books")
    p_sec.add_argument("query", type=str, help="Section title query (e.g. 'Advantage', 'Frenzy')")
    p_sec.add_argument("--system", type=str, default=None, help="System filter (w5, v5, v20, etc.)")
    p_sec.add_argument("--edition", type=str, default=None, help="Edition filter (5th, 20th, cod)")
    p_sec.add_argument("--book", type=str, default=None, help="Book name filter")
    p_sec.add_argument("--limit", type=int, default=50, help="Max sections")
    p_sec.add_argument("--json", action="store_true", help="Output JSON")

    # read-section
    p_rsec = subparsers.add_parser("read-section", help="Read continuous text of an entire section")
    p_rsec.add_argument("--book", type=str, required=True, help="Book filter pattern")
    p_rsec.add_argument("--section", type=str, required=True, help="Section title pattern")
    p_rsec.add_argument("--json", action="store_true", help="Output JSON")

    # page
    p_page = subparsers.add_parser("page", help="Read full page text")
    p_page.add_argument("--book", type=str, required=True, help="Book filter pattern")
    p_page.add_argument("--page", type=int, required=True, help="Page number")
    p_page.add_argument("--json", action="store_true", help="Output JSON")

    # toc
    p_toc = subparsers.add_parser("toc", help="View full table of contents for a book")
    p_toc.add_argument("--book", type=str, required=True, help="Book filter pattern")
    p_toc.add_argument("--json", action="store_true", help="Output JSON")

    # map
    p_map = subparsers.add_parser("map", help="Display chapter map of all books in a system")
    p_map.add_argument("--system", type=str, default=None, help="System filter")
    p_map.add_argument("--edition", type=str, default=None, help="Edition filter")
    p_map.add_argument("--json", action="store_true", help="Output JSON")

    # list
    p_list = subparsers.add_parser("list", help="List all indexed books")
    p_list.add_argument("--json", action="store_true", help="Output JSON")

    # index
    p_idx = subparsers.add_parser("index", help="Index PDF sourcebooks into FTS5")
    p_idx.add_argument("--root", type=Path, default=engine.DEFAULT_BOOKS_ROOT, help="Books directory")
    p_idx.add_argument("--force", action="store_true", help="Force reindexing")
    p_idx.add_argument("--system", type=str, default=None, help="Index only specific system")

    args = parser.parse_args()
    dispatch = {
        "search": cmd_search,
        "sections": cmd_sections,
        "read-section": cmd_read_section,
        "page": cmd_page,
        "toc": cmd_toc,
        "map": cmd_map,
        "list": cmd_list,
        "index": cmd_index,
    }
    dispatch[args.command](args)


if __name__ == "__main__":
    main()
