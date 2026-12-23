"""Stage-2 incremental indexer syncing cached JSON artifacts into per-edition SQLite DBs."""

from __future__ import annotations

import json
import logging
import struct
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Literal

from realm_oracle.core.chunker import (
    ExtractedBlock,
    ExtractedPage,
    chunk_page_blocks,
    format_contextual_embedding_text,
)
from realm_oracle.core.config import (
    EDITIONS,
    EXTRACTOR_VERSION,
    Edition,
    books_root,
    db_path_for_edition,
    detect_metadata,
    extracted_cache_path,
    oracle_cache_root,
    validate_edition_system,
)
from realm_oracle.core.errata import extract_errata_links
from realm_oracle.core.models import embed_texts
from realm_oracle.core.schema import init_schema, open_edition_db
from realm_oracle.ingest.extractor import (
    compute_sha256,
    extract_book_docling,
    extract_book_pymupdf,
)

logger = logging.getLogger(__name__)

ExtractorEngine = Literal["docling", "pymupdf"]


@dataclass(slots=True)
class IngestSummary:
    """Summary metrics emitted after an ingest or reindex run."""

    extracted: int = 0
    skipped_cached: int = 0
    skipped_sheets: int = 0
    indexed_books: int = 0
    pruned_books: int = 0
    embedded_chunks: int = 0
    errors: list[str] = field(default_factory=list)


def _pack_f32(vector: list[float]) -> bytes:
    """Pack a float vector into little-endian float32 bytes for sqlite-vec."""
    return struct.pack(f"{len(vector)}f", *vector)


def _resolve_active_section(
    pdf_page: int,
    sections: list[tuple[int, int, str]],
) -> tuple[int | None, str]:
    """Return ``(section_id, breadcrumb)`` active at ``pdf_page``."""
    active_id: int | None = None
    active_bc = ""
    for sec_id, start_page, bc in sections:
        if start_page <= pdf_page:
            active_id = sec_id
            active_bc = bc
        else:
            break
    return active_id, active_bc


def _write_cache_json(path: Path, payload: dict[str, Any]) -> None:
    """Atomically write canonical extracted book JSON to disk."""
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = path.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    tmp_path.replace(path)


def _cache_is_fresh(cache_path: Path, sha256: str, engine: ExtractorEngine) -> bool:
    """Return ``True`` if cached extraction matches the PDF hash and extractor version."""
    if not cache_path.exists():
        return False
    try:
        data = json.loads(cache_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return False
    return (
        data.get("sha256") == sha256
        and data.get("extractor_version") == EXTRACTOR_VERSION
        and (engine == "pymupdf" or data.get("extractor_engine") == "docling")
    )


def _upsert_book_into_db(
    conn: Any,
    payload: dict[str, Any],
    *,
    vec_enabled: bool,
    skip_embed: bool,
) -> int:
    """Replace a book's rows inside the edition DB and optionally embed its chunks."""
    rel_path = str(payload["relative_path"])
    system = str(payload["system"])
    now_iso = datetime.now(UTC).isoformat()

    existing = conn.execute("SELECT id FROM books WHERE relative_path = ?", (rel_path,)).fetchone()
    if existing is not None:
        old_book_id = int(existing["id"])
        if vec_enabled:
            conn.execute(
                "DELETE FROM chunks_vec WHERE chunk_id IN "
                "(SELECT id FROM chunks WHERE book_id = ?)",
                (old_book_id,),
            )
        conn.execute("DELETE FROM books WHERE id = ?", (old_book_id,))

    cur = conn.execute(
        """
        INSERT INTO books (
            relative_path, filename, sha256, edition, system, book_role, title,
            page_count, page_offset, extractor_engine, extractor_version,
            mtime, file_size, indexed_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            rel_path,
            payload["filename"],
            payload["sha256"],
            payload["edition"],
            system,
            payload["book_role"],
            payload["title"],
            int(payload["page_count"]),
            int(payload["page_offset"]),
            payload["extractor_engine"],
            payload["extractor_version"],
            float(payload["mtime"]),
            int(payload["file_size"]),
            now_iso,
        ),
    )
    book_id = int(cur.lastrowid)

    # Insert hierarchical sections preserving parent_id foreign keys.
    section_ids: list[int] = []
    sec_lookup: list[tuple[int, int, str]] = []
    for sec in payload.get("sections", []):
        parent_idx = sec.get("parent_idx")
        parent_id = (
            section_ids[parent_idx]
            if isinstance(parent_idx, int) and 0 <= parent_idx < len(section_ids)
            else None
        )
        scur = conn.execute(
            """
            INSERT INTO sections (
                book_id, system, parent_id, title, breadcrumb, level,
                pdf_start_page, pdf_end_page, printed_start_page, printed_end_page, source
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                book_id,
                system,
                parent_id,
                sec["title"],
                sec["breadcrumb"],
                int(sec["level"]),
                int(sec["pdf_start_page"]),
                int(sec["pdf_end_page"]),
                sec.get("printed_start_page"),
                sec.get("printed_end_page"),
                sec["source"],
            ),
        )
        sid = int(scur.lastrowid)
        section_ids.append(sid)
        sec_lookup.append((sid, int(sec["pdf_start_page"]), str(sec["breadcrumb"])))
    sec_lookup.sort(key=lambda item: item[1])

    errata_pages_input: list[tuple[int, int | None, str, str]] = []
    chunks_to_embed: list[tuple[int, str]] = []

    for raw_page in payload.get("pages", []):
        pdf_page = int(raw_page["pdf_page"])
        printed_page = raw_page.get("printed_page")
        printed_label = str(raw_page.get("printed_label") or "")
        sec_id, sec_bc = _resolve_active_section(pdf_page, sec_lookup)

        blocks = [
            ExtractedBlock(
                kind=blk["kind"],
                text=str(blk["text"]),
                level=int(blk.get("level", 2)),
                caption=str(blk.get("caption", "")),
                headers=str(blk.get("headers", "")),
            )
            for blk in raw_page.get("blocks", [])
        ]
        page_obj = ExtractedPage(
            pdf_page=pdf_page,
            printed_page=printed_page,
            printed_label=printed_label,
            blocks=blocks,
            ocr_used=bool(raw_page.get("ocr_used", False)),
        )
        page_md, chunks, tables = chunk_page_blocks(page_obj, sec_bc)
        if not page_md:
            continue

        conn.execute(
            """
            INSERT INTO pages (
                book_id, system, pdf_page, printed_page, printed_label,
                section_id, section_breadcrumb, content_md
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (book_id, system, pdf_page, printed_page, printed_label, sec_id, sec_bc, page_md),
        )
        errata_pages_input.append((pdf_page, printed_page, sec_bc, page_md))

        for tbl in tables:
            conn.execute(
                """
                INSERT INTO tables (
                    book_id, system, section_id, pdf_page, printed_page,
                    section_breadcrumb, caption, headers, markdown
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    book_id,
                    system,
                    sec_id,
                    tbl.pdf_page,
                    tbl.printed_page,
                    tbl.section_breadcrumb,
                    tbl.caption,
                    tbl.headers,
                    tbl.markdown,
                ),
            )

        for chk in chunks:
            ccur = conn.execute(
                """
                INSERT INTO chunks (
                    book_id, system, section_id, pdf_page, printed_page,
                    section_breadcrumb, chunk_index, content, has_table
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    book_id,
                    system,
                    sec_id,
                    chk.pdf_page,
                    chk.printed_page,
                    chk.section_breadcrumb,
                    chk.chunk_index,
                    chk.content,
                    1 if chk.has_table else 0,
                ),
            )
            cid = int(ccur.lastrowid)
            if vec_enabled and not skip_embed:
                ctx_text = format_contextual_embedding_text(
                    str(payload["edition"]),
                    system,
                    str(payload["title"]),
                    chk.section_breadcrumb,
                    chk.printed_page,
                    chk.content,
                )
                chunks_to_embed.append((cid, ctx_text))

    # Populate system-scoped errata links for errata books and rules-update chapters.
    links = extract_errata_links(system, str(payload["book_role"]), errata_pages_input)
    for link in links:
        conn.execute(
            """
            INSERT INTO errata_links (
                system, errata_book_id, errata_pdf_page, errata_printed_page,
                target_book_role, target_printed_page, target_topic, excerpt
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                link.system,
                book_id,
                link.errata_pdf_page,
                link.errata_printed_page,
                link.target_book_role,
                link.target_printed_page,
                link.target_topic,
                link.excerpt,
            ),
        )

    embedded = 0
    if vec_enabled and chunks_to_embed:
        texts = [txt for _, txt in chunks_to_embed]
        vectors = embed_texts(texts, batch_size=32)
        conn.executemany(
            "INSERT INTO chunks_vec(chunk_id, system, embedding) VALUES (?, ?, ?)",
            [
                (cid, system, _pack_f32(vec))
                for (cid, _), vec in zip(chunks_to_embed, vectors, strict=True)
            ],
        )
        embedded = len(vectors)

    return embedded


def _prune_deleted_books(
    conn: Any,
    valid_rel_paths: set[str],
    *,
    vec_enabled: bool,
) -> int:
    """Delete DB rows for PDFs no longer present on disk."""
    rows = conn.execute("SELECT id, relative_path FROM books").fetchall()
    pruned = 0
    for row in rows:
        if str(row["relative_path"]) not in valid_rel_paths:
            bid = int(row["id"])
            if vec_enabled:
                conn.execute(
                    "DELETE FROM chunks_vec WHERE chunk_id IN "
                    "(SELECT id FROM chunks WHERE book_id = ?)",
                    (bid,),
                )
            conn.execute("DELETE FROM books WHERE id = ?", (bid,))
            pruned += 1
    return pruned


def ingest_books(
    *,
    edition: Edition | None = None,
    system: str | None = None,
    book_filter: str | None = None,
    engine: ExtractorEngine = "docling",
    force: bool = False,
    include_sheets: bool = False,
    skip_embed: bool = False,
    workspace_root: Path | None = None,
) -> IngestSummary:
    """Run Stage-1 extraction (only for new/changed PDFs) and Stage-2 edition DB sync.

    Args:
        edition: Optional edition filter (``5th``, ``20th``, or ``cod``).
        system: Optional game line filter (requires ``edition`` or infers it).
        book_filter: Optional filename/path substring filter.
        engine: Extraction backend (``"docling"`` GPU default or ``"pymupdf"`` fallback).
        force: Re-extract PDFs even if a fresh SHA-256 JSON cache exists.
        include_sheets: Include blank fillable character sheets when ``True``.
        skip_embed: Skip generating dense embeddings (FTS5-only quick pass).
        workspace_root: Optional workspace root override for tests.

    Returns:
        ``IngestSummary`` with counts and any non-fatal extraction errors.
    """
    if edition and system:
        validate_edition_system(edition, system)

    root = books_root(workspace_root)
    cache_root = oracle_cache_root(workspace_root)
    ckpt_dir = cache_root / "checkpoints"
    summary = IngestSummary()

    discovered_by_edition: dict[Edition, list[tuple[Path, str, Any]]] = {}
    all_rel_paths_by_edition: dict[Edition, set[str]] = {}

    for pdf_path in sorted(root.rglob("*.pdf")):
        rel_obj = pdf_path.relative_to(root)
        rel_str = str(rel_obj).replace("\\", "/")
        try:
            meta = detect_metadata(rel_obj)
        except ValueError as exc:
            logger.warning("Skipping unrecognized PDF %s: %s", rel_str, exc)
            continue

        if edition and meta.edition != edition:
            continue
        if system and meta.system != system.lower():
            continue
        if meta.book_role == "sheet" and not include_sheets:
            summary.skipped_sheets += 1
            continue

        all_rel_paths_by_edition.setdefault(meta.edition, set()).add(rel_str)
        if book_filter and book_filter.lower() not in rel_str.lower():
            continue
        discovered_by_edition.setdefault(meta.edition, []).append((pdf_path, rel_str, meta))

    for ed, items in discovered_by_edition.items():
        db_path = db_path_for_edition(ed, workspace_root)
        conn, vec_loaded = open_edition_db(db_path, load_vec=not skip_embed, read_only=False)
        vec_enabled = init_schema(conn, enable_vec=vec_loaded and not skip_embed)
        try:
            # Prune deleted books only when running a full edition sweep.
            if not system and not book_filter:
                summary.pruned_books += _prune_deleted_books(
                    conn,
                    all_rel_paths_by_edition.get(ed, set()),
                    vec_enabled=vec_enabled,
                )
                conn.commit()

            for pdf_path, rel_str, meta in items:
                cache_path = extracted_cache_path(
                    meta.edition, meta.system, meta.slug, workspace_root
                )
                sha256 = compute_sha256(pdf_path)

                if not force and _cache_is_fresh(cache_path, sha256, engine):
                    summary.skipped_cached += 1
                    payload = json.loads(cache_path.read_text(encoding="utf-8"))
                else:
                    logger.info("Extracting [%s/%s] %s (%s)", ed, meta.system, rel_str, engine)
                    try:
                        if engine == "docling":
                            payload = extract_book_docling(
                                pdf_path, rel_str, meta, checkpoint_dir=ckpt_dir
                            )
                        else:
                            payload = extract_book_pymupdf(pdf_path, rel_str, meta)
                    except Exception as exc:
                        msg = f"{rel_str}: {exc}"
                        logger.exception("Extraction failed for %s", msg)
                        summary.errors.append(msg)
                        continue
                    _write_cache_json(cache_path, payload)
                    summary.extracted += 1

                # Skip DB upsert if the exact same SHA-256 & extractor version is already indexed.
                db_row = conn.execute(
                    "SELECT sha256, extractor_version FROM books WHERE relative_path = ?",
                    (rel_str,),
                ).fetchone()
                if (
                    not force
                    and db_row is not None
                    and db_row["sha256"] == payload["sha256"]
                    and db_row["extractor_version"] == payload["extractor_version"]
                ):
                    continue

                embedded = _upsert_book_into_db(
                    conn, payload, vec_enabled=vec_enabled, skip_embed=skip_embed
                )
                conn.commit()
                summary.indexed_books += 1
                summary.embedded_chunks += embedded
        finally:
            conn.close()

    return summary


def reindex_from_cache(
    *,
    edition: Edition | None = None,
    system: str | None = None,
    skip_embed: bool = False,
    workspace_root: Path | None = None,
) -> IngestSummary:
    """Rebuild per-edition SQLite databases directly from cached Stage-1 JSON artifacts.

    Never imports Docling or PyTorch — ideal for fast chunking/schema/embedding upgrades.

    Args:
        edition: Optional edition filter (``5th``, ``20th``, or ``cod``).
        system: Optional game line filter.
        skip_embed: Skip generating dense embeddings.
        workspace_root: Optional workspace root override for tests.

    Returns:
        ``IngestSummary`` with indexed, pruned, and embedded counts.
    """
    summary = IngestSummary()
    extracted_root = oracle_cache_root(workspace_root) / "extracted"
    targets: tuple[Edition, ...] = (edition,) if edition else EDITIONS

    for ed in targets:
        ed_dir = extracted_root / ed
        if not ed_dir.exists():
            continue
        db_path = db_path_for_edition(ed, workspace_root)
        conn, vec_loaded = open_edition_db(db_path, load_vec=not skip_embed, read_only=False)
        vec_enabled = init_schema(conn, enable_vec=vec_loaded and not skip_embed)
        valid_paths: set[str] = set()
        try:
            for json_file in sorted(ed_dir.rglob("*.json")):
                payload = json.loads(json_file.read_text(encoding="utf-8"))
                if system and str(payload.get("system")) != system.lower():
                    continue
                valid_paths.add(str(payload["relative_path"]))
                embedded = _upsert_book_into_db(
                    conn, payload, vec_enabled=vec_enabled, skip_embed=skip_embed
                )
                summary.indexed_books += 1
                summary.embedded_chunks += embedded
            if not system:
                summary.pruned_books += _prune_deleted_books(
                    conn, valid_paths, vec_enabled=vec_enabled
                )
            conn.commit()
        finally:
            conn.close()

    return summary
