"""Stage-2 incremental indexer syncing cached JSON artifacts into per-edition SQLite DBs."""

from __future__ import annotations

import json
import logging
import shutil
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Literal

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
from realm_oracle.core.models import release_gpu_models
from realm_oracle.core.schema import init_schema, open_edition_db
from realm_oracle.ingest.db_writer import prune_deleted_books, upsert_book_into_db
from realm_oracle.ingest.extractor import (
    compute_sha256,
    extract_book_docling,
    extract_book_pymupdf,
    release_docling_converters,
)
from realm_oracle.ingest.pdf_meta import (
    GpuProfile,
    OcrMode,
    apply_vram_limit,
    build_hierarchical_sections,
    detect_gpu_profile,
    detect_printed_page_offset,
    flush_cuda_cache,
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


def ingest_books(
    *,
    edition: Edition | None = None,
    system: str | None = None,
    book_filter: str | None = None,
    engine: ExtractorEngine = "docling",
    ocr_mode: OcrMode = "auto",
    batch_pages: int | None = None,
    vram_fraction: float = 0.85,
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
        ocr_mode: Selective OCR policy (``"auto"``, ``"always"``, or ``"never"``).
        batch_pages: Optional override for Docling pages per checkpointed slice.
        vram_fraction: Max fraction of GPU VRAM allowed (``0.25..0.95``, default ``0.85``).
        force: Re-extract PDFs even if a fresh SHA-256 JSON cache exists.
        include_sheets: Include blank fillable character sheets when ``True``.
        skip_embed: Skip generating dense embeddings (FTS5-only quick pass).
        workspace_root: Optional workspace root override for tests.

    Returns:
        ``IngestSummary`` with counts and any non-fatal extraction errors.
    """
    if edition and system:
        validate_edition_system(edition, system)

    gpu_profile: GpuProfile = detect_gpu_profile(vram_fraction=vram_fraction)
    if gpu_profile.cuda_available:
        apply_vram_limit(gpu_profile.vram_fraction)
    logger.info(
        "Hardware profile: %s (%.1f GB VRAM, cap=%d%%) | layout=%d table=%d slice=%d embed=%d",
        gpu_profile.device_name,
        gpu_profile.vram_gb,
        round(gpu_profile.vram_fraction * 100),
        gpu_profile.layout_batch_size,
        gpu_profile.table_batch_size,
        batch_pages or gpu_profile.page_slice,
        gpu_profile.embed_batch_size,
    )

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

    try:
        for ed, items in discovered_by_edition.items():
            db_path = db_path_for_edition(ed, workspace_root)
            conn, vec_loaded = open_edition_db(db_path, load_vec=not skip_embed, read_only=False)
            vec_enabled = init_schema(conn, enable_vec=vec_loaded and not skip_embed)
            try:
                if not system and not book_filter:
                    summary.pruned_books += prune_deleted_books(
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

                    book_ckpt_dir = ckpt_dir / sha256[:16]
                    if not force and _cache_is_fresh(cache_path, sha256, engine):
                        summary.skipped_cached += 1
                        payload = json.loads(cache_path.read_text(encoding="utf-8"))
                    else:
                        if force and book_ckpt_dir.exists():
                            shutil.rmtree(book_ckpt_dir, ignore_errors=True)
                        t_ext = time.perf_counter()
                        logger.info("Extracting [%s/%s] %s (%s)", ed, meta.system, rel_str, engine)
                        try:
                            if engine == "docling":
                                payload = extract_book_docling(
                                    pdf_path,
                                    rel_str,
                                    meta,
                                    batch_size=batch_pages,
                                    ocr_mode=ocr_mode,
                                    checkpoint_dir=ckpt_dir,
                                    profile=gpu_profile,
                                )
                            else:
                                payload = extract_book_pymupdf(pdf_path, rel_str, meta)
                        except Exception as exc:
                            msg = f"{rel_str}: {exc}"
                            logger.exception("Extraction failed for %s", msg)
                            summary.errors.append(msg)
                            continue
                        ext_sec = max(0.001, time.perf_counter() - t_ext)
                        pcount = int(payload.get("page_count", 0))
                        logger.info(
                            "Extracted %d pages of %s in %.2fs (%.2f pages/s)",
                            pcount,
                            rel_str,
                            ext_sec,
                            pcount / ext_sec,
                        )
                        _write_cache_json(cache_path, payload)
                        if book_ckpt_dir.exists():
                            shutil.rmtree(book_ckpt_dir, ignore_errors=True)
                        summary.extracted += 1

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

                    embedded = upsert_book_into_db(
                        conn,
                        payload,
                        vec_enabled=vec_enabled,
                        skip_embed=skip_embed,
                        embed_batch_size=gpu_profile.embed_batch_size,
                    )
                    conn.commit()
                    flush_cuda_cache()
                    summary.indexed_books += 1
                    summary.embedded_chunks += embedded
            finally:
                conn.close()
    finally:
        release_docling_converters()
        release_gpu_models()

    return summary


def _refresh_payload_offsets(payload: dict[str, Any], root: Path) -> bool:
    """Recompute printed-page offset and section printed spans from the source PDF.

    Returns:
        ``True`` if any offset, page label, or section span changed in ``payload``.
    """
    from typing import cast

    import pymupdf as fitz

    rel_path = str(payload.get("relative_path", ""))
    pdf_path = root / rel_path
    if not rel_path or not pdf_path.exists():
        return False

    pdf_mod: Any = cast(Any, fitz)
    doc: Any = pdf_mod.open(str(pdf_path))
    try:
        new_offset, page_labels = detect_printed_page_offset(doc)
    finally:
        doc.close()

    changed = payload.get("page_offset") != new_offset
    if changed:
        payload["page_offset"] = new_offset

    for raw_page in payload.get("pages", []):
        pdf_page = int(raw_page["pdf_page"])
        if 1 <= pdf_page <= len(page_labels):
            printed_page, printed_label = page_labels[pdf_page - 1]
            if (
                raw_page.get("printed_page") != printed_page
                or raw_page.get("printed_label") != printed_label
            ):
                raw_page["printed_page"] = printed_page
                raw_page["printed_label"] = printed_label
                changed = True

    for sec in payload.get("sections", []):
        pdf_start = int(sec["pdf_start_page"])
        pdf_end = int(sec["pdf_end_page"])
        p_start = (pdf_start - new_offset) if (pdf_start - new_offset) >= 1 else None
        p_end_raw = (pdf_end - new_offset) if (pdf_end - new_offset) >= 1 else None
        p_end = (
            max(p_start, p_end_raw)
            if (p_start is not None and p_end_raw is not None)
            else p_end_raw
        )
        if sec.get("printed_start_page") != p_start or sec.get("printed_end_page") != p_end:
            sec["printed_start_page"] = p_start
            sec["printed_end_page"] = p_end
            changed = True

    return changed


def _sanitize_payload_sections(payload: dict[str, Any]) -> bool:
    """Clean junk bookmarks (``.pdf``, ``.indd``, ``_GoBack``) and ``U+FFFC`` in cached sections.

    Returns:
        ``True`` if ``payload["sections"]`` was rebuilt.
    """
    sections = payload.get("sections", [])
    if not sections:
        return False
    needs_clean = any(
        any(
            tok in str(sec.get(field, "")).lower() for tok in (".pdf", ".indd", "_goback", "\ufffc")
        )
        for sec in sections
        for field in ("title", "breadcrumb")
    )
    if not needs_clean:
        return False
    raw_items = [
        (str(sec["title"]), int(sec["pdf_start_page"]), int(sec["level"])) for sec in sections
    ]
    source = str(sections[0].get("source", "outline"))
    payload["sections"] = build_hierarchical_sections(
        raw_items,
        int(payload.get("page_count", 1)),
        int(payload.get("page_offset", 0)),
        source,
    )
    return True


def _cleanup_sqlite_sidecars(db_path: Path) -> None:
    """Remove leftover SQLite WAL/SHM sidecar files for a given DB path."""
    for suffix in (f"{db_path.name}-wal", f"{db_path.name}-shm"):
        sidecar = db_path.with_name(suffix)
        if sidecar.exists():
            sidecar.unlink(missing_ok=True)


def reindex_from_cache(
    *,
    edition: Edition | None = None,
    system: str | None = None,
    skip_embed: bool = False,
    refresh_offsets: bool = True,
    workspace_root: Path | None = None,
) -> IngestSummary:
    """Rebuild per-edition SQLite databases directly from cached Stage-1 JSON artifacts.

    Never imports Docling or PyTorch — ideal for fast chunking/schema/embedding upgrades.
    Full-edition rebuilds (``system is None``) write into a temp SQLite file and atomically
    swap it into place so DBs stay compact and live reads remain unblocked.

    Args:
        edition: Optional edition filter (``5th``, ``20th``, or ``cod``).
        system: Optional game line filter.
        skip_embed: Skip generating dense embeddings.
        refresh_offsets: Recompute printed-page offsets from source PDFs when present.
        workspace_root: Optional workspace root override for tests.

    Returns:
        ``IngestSummary`` with indexed, pruned, and embedded counts.
    """
    summary = IngestSummary()
    gpu_profile = detect_gpu_profile()
    root = books_root(workspace_root)
    extracted_root = oracle_cache_root(workspace_root) / "extracted"
    targets: tuple[Edition, ...] = (edition,) if edition else EDITIONS
    atomic_swap = system is None

    try:
        for ed in targets:
            ed_dir = extracted_root / ed
            if not ed_dir.exists():
                continue
            db_path = db_path_for_edition(ed, workspace_root)
            target_db = db_path.with_suffix(".db.tmp") if atomic_swap else db_path
            if atomic_swap:
                _cleanup_sqlite_sidecars(target_db)
                target_db.unlink(missing_ok=True)

            conn, vec_loaded = open_edition_db(target_db, load_vec=not skip_embed, read_only=False)
            vec_enabled = init_schema(conn, enable_vec=vec_loaded and not skip_embed)
            valid_paths: set[str] = set()
            swapped = False
            try:
                for json_file in sorted(ed_dir.rglob("*.json")):
                    payload = json.loads(json_file.read_text(encoding="utf-8"))
                    if system and str(payload.get("system")) != system.lower():
                        continue

                    dirty = False
                    rel_path = str(payload.get("relative_path", ""))
                    if rel_path:
                        try:
                            meta = detect_metadata(Path(rel_path))
                        except ValueError:
                            meta = None
                        if meta is not None:
                            if meta.book_role == "sheet":
                                logger.info("Pruning newly-classified sheet: %s", rel_path)
                                summary.pruned_books += 1
                                continue
                            if payload.get("book_role") != meta.book_role:
                                logger.info(
                                    "Updated book_role for %s: %s -> %s",
                                    rel_path,
                                    payload.get("book_role"),
                                    meta.book_role,
                                )
                                payload["book_role"] = meta.book_role
                                dirty = True

                    if _sanitize_payload_sections(payload):
                        logger.info(
                            "Sanitized junk bookmarks/chars for %s",
                            payload.get("relative_path"),
                        )
                        dirty = True

                    if refresh_offsets and _refresh_payload_offsets(payload, root):
                        logger.info(
                            "Updated printed-page offset for %s -> %s",
                            payload.get("relative_path"),
                            payload.get("page_offset"),
                        )
                        dirty = True

                    if dirty:
                        _write_cache_json(json_file, payload)

                    valid_paths.add(rel_path)
                    embedded = upsert_book_into_db(
                        conn,
                        payload,
                        vec_enabled=vec_enabled,
                        skip_embed=skip_embed,
                        embed_batch_size=gpu_profile.embed_batch_size,
                    )
                    summary.indexed_books += 1
                    summary.embedded_chunks += embedded

                if not atomic_swap and not system:
                    summary.pruned_books += prune_deleted_books(
                        conn, valid_paths, vec_enabled=vec_enabled
                    )
                conn.commit()
                if atomic_swap:
                    # Flush WAL pages into the single temp DB file before atomic swap.
                    conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
                    conn.execute("PRAGMA journal_mode=DELETE;")
                    swapped = True
            finally:
                conn.close()

            if atomic_swap and swapped:
                _cleanup_sqlite_sidecars(target_db)
                _cleanup_sqlite_sidecars(db_path)
                target_db.replace(db_path)
    finally:
        release_gpu_models()

    return summary
