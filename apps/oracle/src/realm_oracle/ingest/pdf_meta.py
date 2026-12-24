"""PDF metadata extraction, printed-page offsets, OCR gating, and outline sanitization."""

from __future__ import annotations

import hashlib
import re
from collections import Counter
from pathlib import Path
from typing import Any, Literal, cast

from realm_oracle.core.text_clean import clean_heading
from realm_oracle.ingest.gpu_profile import (
    GpuProfile,
    apply_vram_limit,
    detect_gpu_profile,
    flush_cuda_cache,
)

__all__ = [
    "GpuProfile",
    "OcrMode",
    "apply_vram_limit",
    "build_hierarchical_sections",
    "compute_sha256",
    "detect_gpu_profile",
    "detect_printed_page_offset",
    "extract_fitz_toc",
    "flush_cuda_cache",
    "is_mojibake_text",
    "sanitize_outline_items",
    "should_run_ocr",
]

OcrMode = Literal["auto", "always", "never"]

_MARGIN_INT_RE = re.compile(r"\b(\d{1,4})\b")
_SPACED_DIGITS_RE = re.compile(r"(?<=\d)[ \t]+(?=\d)")
_PURE_DIGITS_RE = re.compile(r"\d{1,4}")
_WATERMARK_SUBSTRINGS: tuple[str, ...] = (
    "renegadegames.com",
    ".pdf",
    "http://",
    "https://",
    "#a",
)
_JUNK_BOOKMARK_TITLES: frozenset[str] = frozenset({"_goback", "_top"})
_WRAPPER_SUFFIXES: tuple[str, ...] = (".pdf", ".indd")
_AUTO_OCR_SPARSE_RATIO = 0.40
_OCR_MARGIN_SAMPLES = 9
_RAPID_OCR_INSTANCE: Any | None = None


def is_mojibake_text(text: str) -> bool:
    """Detect garbled text layers caused by broken PDF CMaps or shifted encodings.

    Flags pages with >= 5 C1 control characters (U+0080..U+009F) or > 15% Latin-1
    supplement bytes (U+00A0..U+00FF) so Docling runs full-page OCR instead of indexing noise.

    Args:
        text: Extracted native text layer for one PDF page.

    Returns:
        ``True`` if the page text appears corrupted/unreadable.
    """
    stripped = text.strip()
    if len(stripped) < 40:
        return False
    c1_count = sum(1 for ch in stripped if 0x0080 <= ord(ch) <= 0x009F)
    if c1_count >= 5:
        return True
    latin1_hi = sum(1 for ch in stripped if 0x00A0 <= ord(ch) <= 0x00FF)
    return (latin1_hi / len(stripped)) > 0.15


def should_run_ocr(
    ocr_mode: OcrMode,
    book_role: str,
    sparse_image_pages: int,
    total_pages: int,
) -> bool:
    """Decide whether selective OCR should run on sparse image pages.

    In ``"auto"`` mode, born-digital rulebooks skip decorative full-page art
    dividers so CPU RapidOCR is not wasted on illustrations, while scanned books
    and Storyteller screens still trigger OCR automatically.

    Args:
        ocr_mode: Policy (``"auto"``, ``"always"``, or ``"never"``).
        book_role: Classified role of the sourcebook.
        sparse_image_pages: Count of pages with sparse native text + raster images.
        total_pages: Total page count in the PDF.

    Returns:
        ``True`` if OCR should run on ``sparse_image_pages``.
    """
    if ocr_mode == "never" or sparse_image_pages <= 0:
        return False
    if ocr_mode == "always":
        return True
    if book_role == "screen":
        return True
    if total_pages <= 0:
        return False
    return (sparse_image_pages / total_pages) >= _AUTO_OCR_SPARSE_RATIO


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


def _collect_line_offset_votes(
    raw_text: str,
    pdf_num: int,
    page_count: int,
) -> tuple[set[int], set[int]]:
    """Extract pure-digit and fallback margin offset votes from a text block."""
    pure_digit_diffs: set[int] = set()
    fallback_diffs: set[int] = set()
    for raw_line in raw_text.splitlines():
        line_clean = raw_line.strip()
        if not line_clean:
            continue
        lower_line = line_clean.lower()
        if any(wm in lower_line for wm in _WATERMARK_SUBSTRINGS):
            continue
        # Collapse space-kerned digits in Paradox/Renegade footers ("2 1 6" -> "216").
        collapsed = _SPACED_DIGITS_RE.sub("", line_clean)
        if _PURE_DIGITS_RE.fullmatch(collapsed):
            val = int(collapsed)
            if 1 <= val <= page_count + 10:
                diff = pdf_num - val
                if -5 <= diff <= 30:
                    pure_digit_diffs.add(diff)
        elif len(collapsed) <= 40:
            for m in _MARGIN_INT_RE.finditer(collapsed):
                val = int(m.group(1))
                if 1 <= val <= page_count + 10:
                    diff = pdf_num - val
                    if -5 <= diff <= 30:
                        fallback_diffs.add(diff)
    return pure_digit_diffs, fallback_diffs


def _get_rapid_ocr() -> Any | None:
    """Lazily initialize a cached ``RapidOCR`` instance for margin-strip offset recovery."""
    global _RAPID_OCR_INSTANCE
    if _RAPID_OCR_INSTANCE is not None:
        return _RAPID_OCR_INSTANCE
    try:
        from rapidocr import RapidOCR

        _RAPID_OCR_INSTANCE = RapidOCR()
    except Exception:
        return None
    return _RAPID_OCR_INSTANCE


def _extract_rapid_ocr_texts(result: Any) -> list[str]:
    """Normalize RapidOCR v2/v3 output objects and legacy tuple lists into text lines."""
    if result is None:
        return []
    txts = getattr(result, "txts", None)
    if txts is not None:
        return [str(t) for t in txts if t]
    if isinstance(result, (list, tuple)):
        items = result[0] if len(result) == 2 and isinstance(result[0], (list, tuple)) else result
        lines: list[str] = []
        for entry in items:
            if isinstance(entry, (list, tuple)) and len(entry) >= 2:
                lines.append(str(entry[1]))
        return lines
    return []


def _vote_ocr_margin_offset(doc: Any) -> tuple[int | None, int, int]:
    """Recover ``pdf_page - printed_page`` via RapidOCR on top/bottom margin strips.

    Only runs when native margin voting finds no consensus AND sampled interior pages
    are mojibake or image-sparse, avoiding OCR overhead on clean born-digital PDFs.
    """
    page_count = len(doc)
    start_idx = max(0, int(page_count * 0.15))
    end_idx = min(page_count - 1, max(start_idx, int(page_count * 0.85)))
    span = end_idx - start_idx + 1
    if span <= 0:
        return None, 0, 0
    if span <= _OCR_MARGIN_SAMPLES:
        sample_indices = list(range(start_idx, end_idx + 1))
    else:
        step = (end_idx - start_idx) / (_OCR_MARGIN_SAMPLES - 1)
        sample_indices = sorted({round(start_idx + i * step) for i in range(_OCR_MARGIN_SAMPLES)})

    suspect_indices: list[int] = []
    for idx in sample_indices:
        page = doc[idx]
        native_text = str(page.get_text("text")).strip()
        if is_mojibake_text(native_text) or (len(native_text) < 40 and len(page.get_images()) > 0):
            suspect_indices.append(idx)

    if len(suspect_indices) < min(3, len(sample_indices)):
        return None, 0, len(sample_indices)

    ocr = _get_rapid_ocr()
    if ocr is None:
        return None, 0, len(suspect_indices)

    import pymupdf

    pdf_mod: Any = cast(Any, pymupdf)
    offset_votes: Counter[int] = Counter()
    for idx in suspect_indices:
        page = doc[idx]
        w = float(page.rect.width)
        h = float(page.rect.height)
        pdf_num = idx + 1
        # Check bottom footer strip first (centered or outer footers), then zoom into top
        # outer corners at 200 DPI so low-contrast corner folios (e.g., VtR VII) read cleanly.
        strip_specs = (
            (pdf_mod.Rect(0, h * 0.90, w, h), 150),
            (pdf_mod.Rect(0, 0, w * 0.16, h * 0.08), 200),
            (pdf_mod.Rect(w * 0.84, 0, w, h * 0.08), 200),
        )
        pure_digit_diffs: set[int] = set()
        fallback_diffs: set[int] = set()
        for clip_idx, (clip, dpi) in enumerate(strip_specs):
            if clip_idx == 1 and pure_digit_diffs:
                break
            pix = page.get_pixmap(clip=clip, dpi=dpi, alpha=False)
            lines = _extract_rapid_ocr_texts(ocr(pix.tobytes("png"), use_cls=False))
            if not lines:
                continue
            p_diffs, f_diffs = _collect_line_offset_votes("\n".join(lines), pdf_num, page_count)
            pure_digit_diffs.update(p_diffs)
            fallback_diffs.update(f_diffs)
        for diff in pure_digit_diffs if pure_digit_diffs else fallback_diffs:
            offset_votes[diff] += 1

    if not offset_votes:
        return None, 0, len(suspect_indices)
    best_diff, best_count = offset_votes.most_common(1)[0]
    if best_count >= 3:
        return best_diff, best_count, len(suspect_indices)
    return None, best_count, len(suspect_indices)


def _vote_margin_offset(doc: Any) -> tuple[int | None, int, int]:
    """Vote for ``pdf_page - printed_page`` using interior header/footer margin digits.

    Returns:
        Tuple of ``(modal_offset_or_none, vote_count, sampled_page_count)``.
    """
    page_count = len(doc)
    start_idx = max(0, int(page_count * 0.15))
    end_idx = min(page_count, max(start_idx + 1, int(page_count * 0.85)))
    offset_votes: Counter[int] = Counter()

    for idx in range(start_idx, end_idx):
        page = doc[idx]
        height = float(page.rect.height) or 1.0
        top_cut = height * 0.11
        bot_cut = height * 0.89
        pdf_num = idx + 1

        pure_digit_diffs: set[int] = set()
        fallback_diffs: set[int] = set()
        for block in page.get_text("blocks"):
            _x0, y0, _x1, y1, text = block[:5]
            if not (y1 <= top_cut or y0 >= bot_cut):
                continue
            raw_text = str(text).strip()
            if not raw_text or len(raw_text) > 120:
                continue
            # Check line-by-line so watermarks sharing a footer block don't hide page numbers.
            p_diffs, f_diffs = _collect_line_offset_votes(raw_text, pdf_num, page_count)
            pure_digit_diffs.update(p_diffs)
            fallback_diffs.update(f_diffs)

        # Prefer standalone pure-digit footer/header blocks over numbers embedded in prose.
        candidates = pure_digit_diffs if pure_digit_diffs else fallback_diffs
        for diff in candidates:
            offset_votes[diff] += 1

    sampled = max(1, end_idx - start_idx)
    if not offset_votes:
        return None, 0, sampled
    best_diff, best_count = offset_votes.most_common(1)[0]
    if best_count >= max(3, int(sampled * 0.25)):
        return best_diff, best_count, sampled
    return None, best_count, sampled


def _build_linear_labels(page_count: int, modal_offset: int) -> list[tuple[int | None, str]]:
    """Build linear ``(printed_page, label)`` pairs from a modal PDF offset."""
    per_page: list[tuple[int | None, str]] = []
    for idx in range(page_count):
        printed = (idx + 1) - modal_offset
        per_page.append((printed, str(printed)) if printed >= 1 else (None, ""))
    return per_page


def detect_printed_page_offset(doc: Any) -> tuple[int, list[tuple[int | None, str]]]:
    """Infer the printed book page number for every PDF page.

    Checks native PDF ``/PageLabels`` first, then cross-validates them against
    interior margin digits so misconfigured publisher labels (e.g., Tattered Facade
    being off by 1) are automatically corrected.

    Args:
        doc: Open PyMuPDF document.

    Returns:
        Tuple of ``(modal_offset, per_page_labels)``.
    """
    page_count = len(doc)
    if page_count == 0:
        return 0, []

    raw_labels: list[str] = []
    non_trivial_matches = 0
    for idx in range(page_count):
        label = str(doc[idx].get_label() or "").strip()
        raw_labels.append(label)
        if label and label != str(idx + 1):
            non_trivial_matches += 1

    margin_diff, margin_votes, sampled = _vote_margin_offset(doc)
    if margin_diff is None:
        margin_diff, margin_votes, sampled = _vote_ocr_margin_offset(doc)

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
        label_modal = offsets.most_common(1)[0][0] if offsets else 0
        # Override misconfigured /PageLabels when interior printed digits strongly disagree.
        if (
            margin_diff is not None
            and margin_diff != label_modal
            and margin_votes >= max(5, int(sampled * 0.40))
        ):
            return margin_diff, _build_linear_labels(page_count, margin_diff)
        return label_modal, parsed

    modal_offset = margin_diff if margin_diff is not None else 0
    return modal_offset, _build_linear_labels(page_count, modal_offset)


def sanitize_outline_items(
    raw_items: list[tuple[str, int, int]],
) -> list[tuple[str, int, int]]:
    """Strip junk Word/InDesign bookmarks and unwrap ``.pdf``/``.indd`` root nodes.

    Args:
        raw_items: Sequence of ``(title, pdf_start_page, level)`` tuples (0-indexed level).

    Returns:
        Cleaned outline tuples with descendant levels promoted when wrappers are removed.
    """
    cleaned: list[tuple[str, int, int]] = []
    unwrap_levels: list[int] = []
    for title, start_page, level in raw_items:
        norm_title = clean_heading(title)
        if not norm_title:
            continue
        raw_lvl = max(0, int(level))
        while unwrap_levels and raw_lvl <= unwrap_levels[-1]:
            unwrap_levels.pop()
        lower = norm_title.lower()
        if lower.endswith(_WRAPPER_SUFFIXES):
            unwrap_levels.append(raw_lvl)
            continue
        if lower in _JUNK_BOOKMARK_TITLES:
            continue
        cleaned.append((norm_title, int(start_page), max(0, raw_lvl - len(unwrap_levels))))
    return cleaned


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
        List of serializable section dicts.
    """
    cleaned_items: list[tuple[str, int, int]] = [
        (norm_title, max(1, min(int(start_page), max(1, page_count))), lvl)
        for norm_title, start_page, lvl in sanitize_outline_items(raw_items)
    ]

    cleaned_items.sort(key=lambda item: (item[1], item[2]))
    sections: list[dict[str, Any]] = []
    stack: list[tuple[int, int, str]] = []

    for idx, (title, start_page, level) in enumerate(cleaned_items):
        while stack and stack[-1][1] >= level:
            stack.pop()
        parent_idx = stack[-1][0] if stack else None
        breadcrumb = " > ".join([*[s[2] for s in stack], title])
        stack.append((idx, level, title))

        end_page = max(start_page, page_count)
        for _next_title, next_page, next_level in cleaned_items[idx + 1 :]:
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


def extract_fitz_toc(doc: Any) -> list[tuple[str, int, int]]:
    """Extract PDF bookmarks as 0-indexed level tuples ``(title, pdf_page, level)``.

    Args:
        doc: Open PyMuPDF document.

    Returns:
        List of ``(title, pdf_page, level)`` tuples.
    """
    items: list[tuple[str, int, int]] = []
    for entry in doc.get_toc(simple=True):
        if len(entry) >= 3:
            lvl, title, page_num = int(entry[0]), str(entry[1]), int(entry[2])
            if page_num >= 1:
                items.append((title, page_num, max(0, lvl - 1)))
    return sanitize_outline_items(items)
