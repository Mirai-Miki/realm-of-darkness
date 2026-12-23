"""SQLite schema initialization, WAL configuration, and sqlite-vec loading."""

from __future__ import annotations

import logging
import sqlite3
from pathlib import Path

from realm_oracle.core.config import EMBEDDING_DIM

logger = logging.getLogger(__name__)

SCHEMA_VERSION = 2

_BASE_DDL = """
CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    relative_path TEXT UNIQUE NOT NULL,
    filename TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    edition TEXT NOT NULL,
    system TEXT NOT NULL,
    book_role TEXT NOT NULL,
    title TEXT NOT NULL,
    page_count INTEGER NOT NULL,
    page_offset INTEGER NOT NULL DEFAULT 0,
    extractor_engine TEXT NOT NULL,
    extractor_version TEXT NOT NULL,
    mtime REAL NOT NULL,
    file_size INTEGER NOT NULL,
    indexed_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_books_system ON books(system);
CREATE INDEX IF NOT EXISTS idx_books_role ON books(book_role);

CREATE TABLE IF NOT EXISTS sections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL,
    system TEXT NOT NULL,
    parent_id INTEGER,
    title TEXT NOT NULL,
    breadcrumb TEXT NOT NULL,
    level INTEGER NOT NULL,
    pdf_start_page INTEGER NOT NULL,
    pdf_end_page INTEGER NOT NULL,
    printed_start_page INTEGER,
    printed_end_page INTEGER,
    source TEXT NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES sections(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_sections_book_page ON sections(book_id, pdf_start_page);
CREATE INDEX IF NOT EXISTS idx_sections_system ON sections(system);

CREATE TABLE IF NOT EXISTS pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL,
    system TEXT NOT NULL,
    pdf_page INTEGER NOT NULL,
    printed_page INTEGER,
    printed_label TEXT NOT NULL DEFAULT '',
    section_id INTEGER,
    section_breadcrumb TEXT NOT NULL DEFAULT '',
    content_md TEXT NOT NULL,
    UNIQUE(book_id, pdf_page),
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_pages_book_printed ON pages(book_id, printed_page);
CREATE INDEX IF NOT EXISTS idx_pages_system ON pages(system);

CREATE TABLE IF NOT EXISTS chunks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL,
    system TEXT NOT NULL,
    section_id INTEGER,
    pdf_page INTEGER NOT NULL,
    printed_page INTEGER,
    section_breadcrumb TEXT NOT NULL DEFAULT '',
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    has_table INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_chunks_book ON chunks(book_id);
CREATE INDEX IF NOT EXISTS idx_chunks_system ON chunks(system);

CREATE TABLE IF NOT EXISTS tables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL,
    system TEXT NOT NULL,
    section_id INTEGER,
    pdf_page INTEGER NOT NULL,
    printed_page INTEGER,
    section_breadcrumb TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL DEFAULT '',
    headers TEXT NOT NULL DEFAULT '',
    markdown TEXT NOT NULL,
    FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
    FOREIGN KEY (section_id) REFERENCES sections(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_tables_book ON tables(book_id);
CREATE INDEX IF NOT EXISTS idx_tables_system ON tables(system);

CREATE TABLE IF NOT EXISTS errata_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    system TEXT NOT NULL,
    errata_book_id INTEGER NOT NULL,
    errata_pdf_page INTEGER NOT NULL,
    errata_printed_page INTEGER,
    target_book_role TEXT NOT NULL,
    target_printed_page INTEGER,
    target_topic TEXT NOT NULL,
    excerpt TEXT NOT NULL,
    FOREIGN KEY (errata_book_id) REFERENCES books(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_errata_system_page ON errata_links(system, target_printed_page);
CREATE INDEX IF NOT EXISTS idx_errata_system_topic ON errata_links(system, target_topic);
"""

# External-content FTS5 eliminates 2x text storage duplication while Porter stemming
# keeps morphological variants ("frenzies" / "frenzy") aligned.
_FTS_DDL = """
CREATE VIRTUAL TABLE IF NOT EXISTS chunks_fts USING fts5(
    section_breadcrumb,
    content,
    content='chunks',
    content_rowid='id',
    tokenize='porter unicode61 remove_diacritics 1'
);

CREATE TRIGGER IF NOT EXISTS chunks_ai AFTER INSERT ON chunks BEGIN
    INSERT INTO chunks_fts(rowid, section_breadcrumb, content)
    VALUES (new.id, new.section_breadcrumb, new.content);
END;
CREATE TRIGGER IF NOT EXISTS chunks_ad AFTER DELETE ON chunks BEGIN
    INSERT INTO chunks_fts(chunks_fts, rowid, section_breadcrumb, content)
    VALUES ('delete', old.id, old.section_breadcrumb, old.content);
END;
CREATE TRIGGER IF NOT EXISTS chunks_au AFTER UPDATE ON chunks BEGIN
    INSERT INTO chunks_fts(chunks_fts, rowid, section_breadcrumb, content)
    VALUES ('delete', old.id, old.section_breadcrumb, old.content);
    INSERT INTO chunks_fts(rowid, section_breadcrumb, content)
    VALUES (new.id, new.section_breadcrumb, new.content);
END;

CREATE VIRTUAL TABLE IF NOT EXISTS sections_fts USING fts5(
    title,
    breadcrumb,
    content='sections',
    content_rowid='id',
    tokenize='porter unicode61 remove_diacritics 1'
);

CREATE TRIGGER IF NOT EXISTS sections_ai AFTER INSERT ON sections BEGIN
    INSERT INTO sections_fts(rowid, title, breadcrumb)
    VALUES (new.id, new.title, new.breadcrumb);
END;
CREATE TRIGGER IF NOT EXISTS sections_ad AFTER DELETE ON sections BEGIN
    INSERT INTO sections_fts(sections_fts, rowid, title, breadcrumb)
    VALUES ('delete', old.id, old.title, old.breadcrumb);
END;
CREATE TRIGGER IF NOT EXISTS sections_au AFTER UPDATE ON sections BEGIN
    INSERT INTO sections_fts(sections_fts, rowid, title, breadcrumb)
    VALUES ('delete', old.id, old.title, old.breadcrumb);
    INSERT INTO sections_fts(rowid, title, breadcrumb)
    VALUES (new.id, new.title, new.breadcrumb);
END;

CREATE VIRTUAL TABLE IF NOT EXISTS tables_fts USING fts5(
    caption,
    headers,
    markdown,
    content='tables',
    content_rowid='id',
    tokenize='porter unicode61 remove_diacritics 1'
);

CREATE TRIGGER IF NOT EXISTS tables_ai AFTER INSERT ON tables BEGIN
    INSERT INTO tables_fts(rowid, caption, headers, markdown)
    VALUES (new.id, new.caption, new.headers, new.markdown);
END;
CREATE TRIGGER IF NOT EXISTS tables_ad AFTER DELETE ON tables BEGIN
    INSERT INTO tables_fts(tables_fts, rowid, caption, headers, markdown)
    VALUES ('delete', old.id, old.caption, old.headers, old.markdown);
END;
CREATE TRIGGER IF NOT EXISTS tables_au AFTER UPDATE ON tables BEGIN
    INSERT INTO tables_fts(tables_fts, rowid, caption, headers, markdown)
    VALUES ('delete', old.id, old.caption, old.headers, old.markdown);
    INSERT INTO tables_fts(rowid, caption, headers, markdown)
    VALUES (new.id, new.caption, new.headers, new.markdown);
END;
"""


def try_load_sqlite_vec(conn: sqlite3.Connection) -> bool:
    """Attempt to load the ``sqlite-vec`` extension on an existing connection.

    Args:
        conn: Open SQLite connection.

    Returns:
        ``True`` if ``sqlite-vec`` loaded successfully, ``False`` otherwise.
    """
    try:
        import sqlite_vec

        conn.enable_load_extension(True)
        try:
            sqlite_vec.load(conn)
        finally:
            conn.enable_load_extension(False)
        return True
    except Exception as exc:
        logger.warning("sqlite-vec unavailable; falling back to FTS5 only: %s", exc)
        return False


def open_edition_db(
    db_path: Path,
    *,
    load_vec: bool = True,
    read_only: bool = False,
) -> tuple[sqlite3.Connection, bool]:
    """Open an edition-isolated SQLite database connection.

    Args:
        db_path: Path to the edition's ``.db`` file.
        load_vec: Whether to load the ``sqlite-vec`` extension.
        read_only: Open in SQLite read-only URI mode when querying existing DBs.

    Returns:
        Tuple of ``(connection, vec_loaded)``.
    """
    if read_only:
        uri = f"file:{db_path.as_posix()}?mode=ro"
        conn = sqlite3.connect(uri, uri=True)
    else:
        db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(str(db_path))
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA synchronous=NORMAL;")

    conn.execute("PRAGMA foreign_keys=ON;")
    conn.row_factory = sqlite3.Row
    vec_loaded = try_load_sqlite_vec(conn) if load_vec else False
    return conn, vec_loaded


def init_schema(conn: sqlite3.Connection, *, enable_vec: bool = True) -> bool:
    """Create or migrate the v2 Oracle schema on an edition database.

    Args:
        conn: Open writable SQLite connection.
        enable_vec: Create the ``chunks_vec`` virtual table if ``sqlite-vec`` is loaded.

    Returns:
        ``True`` if ``chunks_vec`` exists/was initialized, ``False`` otherwise.
    """
    conn.executescript(_BASE_DDL)
    conn.executescript(_FTS_DDL)
    conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION};")

    if not enable_vec:
        return False

    try:
        conn.execute(
            f"""
            CREATE VIRTUAL TABLE IF NOT EXISTS chunks_vec USING vec0(
                chunk_id INTEGER PRIMARY KEY,
                system TEXT partition key,
                embedding float[{EMBEDDING_DIM}] distance_metric=cosine
            );
            """
        )
        return True
    except sqlite3.OperationalError as exc:
        logger.warning("Could not initialize chunks_vec virtual table: %s", exc)
        return False


def has_vec_table(conn: sqlite3.Connection) -> bool:
    """Check whether the ``chunks_vec`` virtual table exists in the database.

    Args:
        conn: Open SQLite connection.

    Returns:
        ``True`` if ``chunks_vec`` is present.
    """
    row = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='chunks_vec'"
    ).fetchone()
    return row is not None
