"""Helper routines for Docling block conversion, outline inference, and page recovery."""

from __future__ import annotations

import logging
from collections import Counter
from pathlib import Path
from typing import Any, cast

from realm_oracle.core.text_clean import clean_heading, clean_page_text
from realm_oracle.ingest.pdf_meta import is_mojibake_text

logger = logging.getLogger(__name__)

MIN_NATIVE_CHARS_FOR_TEXT_PAGE = 40


def infer_sections_from_docling_blocks(pages: list[dict[str, Any]]) -> list[tuple[str, int, int]]:
    """Fallback heading outline inferred from Docling visual ``SectionHeaderItem`` blocks.

    Args:
        pages: Serialized page payload dicts emitted by extraction.

    Returns:
        List of ``(title, pdf_page, level)`` tuples (0-indexed level).
    """
    inferred: list[tuple[str, int, int]] = []
    for page in pages:
        pdf_page = int(page["pdf_page"])
        for blk in page["blocks"]:
            if blk["kind"] == "heading":
                lvl = max(0, int(blk.get("level", 1)) - 1)
                if lvl <= 2:
                    inferred.append((str(blk["text"]), pdf_page, lvl))
    return inferred


def infer_sections_from_fitz_fonts(doc: Any) -> list[tuple[str, int, int]]:
    """Fallback heading outline inferred from font-size outliers on bookmark-less PDFs.

    Args:
        doc: Open PyMuPDF document.

    Returns:
        List of ``(title, pdf_page, level)`` tuples (0-indexed level).
    """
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


def forward_fill_table_markdown(rows: list[list[str | None]]) -> str:
    """Format extracted PyMuPDF table rows into GitHub-Flavored Markdown.

    Args:
        rows: 2D list of table cell strings (or ``None`` for merged empty cells).

    Returns:
        GFM Markdown table string, or empty string if ``rows`` is empty.
    """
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


def docling_item_to_block(item: Any, doc: Any) -> tuple[int | None, dict[str, Any] | None]:
    """Convert a single Docling document item into a canonical ``ExtractedBlock`` dict.

    Args:
        item: Docling document element yielded by ``doc.iterate_items()``.
        doc: Parent Docling document object.

    Returns:
        Tuple of ``(pdf_page_1indexed, block_dict)``, or ``(None, None)`` if skipped.
    """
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


def recover_empty_native_pages(
    pdf_path: Path,
    rel_path: str,
    page_count: int,
    blocks_by_page: dict[int, list[dict[str, Any]]],
) -> None:
    """Recover pages where Docling emitted zero blocks despite clean native text.

    Guards against broken-CMap mojibake so corrupted text layers are never recovered
    as unreadable gibberish.

    Args:
        pdf_path: Absolute path to the source PDF.
        rel_path: Forward-slash path relative to ``notes/books/``.
        page_count: Total PDF page count.
        blocks_by_page: Mutable map of ``pdf_page -> list[block_dict]``.
    """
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
            native_text = str(page.get_text("text")).strip()
            if len(native_text) < MIN_NATIVE_CHARS_FOR_TEXT_PAGE or is_mojibake_text(native_text):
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


def group_contiguous_pages(pages: set[int], max_span: int = 50) -> list[tuple[int, int]]:
    """Collapse 1-indexed page numbers into bounded contiguous ``(start, end)`` ranges.

    Args:
        pages: Set of 1-indexed PDF page numbers to batch.
        max_span: Maximum number of pages inside one returned range.

    Returns:
        Sorted list of inclusive ``(start_page, end_page)`` tuples.
    """
    if not pages:
        return []
    ordered = sorted(pages)
    ranges: list[tuple[int, int]] = []
    start = prev = ordered[0]
    for pnum in ordered[1:]:
        if pnum == prev + 1 and (pnum - start + 1) <= max_span:
            prev = pnum
        else:
            ranges.append((start, prev))
            start = prev = pnum
    ranges.append((start, prev))
    return ranges
