"""Stage-1 GPU-accelerated Docling extraction with singleton threaded pipeline."""

from __future__ import annotations

import json
import logging
import os
from collections import Counter
from pathlib import Path
from typing import Any, cast

# Avoid noisy Windows symlink fallback warnings from huggingface_hub.
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

from realm_oracle.core.config import EXTRACTOR_VERSION, BookMetadata
from realm_oracle.core.text_clean import clean_heading, clean_page_text
from realm_oracle.ingest.pdf_meta import (
    GpuProfile,
    OcrMode,
    build_hierarchical_sections,
    compute_sha256,
    detect_gpu_profile,
    detect_printed_page_offset,
    extract_fitz_toc,
    should_run_ocr,
)

logger = logging.getLogger(__name__)

_MIN_NATIVE_CHARS_FOR_TEXT_PAGE = 40

# Module-level singletons prevent reloading 770 model weights on every PDF (~20s saved/book).
_CONVERTER_NO_OCR: Any | None = None
_CONVERTER_OCR: Any | None = None

__all__ = [
    "build_hierarchical_sections",
    "compute_sha256",
    "detect_printed_page_offset",
    "extract_book_docling",
    "extract_book_pymupdf",
    "release_docling_converters",
]


def _infer_sections_from_docling_blocks(pages: list[dict[str, Any]]) -> list[tuple[str, int, int]]:
    """Fallback heading outline inferred from Docling visual ``SectionHeaderItem`` blocks."""
    inferred: list[tuple[str, int, int]] = []
    for page in pages:
        pdf_page = int(page["pdf_page"])
        for blk in page["blocks"]:
            if blk["kind"] == "heading":
                lvl = max(0, int(blk.get("level", 1)) - 1)
                if lvl <= 2:
                    inferred.append((str(blk["text"]), pdf_page, lvl))
    return inferred


def _infer_sections_from_fitz_fonts(doc: Any) -> list[tuple[str, int, int]]:
    """Fallback heading outline inferred from font-size outliers on bookmark-less PDFs."""
    size_counts: Counter[float] = Counter()
    for page in doc:
        for block in page.get_text("dict").get("blocks", []):
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    text = str(span.get("text", "")).strip()
                    if text:
                        size_counts[round(float(span.get("size", 0.0)), 1)] += len(text)
    if not size_counts:
        return []
    body_size = size_counts.most_common(1)[0][0]
    threshold = body_size * 1.25
    large_threshold = body_size * 1.55

    inferred: list[tuple[str, int, int]] = []
    for idx, page in enumerate(doc):
        pdf_page = idx + 1
        for block in page.get_text("dict").get("blocks", []):
            for line in block.get("lines", []):
                spans = line.get("spans", [])
                if not spans:
                    continue
                max_size = max(float(s.get("size", 0.0)) for s in spans)
                if max_size < threshold:
                    continue
                text = clean_heading("".join(str(s.get("text", "")) for s in spans))
                if 3 <= len(text) <= 90 and not text.isdigit():
                    lvl = 0 if max_size >= large_threshold else 1
                    inferred.append((text, pdf_page, lvl))
    return inferred


def _forward_fill_table_markdown(rows: list[list[str | None]]) -> str:
    """Format extracted table rows into GFM Markdown."""
    if not rows:
        return ""
    width = max(len(r) for r in rows)
    normalized: list[list[str]] = []
    for r in rows:
        padded = [clean_heading(str(c)) if c is not None else "" for c in r]
        padded.extend([""] * (width - len(padded)))
        normalized.append([c.replace("|", "\\|") for c in padded])

    header = normalized[0]
    sep = ["---"] * width
    lines = ["| " + " | ".join(header) + " |", "| " + " | ".join(sep) + " |"]
    for row in normalized[1:]:
        lines.append("| " + " | ".join(row) + " |")
    return "\n".join(lines)


def _docling_item_to_block(item: Any, doc: Any) -> tuple[int | None, dict[str, Any] | None]:
    """Convert a single Docling document item into a canonical ``ExtractedBlock`` dict."""
    prov = getattr(item, "prov", None)
    if not prov:
        return None, None
    pdf_page = int(prov[0].page_no)
    cls_name = type(item).__name__

    if cls_name == "TableItem":
        try:
            md = str(item.export_to_markdown(doc=doc)).strip()
        except TypeError:
            md = str(item.export_to_markdown()).strip()
        if not md:
            return pdf_page, None
        caption = ""
        try:
            cap_text = item.caption_text(doc=doc)
            caption = clean_heading(str(cap_text)) if cap_text else ""
        except Exception:
            caption = ""
        return pdf_page, {"kind": "table", "text": md, "level": 0, "caption": caption}

    raw_text = str(getattr(item, "text", "") or "").strip()
    if not raw_text:
        return pdf_page, None

    if cls_name in ("SectionHeaderItem", "TitleItem"):
        lvl = 1 if cls_name == "TitleItem" else int(getattr(item, "level", 2) or 2)
        return pdf_page, {"kind": "heading", "text": clean_heading(raw_text), "level": lvl}
    if cls_name == "ListItem":
        return pdf_page, {"kind": "list", "text": f"- {raw_text}", "level": 0}
    if cls_name == "TextItem":
        return pdf_page, {"kind": "text", "text": raw_text, "level": 0}
    return pdf_page, None


def _get_docling_converter(*, do_ocr: bool, profile: GpuProfile) -> Any:
    """Return a cached singleton ``ThreadedStandardPdfPipeline`` converter."""
    global _CONVERTER_NO_OCR, _CONVERTER_OCR
    cached = _CONVERTER_OCR if do_ocr else _CONVERTER_NO_OCR
    if cached is not None:
        return cached

    from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import (
        TableFormerMode,
        TableStructureOptions,
        ThreadedPdfPipelineOptions,
    )
    from docling.document_converter import DocumentConverter, PdfFormatOption
    from docling.pipeline.threaded_standard_pdf_pipeline import ThreadedStandardPdfPipeline

    device = AcceleratorDevice.CUDA if profile.cuda_available else AcceleratorDevice.CPU
    # Cap CPU threads to 4 so page prep feeds CUDA streams without saturating all cores.
    pipeline_options = ThreadedPdfPipelineOptions(
        do_ocr=do_ocr,
        do_table_structure=True,
        table_structure_options=TableStructureOptions(
            mode=TableFormerMode.ACCURATE,
            do_cell_matching=True,
        ),
        accelerator_options=AcceleratorOptions(device=device, num_threads=4),
        layout_batch_size=profile.layout_batch_size,
        table_batch_size=profile.table_batch_size,
        ocr_batch_size=profile.ocr_batch_size,
        batch_polling_interval_seconds=0.05,
        queue_max_size=profile.queue_max_size,
    )
    converter = DocumentConverter(
        format_options={
            InputFormat.PDF: PdfFormatOption(
                pipeline_cls=ThreadedStandardPdfPipeline,
                pipeline_options=pipeline_options,
            )
        }
    )
    if do_ocr:
        _CONVERTER_OCR = converter
    else:
        _CONVERTER_NO_OCR = converter
    return converter


def release_docling_converters() -> None:
    """Release cached Docling converter singletons and flush CUDA memory pools."""
    global _CONVERTER_NO_OCR, _CONVERTER_OCR
    _CONVERTER_NO_OCR = None
    _CONVERTER_OCR = None
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass


def _recover_empty_native_pages(
    pdf_path: Path,
    rel_path: str,
    page_count: int,
    blocks_by_page: dict[int, list[dict[str, Any]]],
) -> None:
    """Recover pages where Docling emitted zero blocks despite >= 40 native text chars."""
    empty_pages = [p for p in range(1, page_count + 1) if not blocks_by_page.get(p)]
    if not empty_pages:
        return
    import pymupdf as fitz

    pdf_mod: Any = cast(Any, fitz)
    recovered = 0
    fallback_doc: Any = pdf_mod.open(str(pdf_path))
    try:
        for pnum in empty_pages:
            page = fallback_doc[pnum - 1]
            if len(page.get_text("text").strip()) < _MIN_NATIVE_CHARS_FOR_TEXT_PAGE:
                continue
            fb_blocks: list[dict[str, Any]] = []
            for raw_blk in page.get_text("blocks"):
                if int(raw_blk[6]) != 0:
                    continue
                cleaned = clean_page_text(str(raw_blk[4]))
                if cleaned:
                    fb_blocks.append({"kind": "text", "text": cleaned, "level": 0})
            if fb_blocks:
                blocks_by_page[pnum] = fb_blocks
                recovered += 1
    finally:
        fallback_doc.close()
    if recovered:
        logger.info(
            "Recovered %d native-text page(s) via PyMuPDF fallback in %s",
            recovered,
            rel_path,
        )


def _extract_docling_batch_pages(
    converter: Any,
    pdf_path: Path,
    start_page: int,
    end_page: int,
) -> dict[int, list[dict[str, Any]]]:
    """Convert one checkpointed page slice with Docling and group blocks by PDF page."""
    result = converter.convert(str(pdf_path), page_range=(start_page, end_page))
    doc = result.document
    grouped: dict[int, list[dict[str, Any]]] = {p: [] for p in range(start_page, end_page + 1)}

    for item, _level in doc.iterate_items():
        pdf_page, blk = _docling_item_to_block(item, doc)
        if pdf_page is not None and blk is not None:
            grouped.setdefault(pdf_page, []).append(blk)
    return grouped


def extract_book_docling(
    pdf_path: Path,
    rel_path: str,
    meta: BookMetadata,
    *,
    batch_size: int | None = None,
    ocr_mode: OcrMode = "auto",
    checkpoint_dir: Path | None = None,
    profile: GpuProfile | None = None,
) -> dict[str, Any]:
    """Extract a PDF using cached GPU-pipelined Docling (TableFormer ACCURATE).

    Args:
        pdf_path: Absolute path to the source PDF.
        rel_path: Forward-slash path relative to ``notes/books/``.
        meta: Normalized ``BookMetadata`` for the PDF.
        batch_size: Optional override for pages per checkpointed slice.
        ocr_mode: Selective OCR policy (``"auto"``, ``"always"``, or ``"never"``).
        checkpoint_dir: Optional directory for resumable per-slice JSON checkpoints.
        profile: Optional pre-detected ``GpuProfile`` matching system VRAM.

    Returns:
        Canonical serializable extraction payload ready for Stage-1 JSON caching.
    """
    import pymupdf as fitz
    import torch

    gpu = profile or detect_gpu_profile()
    effective_slice = max(1, batch_size or gpu.page_slice)
    stat = pdf_path.stat()
    sha256 = compute_sha256(pdf_path)

    pdf_mod: Any = cast(Any, fitz)
    fitz_doc: Any = pdf_mod.open(str(pdf_path))
    try:
        page_count = len(fitz_doc)
        page_offset, page_labels = detect_printed_page_offset(fitz_doc)
        fitz_outline = extract_fitz_toc(fitz_doc)
        ocr_needed: set[int] = set()
        for idx in range(page_count):
            page = fitz_doc[idx]
            native_len = len(page.get_text("text").strip())
            if native_len < _MIN_NATIVE_CHARS_FOR_TEXT_PAGE and len(page.get_images()) > 0:
                ocr_needed.add(idx + 1)
    finally:
        fitz_doc.close()

    ckpt_root = (checkpoint_dir / sha256[:16]) if checkpoint_dir else None
    if ckpt_root:
        ckpt_root.mkdir(parents=True, exist_ok=True)

    converter = _get_docling_converter(do_ocr=False, profile=gpu)
    blocks_by_page: dict[int, list[dict[str, Any]]] = {}

    for start in range(1, page_count + 1, effective_slice):
        end = min(page_count, start + effective_slice - 1)
        ckpt_file = (ckpt_root / f"batch_{start}_{end}.json") if ckpt_root else None
        if ckpt_file and ckpt_file.exists():
            raw = json.loads(ckpt_file.read_text(encoding="utf-8"))
            for k, v in raw.items():
                blocks_by_page[int(k)] = v
            continue

        try:
            batch_blocks = _extract_docling_batch_pages(converter, pdf_path, start, end)
        except torch.cuda.OutOfMemoryError:
            logger.warning(
                "CUDA OOM on %s pp.%d-%d; clearing cache & retrying", rel_path, start, end
            )
            torch.cuda.empty_cache()
            batch_blocks = _extract_docling_batch_pages(converter, pdf_path, start, end)

        blocks_by_page.update(batch_blocks)
        if ckpt_file:
            ckpt_file.write_text(json.dumps(batch_blocks, ensure_ascii=False), encoding="utf-8")

    ocr_used_pages: set[int] = set()
    if should_run_ocr(ocr_mode, meta.book_role, len(ocr_needed), page_count):
        logger.info(
            "Running selective OCR (%s mode) on %d/%d pages of %s",
            ocr_mode,
            len(ocr_needed),
            page_count,
            rel_path,
        )
        ocr_converter = _get_docling_converter(do_ocr=True, profile=gpu)
        for pnum in sorted(ocr_needed):
            try:
                ocr_blocks = _extract_docling_batch_pages(ocr_converter, pdf_path, pnum, pnum)
                if ocr_blocks.get(pnum):
                    blocks_by_page[pnum] = ocr_blocks[pnum]
                    ocr_used_pages.add(pnum)
            except Exception as exc:
                logger.warning("Selective OCR failed on %s p.%d: %s", rel_path, pnum, exc)
    elif ocr_needed:
        logger.info(
            "Skipping OCR on %d sparse art/divider pages in born-digital %s",
            len(ocr_needed),
            rel_path,
        )

    _recover_empty_native_pages(pdf_path, rel_path, page_count, blocks_by_page)

    pages_payload: list[dict[str, Any]] = []
    for pdf_page in range(1, page_count + 1):
        printed_page, printed_label = page_labels[pdf_page - 1]
        pages_payload.append(
            {
                "pdf_page": pdf_page,
                "printed_page": printed_page,
                "printed_label": printed_label,
                "ocr_used": pdf_page in ocr_used_pages,
                "blocks": blocks_by_page.get(pdf_page, []),
            }
        )

    if fitz_outline:
        sections = build_hierarchical_sections(fitz_outline, page_count, page_offset, "outline")
    else:
        docling_headings = _infer_sections_from_docling_blocks(pages_payload)
        sections = build_hierarchical_sections(docling_headings, page_count, page_offset, "docling")

    return {
        "relative_path": rel_path,
        "filename": pdf_path.name,
        "sha256": sha256,
        "edition": meta.edition,
        "system": meta.system,
        "book_role": meta.book_role,
        "title": meta.title,
        "slug": meta.slug,
        "page_count": page_count,
        "page_offset": page_offset,
        "extractor_engine": "docling",
        "extractor_version": EXTRACTOR_VERSION,
        "mtime": stat.st_mtime,
        "file_size": stat.st_size,
        "sections": sections,
        "pages": pages_payload,
    }


def extract_book_pymupdf(pdf_path: Path, rel_path: str, meta: BookMetadata) -> dict[str, Any]:
    """Fast CPU-only fallback extractor using PyMuPDF text blocks and ``find_tables()``.

    Args:
        pdf_path: Absolute path to the source PDF.
        rel_path: Forward-slash path relative to ``notes/books/``.
        meta: Normalized ``BookMetadata`` for the PDF.

    Returns:
        Canonical serializable extraction payload matching Docling's schema.
    """
    import pymupdf as fitz

    stat = pdf_path.stat()
    sha256 = compute_sha256(pdf_path)

    pdf_mod: Any = cast(Any, fitz)
    doc: Any = pdf_mod.open(str(pdf_path))
    try:
        page_count = len(doc)
        page_offset, page_labels = detect_printed_page_offset(doc)
        fitz_outline = extract_fitz_toc(doc)

        pages_payload: list[dict[str, Any]] = []
        for idx, page in enumerate(doc):
            pdf_page = idx + 1
            printed_page, printed_label = page_labels[idx]
            blocks: list[dict[str, Any]] = []
            table_rects: list[Any] = []

            try:
                found = page.find_tables()
                for tbl in found.tables:
                    bbox: Any = pdf_mod.Rect(tbl.bbox)
                    table_rects.append(bbox)
                    md = _forward_fill_table_markdown(tbl.extract())
                    if md:
                        blocks.append({"kind": "table", "text": md, "level": 0, "caption": ""})
            except Exception:
                pass

            for raw_blk in page.get_text("blocks"):
                if int(raw_blk[6]) != 0:
                    continue
                rect: Any = pdf_mod.Rect(raw_blk[:4])
                if any(rect.intersects(trect) for trect in table_rects):
                    continue
                cleaned = clean_page_text(str(raw_blk[4]))
                if cleaned:
                    blocks.append({"kind": "text", "text": cleaned, "level": 0})

            pages_payload.append(
                {
                    "pdf_page": pdf_page,
                    "printed_page": printed_page,
                    "printed_label": printed_label,
                    "ocr_used": False,
                    "blocks": blocks,
                }
            )

        if fitz_outline:
            sections = build_hierarchical_sections(fitz_outline, page_count, page_offset, "outline")
        else:
            inferred = _infer_sections_from_fitz_fonts(doc)
            sections = build_hierarchical_sections(inferred, page_count, page_offset, "inferred")
    finally:
        doc.close()

    return {
        "relative_path": rel_path,
        "filename": pdf_path.name,
        "sha256": sha256,
        "edition": meta.edition,
        "system": meta.system,
        "book_role": meta.book_role,
        "title": meta.title,
        "slug": meta.slug,
        "page_count": page_count,
        "page_offset": page_offset,
        "extractor_engine": "pymupdf",
        "extractor_version": EXTRACTOR_VERSION,
        "mtime": stat.st_mtime,
        "file_size": stat.st_size,
        "sections": sections,
        "pages": pages_payload,
    }
