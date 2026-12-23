#!/usr/bin/env python3
"""
TTRPG Sourcebook Engine - Database, FTS5 Indexing & Hierarchical Document Retrieval.
"""

from __future__ import annotations

import os
import re
import sqlite3
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

try:
    import pypdf
except ImportError:
    pypdf = None


DEFAULT_CACHE_DIR = Path(".cache")
DEFAULT_DB_PATH = DEFAULT_CACHE_DIR / "sourcebook_oracle.db"
DEFAULT_BOOKS_ROOT = Path("notes/books")


def get_db(db_path: Path = DEFAULT_DB_PATH) -> sqlite3.Connection:
    """Initialize SQLite database with required tables and FTS5 virtual index."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path))
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")

    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS books (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            relative_path TEXT UNIQUE NOT NULL,
            filename TEXT NOT NULL,
            edition TEXT NOT NULL,
            system TEXT NOT NULL,
            title TEXT NOT NULL,
            page_count INTEGER NOT NULL,
            mtime REAL NOT NULL,
            file_size INTEGER NOT NULL
        );
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_books_system ON books(system);")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_books_edition ON books(edition);")

    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS sections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            book_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            page_number INTEGER NOT NULL,
            level INTEGER NOT NULL,
            FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
        );
        """
    )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_sections_book ON sections(book_id);")
    conn.execute("CREATE INDEX IF NOT EXISTS idx_sections_title ON sections(title);")

    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS pages (
            book_id INTEGER NOT NULL,
            page_number INTEGER NOT NULL,
            section_path TEXT NOT NULL,
            content TEXT NOT NULL,
            PRIMARY KEY (book_id, page_number),
            FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
        );
        """
    )

    conn.execute(
        """
        CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
            book_id UNINDEXED,
            page_number UNINDEXED,
            section_path UNINDEXED,
            content,
            tokenize='unicode61 remove_diacritics 1'
        );
        """
    )

    return conn


def detect_metadata(rel_path: Path) -> Tuple[str, str, str]:
    """Extracts edition, system, and clean title from folder hierarchy and filename."""
    parts = list(rel_path.parts)
    filename = rel_path.stem
    edition = "unknown"
    system = "unknown"

    if len(parts) >= 2:
        top = parts[0].lower()
        if "5th" in top:
            edition = "5th"
        elif "20th" in top:
            edition = "20th"
        elif "cod" in top:
            edition = "cod"

    if len(parts) >= 3:
        system = parts[1].lower()
    elif len(parts) == 2 and system == "unknown":
        system = parts[0].lower()

    fn_lower = filename.lower()
    if system == "unknown":
        for sys_id in ["w5", "v5", "h5", "v20", "w20", "m20", "c20", "wr20", "dtf"]:
            if sys_id in fn_lower:
                system = sys_id
                edition = "5th" if sys_id.endswith("5") else "20th"
                break

    clean_title = filename.replace("_", " ").replace("-", " ")
    return edition, system, clean_title


def extract_outline_items(
    reader: Any, outline: Any, level: int = 0
) -> List[Tuple[str, int, int]]:
    """Recursively extracts (title, page_number, level) from PDF outline."""
    results: List[Tuple[str, int, int]] = []
    if not outline:
        return results

    for item in outline:
        if isinstance(item, list):
            results.extend(extract_outline_items(reader, item, level + 1))
        elif hasattr(item, "title"):
            try:
                page_idx = reader.get_destination_page_number(item)
                results.append((str(item.title).strip(), page_idx + 1, level))
            except Exception:
                continue
    return results


def index_books(
    books_root: Path = DEFAULT_BOOKS_ROOT,
    db_path: Path = DEFAULT_DB_PATH,
    force: bool = False,
    system_filter: Optional[str] = None,
) -> Tuple[int, int]:
    """Walks books_root and indexes new/updated PDFs into SQLite FTS5."""
    if pypdf is None:
        raise RuntimeError("pypdf is not installed.")

    conn = get_db(db_path)
    pdf_files = sorted(books_root.rglob("*.pdf"))

    indexed_count = 0
    skipped_count = 0

    for pdf_path in pdf_files:
        rel_path = pdf_path.relative_to(books_root)
        edition, system, title = detect_metadata(rel_path)

        if system_filter and system != system_filter.lower():
            continue

        stat = pdf_path.stat()
        cur = conn.cursor()
        cur.execute(
            "SELECT id, mtime, file_size FROM books WHERE relative_path = ?",
            (str(rel_path).replace("\\", "/"),),
        )
        row = cur.fetchone()

        if row and not force:
            _, existing_mtime, existing_size = row
            if abs(existing_mtime - stat.st_mtime) < 1e-4 and existing_size == stat.st_size:
                skipped_count += 1
                continue

        try:
            reader = pypdf.PdfReader(str(pdf_path))
            page_count = len(reader.pages)
        except Exception:
            continue

        rel_str = str(rel_path).replace("\\", "/")
        if row:
            book_id = row[0]
            conn.execute("DELETE FROM pages_fts WHERE book_id = ?", (book_id,))
            conn.execute("DELETE FROM pages WHERE book_id = ?", (book_id,))
            conn.execute("DELETE FROM sections WHERE book_id = ?", (book_id,))
            conn.execute(
                "UPDATE books SET mtime=?, file_size=?, page_count=? WHERE id=?",
                (stat.st_mtime, stat.st_size, page_count, book_id),
            )
        else:
            cur.execute(
                """
                INSERT INTO books (relative_path, filename, edition, system, title, page_count, mtime, file_size)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (rel_str, pdf_path.name, edition, system, title, page_count, stat.st_mtime, stat.st_size),
            )
            book_id = cur.lastrowid

        sections: List[Tuple[str, int, int]] = []
        try:
            sections = extract_outline_items(reader, reader.outline)
            for s_title, s_page, s_level in sections:
                conn.execute(
                    "INSERT INTO sections (book_id, title, page_number, level) VALUES (?, ?, ?, ?)",
                    (book_id, s_title, s_page, s_level),
                )
        except Exception:
            pass

        sections_by_page = sorted(sections, key=lambda x: x[1])

        for page_idx, page in enumerate(reader.pages):
            page_num = page_idx + 1
            try:
                text = page.extract_text() or ""
            except Exception:
                text = ""

            active_section = ""
            for s_title, s_page, _ in sections_by_page:
                if s_page <= page_num:
                    active_section = s_title
                else:
                    break

            cleaned_text = re.sub(r"[ \t]+", " ", text).strip()
            if cleaned_text:
                conn.execute(
                    "INSERT INTO pages (book_id, page_number, section_path, content) VALUES (?, ?, ?, ?)",
                    (book_id, page_num, active_section, cleaned_text),
                )
                conn.execute(
                    "INSERT INTO pages_fts (book_id, page_number, section_path, content) VALUES (?, ?, ?, ?)",
                    (book_id, page_num, active_section, cleaned_text),
                )

        conn.commit()
        indexed_count += 1

    conn.close()
    return indexed_count, skipped_count


def search_pages(
    db_path: Path,
    query: str,
    system_filter: Optional[str] = None,
    edition_filter: Optional[str] = None,
    book_filter: Optional[str] = None,
    limit: int = 5,
    per_book: Optional[int] = None,
) -> Dict[str, Any]:
    """Full-text BM25 search across pages, with optional per-book partition limits."""
    conn = get_db(db_path)
    cur = conn.cursor()

    fts_tokens = [t for t in re.findall(r'[\w\-"]+', query) if t]
    if not fts_tokens:
        return {"cross_contamination_hazard": False, "results": []}

    fts_query = " ".join(fts_tokens)

    if per_book and per_book > 0:
        # Multi-book sweep query using CTE and ROW_NUMBER() window function
        where_clauses = ["1=1"]
        params: List[Any] = [fts_query]

        if system_filter:
            where_clauses.append("b.system = ?")
            params.append(system_filter.lower())
        if edition_filter:
            where_clauses.append("b.edition = ?")
            params.append(edition_filter.lower())
        if book_filter:
            where_clauses.append("(b.filename LIKE ? OR b.relative_path LIKE ?)")
            params.append(f"%{book_filter}%")
            params.append(f"%{book_filter}%")

        params.append(per_book)

        sql = f"""
            WITH matched AS (
                SELECT rowid, book_id, page_number,
                       snippet(pages_fts, 3, '>>>', '<<<', '...', 28) AS snip,
                       bm25(pages_fts) AS rank
                FROM pages_fts
                WHERE pages_fts MATCH ?
            ),
            ranked AS (
                SELECT m.book_id, m.page_number, m.snip, m.rank,
                       ROW_NUMBER() OVER (PARTITION BY m.book_id ORDER BY m.rank ASC) AS rn
                FROM matched m
                JOIN books b ON b.id = m.book_id
                WHERE {" AND ".join(where_clauses)}
            )
            SELECT
                b.edition, b.system, b.filename, b.relative_path, b.title,
                r.page_number, p.section_path, r.snip, r.rank
            FROM ranked r
            JOIN books b ON b.id = r.book_id
            JOIN pages p ON p.book_id = r.book_id AND p.page_number = r.page_number
            WHERE r.rn <= ?
            ORDER BY b.filename ASC, r.rank ASC
        """
    else:
        where_clauses = ["pages_fts MATCH ?"]
        params = [fts_query]

        if system_filter:
            where_clauses.append("b.system = ?")
            params.append(system_filter.lower())
        if edition_filter:
            where_clauses.append("b.edition = ?")
            params.append(edition_filter.lower())
        if book_filter:
            where_clauses.append("(b.filename LIKE ? OR b.relative_path LIKE ?)")
            params.append(f"%{book_filter}%")
            params.append(f"%{book_filter}%")

        sql = f"""
            SELECT
                b.edition, b.system, b.filename, b.relative_path, b.title,
                p.page_number, p.section_path,
                snippet(pages_fts, 3, '>>>', '<<<', '...', 28) AS snip,
                bm25(pages_fts) AS rank
            FROM pages_fts
            JOIN books b ON b.id = pages_fts.book_id
            JOIN pages p ON p.book_id = b.id AND p.page_number = pages_fts.page_number
            WHERE {" AND ".join(where_clauses)}
            ORDER BY rank ASC
            LIMIT ?
        """
        params.append(limit)

    cur.execute(sql, params)
    rows = cur.fetchall()

    distinct_editions = {r[0] for r in rows}
    hazard = len(distinct_editions) > 1 and not system_filter

    results = []
    for r in rows:
        results.append(
            {
                "edition": r[0],
                "system": r[1],
                "book": r[2],
                "path": r[3],
                "title": r[4],
                "page": r[5],
                "section": r[6] or "N/A",
                "citation": f"[{r[4]}, p. {r[5]}]",
                "snippet": r[7].strip(),
            }
        )

    return {"cross_contamination_hazard": hazard, "results": results}


def search_sections(
    db_path: Path,
    query: str,
    system_filter: Optional[str] = None,
    edition_filter: Optional[str] = None,
    book_filter: Optional[str] = None,
    limit: int = 50,
) -> List[Dict[str, Any]]:
    """Searches book chapters and section headings across books."""
    conn = get_db(db_path)
    cur = conn.cursor()

    where_clauses = ["s.title LIKE ?"]
    params: List[Any] = [f"%{query}%"]

    if system_filter:
        where_clauses.append("b.system = ?")
        params.append(system_filter.lower())
    if edition_filter:
        where_clauses.append("b.edition = ?")
        params.append(edition_filter.lower())
    if book_filter:
        where_clauses.append("(b.filename LIKE ? OR b.relative_path LIKE ?)")
        params.append(f"%{book_filter}%")
        params.append(f"%{book_filter}%")

    sql = f"""
        SELECT
            b.id, b.edition, b.system, b.filename, b.title,
            s.id, s.title, s.page_number, s.level
        FROM sections s
        JOIN books b ON b.id = s.book_id
        WHERE {" AND ".join(where_clauses)}
        ORDER BY b.filename ASC, s.page_number ASC
        LIMIT ?
    """
    params.append(limit)
    cur.execute(sql, params)
    rows = cur.fetchall()

    sections_list = []
    for r in rows:
        book_id, edition, system, fn, b_title, s_id, s_title, pnum, level = r
        # Find next section in this book to calculate page range
        cur.execute(
            "SELECT page_number FROM sections WHERE book_id = ? AND page_number > ? ORDER BY page_number ASC LIMIT 1",
            (book_id, pnum),
        )
        next_sec = cur.fetchone()
        end_page = (next_sec[0] - 1) if next_sec else pnum

        sections_list.append(
            {
                "edition": edition,
                "system": system,
                "book": fn,
                "title": b_title,
                "section": s_title,
                "start_page": pnum,
                "end_page": max(pnum, end_page),
                "level": level,
                "citation": f"[{b_title}, '{s_title}', pp. {pnum}-{max(pnum, end_page)}]",
            }
        )

    return sections_list


def get_section_content(
    db_path: Path,
    book_filter: str,
    section_filter: str,
) -> Optional[Dict[str, Any]]:
    """Retrieves full text of a section across its calculated page range."""
    conn = get_db(db_path)
    cur = conn.cursor()

    cur.execute(
        """
        SELECT b.id, b.edition, b.system, b.filename, b.title, s.title, s.page_number, s.level
        FROM sections s
        JOIN books b ON b.id = s.book_id
        WHERE (b.filename LIKE ? OR b.relative_path LIKE ?) AND s.title LIKE ?
        ORDER BY s.page_number ASC
        LIMIT 1
        """,
        (f"%{book_filter}%", f"%{book_filter}%", f"%{section_filter}%"),
    )
    sec = cur.fetchone()
    if not sec:
        return None

    book_id, edition, system, fn, b_title, s_title, start_page, level = sec

    # Calculate end page from next section at same or higher level, or next section
    cur.execute(
        "SELECT page_number FROM sections WHERE book_id = ? AND page_number > ? ORDER BY page_number ASC LIMIT 1",
        (book_id, start_page),
    )
    next_sec = cur.fetchone()
    end_page = (next_sec[0] - 1) if next_sec else start_page
    end_page = max(start_page, min(end_page, start_page + 20))  # Safety cap at 20 pages

    cur.execute(
        "SELECT page_number, content FROM pages WHERE book_id = ? AND page_number BETWEEN ? AND ? ORDER BY page_number ASC",
        (book_id, start_page, end_page),
    )
    pages = cur.fetchall()
    joined_content = "\n\n--- PAGE SPLIT ---\n\n".join(p[1] for p in pages)

    return {
        "edition": edition,
        "system": system,
        "book": fn,
        "title": b_title,
        "section": s_title,
        "start_page": start_page,
        "end_page": end_page,
        "citation": f"[{b_title}, '{s_title}', pp. {start_page}-{end_page}]",
        "content": joined_content,
    }


def get_page_content(
    db_path: Path, book_filter: str, page_number: int
) -> Optional[Dict[str, Any]]:
    """Retrieves full text of a single page."""
    conn = get_db(db_path)
    cur = conn.cursor()
    cur.execute(
        """
        SELECT b.edition, b.system, b.filename, b.relative_path, b.title, p.page_number, p.section_path, p.content
        FROM pages p
        JOIN books b ON b.id = p.book_id
        WHERE (b.filename LIKE ? OR b.relative_path LIKE ?) AND p.page_number = ?
        LIMIT 1
        """,
        (f"%{book_filter}%", f"%{book_filter}%", page_number),
    )
    row = cur.fetchone()
    if not row:
        return None
    return {
        "edition": row[0],
        "system": row[1],
        "book": row[2],
        "path": row[3],
        "title": row[4],
        "page": row[5],
        "section": row[6],
        "citation": f"[{row[4]}, p. {row[5]}]",
        "content": row[7],
    }


def get_toc(db_path: Path, book_filter: str) -> Optional[Dict[str, Any]]:
    """Returns complete table of contents outline for a book."""
    conn = get_db(db_path)
    cur = conn.cursor()
    cur.execute(
        "SELECT id, edition, system, filename, title FROM books WHERE filename LIKE ? OR relative_path LIKE ? LIMIT 1",
        (f"%{book_filter}%", f"%{book_filter}%"),
    )
    book = cur.fetchone()
    if not book:
        return None

    book_id, edition, system, fn, title = book
    cur.execute(
        "SELECT title, page_number, level FROM sections WHERE book_id = ? ORDER BY page_number, id ASC",
        (book_id,),
    )
    sections = cur.fetchall()
    return {
        "edition": edition,
        "system": system,
        "book": fn,
        "title": title,
        "sections": [{"title": s[0], "page": s[1], "level": s[2]} for s in sections],
    }


def get_map(
    db_path: Path, system_filter: Optional[str] = None, edition_filter: Optional[str] = None
) -> List[Dict[str, Any]]:
    """Returns top-level structural chapter map for books matching filters."""
    conn = get_db(db_path)
    cur = conn.cursor()

    where_clauses = ["1=1"]
    params: List[Any] = []
    if system_filter:
        where_clauses.append("system = ?")
        params.append(system_filter.lower())
    if edition_filter:
        where_clauses.append("edition = ?")
        params.append(edition_filter.lower())

    cur.execute(
        f"SELECT id, edition, system, filename, title, page_count FROM books WHERE {' AND '.join(where_clauses)} ORDER BY edition, system, filename ASC",
        params,
    )
    books = cur.fetchall()

    book_maps = []
    for b in books:
        b_id, ed, sys_id, fn, title, pcount = b
        cur.execute(
            "SELECT title, page_number FROM sections WHERE book_id = ? AND level <= 1 ORDER BY page_number ASC",
            (b_id,),
        )
        chaps = cur.fetchall()
        book_maps.append(
            {
                "edition": ed,
                "system": sys_id,
                "book": fn,
                "title": title,
                "pages": pcount,
                "chapters": [{"title": c[0], "page": c[1]} for c in chaps],
            }
        )
    return book_maps


def get_books_list(db_path: Path) -> List[Dict[str, Any]]:
    """Returns all indexed books and page counts."""
    conn = get_db(db_path)
    cur = conn.cursor()
    cur.execute(
        "SELECT id, edition, system, filename, page_count, relative_path FROM books ORDER BY edition, system, filename ASC"
    )
    return [
        {
            "id": r[0],
            "edition": r[1],
            "system": r[2],
            "book": r[3],
            "pages": r[4],
            "path": r[5],
        }
        for r in cur.fetchall()
    ]
