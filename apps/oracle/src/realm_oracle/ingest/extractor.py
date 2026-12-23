"""Stage-1 GPU-accelerated Docling extraction with PyMuPDF bookmark/offset companion."""

from __future__ import annotations

import hashlib
import json
import logging
import re
from collections import Counter
from pathlib import Path
from typing import Any, cast

from realm_oracle.core.config import EXTRACTOR_VERSION, BookMetadata
from realm_oracle.core.text_clean import clean_heading, clean_page_text

logger = logging.getLogger(__name__)

_MARGIN_INT_RE = re.compile(r"\b(\d{1,4})\b")
_MIN_NATIVE_CHARS_FOR_TEXT_PAGE = 40
_DEFAULT_BATCH_SIZE = 25


def compute_sha256(file_path: Path) -> str:
    """Compute the SHA-256 hex digest of a PDF file for incremental change detection.

    Args:
        file_path: Path to the file to hash.

    Returns:
        Lowercase 64-character SHA-256 hex digest.
    """
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def detect_printed_page_offset(doc: Any) -> tuple[int, list[tuple[int | None, str]]]:
    """Infer the printed book page number for every PDF page.

    Checks native PDF ``/PageLabels`` first. When labels are trivial ``1..N``
    (common in White Wolf / Paradox PDFs), samples top/bottom margin blocks
    across interior pages and selects the modal ``pdf_page - printed_int`` offset.

    Args:
        doc: Open PyMuPDF ``fitz.Document``.

    Returns:
        Tuple of ``(modal_offset, per_page_labels)`` where ``per_page_labels``
        is a list of ``(printed_page_int_or_none, raw_label)`` indexed by ``pdf_page - 1``.
    """
    page_count = len(doc)
    if page_count == 0:
        return 0, []

    # 1. Inspect native PDF /PageLabels first.
    raw_labels: list[str] = []
    non_trivial_matches = 0
    for idx in range(page_count):
        label = str(doc[idx].get_label() or "").strip()
        raw_labels.append(label)
        if label and label != str(idx + 1):
            non_trivial_matches += 1

    if non_trivial_matches >= max(3, page_count // 10):
        parsed: list[tuple[int | None, str]] = []
        offsets: Counter[int] = Counter()
        for idx, lbl in enumerate(raw_labels):
            if lbl.isdigit():
                num = int(lbl)
                parsed.append((num, lbl))
                offsets[idx + 1 - num] += 1
            else:
                parsed.append((None, lbl))
        modal = offsets.most_common(1)[0][0] if offsets else 0
        return modal, parsed

    # 2. Statistical margin sampling on interior pages (15%..85%).
    start_idx = max(0, int(page_count * 0.15))
    end_idx = min(page_count, max(start_idx + 1, int(page_count * 0.85)))
    offset_votes: Counter[int] = Counter()

    for idx in range(start_idx, end_idx):
        page = doc[idx]
        height = float(page.rect.height) or 1.0
        top_cut = height * 0.11
        bot_cut = height * 0.89
        pdf_num = idx + 1

        candidates: set[int] = set()
        for block in page.get_text("blocks"):
            x0, y0, x1, y1, text = block[:5]
            _ = (x0, x1)
            if y1 <= top_cut or y0 >= bot_cut:
                # Prefer short margin headers/footers where page numbers live.
                if len(str(text)) > 80:
                    continue
                for m in _MARGIN_INT_RE.finditer(str(text)):
                    val = int(m.group(1))
                    if 1 <= val <= page_count + 10:
                        diff = pdf_num - val
                        if -5 <= diff <= 30:
                            candidates.add(diff)
        for diff in candidates:
            offset_votes[diff] += 1

    sampled = max(1, end_idx - start_idx)
    modal_offset = 0
    if offset_votes:
        best_diff, best_count = offset_votes.most_common(1)[0]
        if best_count >= max(3, int(sampled * 0.25)):
            modal_offset = best_diff

    per_page: list[tuple[int | None, str]] = []
    for idx in range(page_count):
        printed = (idx + 1) - modal_offset
        if printed >= 1:
            per_page.append((printed, str(printed)))
        else:
            per_page.append((None, ""))
    return modal_offset, per_page


def build_hierarchical_sections(
    raw_items: list[tuple[str, int, int]],
    page_count: int,
    page_offset: int,
    source: str,
) -> list[dict[str, Any]]:
    """Build nested section records with full breadcrumbs and true end pages.

    Computes ``pdf_end_page`` from the next section at ``level <= current.level``
    (or ``page_count`` for the last section), fixing the 1-page truncation bug.

    Args:
        raw_items: Sequence of ``(title, pdf_start_page, level)`` (level 0-indexed).
        page_count: Total PDF page count.
        page_offset: Modal ``pdf_page - printed_page`` offset.
        source: Origin tag (``"outline"``, ``"docling"``, or ``"inferred"``).

    Returns:
        List of serializable section dicts with ``parent_idx``, ``breadcrumb``,
        and PDF/printed page ranges.
    """
    cleaned_items: list[tuple[str, int, int]] = []
    for title, start_page, level in raw_items:
        norm_title = clean_heading(title)
        if not norm_title:
            continue
        clamped_page = max(1, min(int(start_page), max(1, page_count)))
        cleaned_items.append((norm_title, clamped_page, max(0, int(level))))

    cleaned_items.sort(key=lambda item: (item[1], item[2]))
    sections: list[dict[str, Any]] = []
    stack: list[tuple[int, int, str]] = []  # (section_idx, level, title)

    for idx, (title, start_page, level) in enumerate(cleaned_items):
        while stack and stack[-1][1] >= level:
            stack.pop()
        parent_idx = stack[-1][0] if stack else None
        breadcrumb = " > ".join([*[s[2] for s in stack], title])
        stack.append((idx, level, title))

        # True hierarchical end page stops only at the next sibling/higher heading.
        end_page = max(start_page, page_count)
        for next_title, next_page, next_level in cleaned_items[idx + 1 :]:
            _ = next_title
            if next_level <= level and next_page > start_page:
                end_page = next_page - 1
                break

        printed_start = start_page - page_offset if (start_page - page_offset) >= 1 else None
        printed_end = end_page - page_offset if (end_page - page_offset) >= 1 else None
        sections.append(
            {
                "parent_idx": parent_idx,
                "title": title,
                "breadcrumb": breadcrumb,
                "level": level,
                "pdf_start_page": start_page,
                "pdf_end_page": max(start_page, end_page),
                "printed_start_page": printed_start,
                "printed_end_page": (
                    max(printed_start, printed_end)
                    if (printed_start is not None and printed_end is not None)
                    else printed_end
                ),
                "source": source,
            }
        )
    return sections


def _extract_fitz_toc(doc: Any) -> list[tuple[str, int, int]]:
    """Extract PDF bookmarks as 0-indexed level tuples ``(title, pdf_page, level)``."""
    items: list[tuple[str, int, int]] = []
    for entry in doc.get_toc(simple=True):
        if len(entry) >= 3:
            lvl, title, page_num = int(entry[0]), str(entry[1]), int(entry[2])
            if page_num >= 1:
                items.append((title, page_num, max(0, lvl - 1)))
    return items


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
    """Format extracted table rows into GFM Markdown, forward-filling blank merged cells."""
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
    body = normalized[1:]
    lines = [
        "| " + " | ".join(header) + " |",
        "| " + " | ".join(sep) + " |",
    ]
    for row in body:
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


def _build_docling_converter(*, do_ocr: bool) -> Any:
    """Create a Docling ``DocumentConverter`` tuned for RTX 5070 Ti CUDA + TableFormer ACCURATE."""
    import torch
    from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import (
        PdfPipelineOptions,
        TableFormerMode,
        TableStructureOptions,
    )
    from docling.document_converter import DocumentConverter, PdfFormatOption

    device = AcceleratorDevice.CUDA if torch.cuda.is_available() else AcceleratorDevice.CPU
    pipeline_options = PdfPipelineOptions()
    pipeline_options.do_ocr = do_ocr
    pipeline_options.do_table_structure = True
    pipeline_options.table_structure_options = TableStructureOptions(
        mode=TableFormerMode.ACCURATE,
        do_cell_matching=True,
    )
    pipeline_options.accelerator_options = AcceleratorOptions(
        device=device,
        num_threads=8,
    )
    return DocumentConverter(
        format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline_options)}
    )


def _extract_docling_batch_pages(
    converter: Any,
    pdf_path: Path,
    start_page: int,
    end_page: int,
) -> dict[int, list[dict[str, Any]]]:
    """Convert one VRAM-bounded page slice with Docling and group blocks by PDF page."""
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
    batch_size: int = _DEFAULT_BATCH_SIZE,
    checkpoint_dir: Path | None = None,
) -> dict[str, Any]:
    """Extract a PDF using Docling GPU (TableFormer ACCURATE) + PyMuPDF metadata companion.

    Born-digital pages run with ``do_ocr=False`` for lossless native glyph fidelity.
    Individual image-only pages (<40 native chars with raster images) automatically
    trigger a targeted single-page OCR pass.

    Args:
        pdf_path: Absolute path to the source PDF.
        rel_path: Forward-slash path relative to ``notes/books/``.
        meta: Normalized ``BookMetadata`` for the PDF.
        batch_size: Number of pages per VRAM-bounded checkpoint batch.
        checkpoint_dir: Optional directory for resumable per-batch JSON checkpoints.

    Returns:
        Canonical serializable extraction payload ready for Stage-1 JSON caching.
    """
    import pymupdf as fitz
    import torch

    stat = pdf_path.stat()
    sha256 = compute_sha256(pdf_path)

    pdf_mod: Any = cast(Any, fitz)
    fitz_doc: Any = pdf_mod.open(str(pdf_path))
    try:
        page_count = len(fitz_doc)
        page_offset, page_labels = detect_printed_page_offset(fitz_doc)
        fitz_outline = _extract_fitz_toc(fitz_doc)
        # Identify image-only pages needing selective OCR fallback.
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

    converter = _build_docling_converter(do_ocr=False)
    blocks_by_page: dict[int, list[dict[str, Any]]] = {}

    for start in range(1, page_count + 1, batch_size):
        end = min(page_count, start + batch_size - 1)
        ckpt_file = (ckpt_root / f"batch_{start}_{end}.json") if ckpt_root else None
        if ckpt_file and ckpt_file.exists():
            raw = json.loads(ckpt_file.read_text(encoding="utf-8"))
            for k, v in raw.items():
                blocks_by_page[int(k)] = v
            continue

        batch_blocks = _extract_docling_batch_pages(converter, pdf_path, start, end)
        blocks_by_page.update(batch_blocks)
        if ckpt_file:
            ckpt_file.write_text(json.dumps(batch_blocks, ensure_ascii=False), encoding="utf-8")
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    # Targeted OCR fallback only on truly rasterized pages with sparse native text.
    ocr_used_pages: set[int] = set()
    if ocr_needed:
        logger.info("Running selective OCR fallback on %d pages of %s", len(ocr_needed), rel_path)
        ocr_converter = _build_docling_converter(do_ocr=True)
        for pnum in sorted(ocr_needed):
            try:
                ocr_blocks = _extract_docling_batch_pages(ocr_converter, pdf_path, pnum, pnum)
                if ocr_blocks.get(pnum):
                    blocks_by_page[pnum] = ocr_blocks[pnum]
                    ocr_used_pages.add(pnum)
            except Exception as exc:
                logger.warning("Selective OCR failed on %s p.%d: %s", rel_path, pnum, exc)
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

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


def extract_book_pymupdf(
    pdf_path: Path,
    rel_path: str,
    meta: BookMetadata,
) -> dict[str, Any]:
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
        fitz_outline = _extract_fitz_toc(doc)

        pages_payload: list[dict[str, Any]] = []
        for idx, page in enumerate(doc):
            pdf_page = idx + 1
            printed_page, printed_label = page_labels[idx]
            blocks: list[dict[str, Any]] = []
            table_rects: list[Any] = []

            # Extract tables first so prose blocks overlapping table bboxes aren't duplicated.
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
