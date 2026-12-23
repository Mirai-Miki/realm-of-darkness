"""SQLite writer helpers for Stage-2 edition DB upsert, pruning, and GPU embedding."""

from __future__ import annotations

import logging
import struct
import time
from datetime import UTC, datetime
from typing import Any

from realm_oracle.core.chunker import (
    ExtractedBlock,
    ExtractedPage,
    chunk_page_blocks,
    format_contextual_embedding_text,
)
from realm_oracle.core.errata import extract_errata_links
from realm_oracle.core.models import embed_texts

logger = logging.getLogger(__name__)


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


def upsert_book_into_db(
    conn: Any,
    payload: dict[str, Any],
    *,
    vec_enabled: bool,
    skip_embed: bool,
    embed_batch_size: int = 128,
) -> int:
    """Replace a book's rows inside the edition DB and optionally embed its chunks.

    Args:
        conn: Open writable SQLite connection for the target edition DB.
        payload: Canonical Stage-1 extraction dict for one sourcebook.
        vec_enabled: ``True`` when ``chunks_vec`` is available on ``conn``.
        skip_embed: Skip generating dense embeddings when ``True``.
        embed_batch_size: Batch size passed to GPU/ONNX chunk embedding.

    Returns:
        Count of chunks embedded into ``chunks_vec``.
    """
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
        t_emb = time.perf_counter()
        texts = [txt for _, txt in chunks_to_embed]
        vectors = embed_texts(texts, batch_size=embed_batch_size, prefer_gpu=True)
        conn.executemany(
            "INSERT INTO chunks_vec(chunk_id, system, embedding) VALUES (?, ?, ?)",
            [
                (cid, system, _pack_f32(vec))
                for (cid, _), vec in zip(chunks_to_embed, vectors, strict=True)
            ],
        )
        embedded = len(vectors)
        emb_sec = max(0.001, time.perf_counter() - t_emb)
        logger.info(
            "Embedded %d chunks for %s in %.2fs (%.1f chunks/s)",
            embedded,
            rel_path,
            emb_sec,
            embedded / emb_sec,
        )

    return embedded


def prune_deleted_books(
    conn: Any,
    valid_rel_paths: set[str],
    *,
    vec_enabled: bool,
) -> int:
    """Delete DB rows for PDFs no longer present on disk.

    Args:
        conn: Open writable SQLite connection.
        valid_rel_paths: Set of relative paths still present on disk.
        vec_enabled: ``True`` when ``chunks_vec`` is available on ``conn``.

    Returns:
        Count of pruned sourcebooks.
    """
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
