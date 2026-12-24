"""PDF metadata extraction, printed-page offsets, OCR gating, and VRAM profiling."""

from __future__ import annotations

import hashlib
import re
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

from realm_oracle.core.text_clean import clean_heading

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
_AUTO_OCR_SPARSE_RATIO = 0.40


@dataclass(frozen=True, slots=True)
class GpuProfile:
    """Dynamically tuned batch sizes scaled to available GPU VRAM.

    Attributes:
        device_name: Detected CUDA device name or ``"cpu"``.
        vram_gb: Total GPU VRAM in GiB (``0.0`` when running on CPU).
        cuda_available: ``True`` when PyTorch CUDA acceleration is usable.
        layout_batch_size: Docling layout model batch size.
        table_batch_size: Docling TableFormer ACCURATE batch size.
        ocr_batch_size: Docling OCR batch size (used only when OCR triggers).
        queue_max_size: Threaded pipeline queue capacity keeping GPU fed.
        page_slice: Pages converted per checkpointed Docling ``convert()`` call.
        embed_batch_size: PyTorch CUDA batch size for Stage-2 chunk embeddings.
    """

    device_name: str
    vram_gb: float
    cuda_available: bool
    layout_batch_size: int
    table_batch_size: int
    ocr_batch_size: int
    queue_max_size: int
    page_slice: int
    embed_batch_size: int
    vram_fraction: float = 0.85


def apply_vram_limit(fraction: float = 0.85) -> float:
    """Cap PyTorch per-process CUDA memory so the OS and other apps keep headroom.

    Args:
        fraction: Target max VRAM fraction (clamped to ``0.25..0.95``).

    Returns:
        The clamped fraction applied (or ``0.0`` if CUDA is unavailable).
    """
    clamped = max(0.25, min(float(fraction), 0.95))
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.set_per_process_memory_fraction(clamped, 0)
            return clamped
    except Exception:
        pass
    return 0.0


def flush_cuda_cache() -> None:
    """Return idle PyTorch CUDA cached blocks to the OS between books."""
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass


def detect_gpu_profile(
    vram_gb_override: float | None = None,
    *,
    vram_fraction: float = 0.85,
) -> GpuProfile:
    """Inspect system CUDA VRAM and select balanced high-throughput batch sizes.

    Targets ~80-85% VRAM peak (~14-15 GB on a 16 GB card) so throughput stays high
    while leaving ~1-2 GB free for Windows DWM and desktop apps.

    Args:
        vram_gb_override: Optional VRAM value in GiB for deterministic testing.
        vram_fraction: Max per-process VRAM fraction (clamped to ``0.25..0.95``).

    Returns:
        ``GpuProfile`` scaled to the detected (or overridden) hardware tier.
    """
    clamped_frac = max(0.25, min(float(vram_fraction), 0.95))
    if vram_gb_override is not None:
        vram_gb = max(0.0, float(vram_gb_override))
        cuda_ok = vram_gb > 0.0
        name = f"override-{vram_gb:.1f}gb" if cuda_ok else "cpu"
    else:
        cuda_ok = False
        vram_gb = 0.0
        name = "cpu"
        try:
            import torch

            if torch.cuda.is_available():
                cuda_ok = True
                props = torch.cuda.get_device_properties(0)
                name = str(props.name)
                vram_gb = float(props.total_memory) / (1024**3)
        except Exception:
            cuda_ok = False

    if not cuda_ok:
        return GpuProfile(
            device_name="cpu",
            vram_gb=0.0,
            cuda_available=False,
            layout_batch_size=8,
            table_batch_size=8,
            ocr_batch_size=8,
            queue_max_size=32,
            page_slice=50,
            embed_batch_size=32,
            vram_fraction=0.0,
        )
    if vram_gb >= 20.0:
        return GpuProfile(
            device_name=name,
            vram_gb=round(vram_gb, 1),
            cuda_available=True,
            layout_batch_size=96,
            table_batch_size=48,
            ocr_batch_size=48,
            queue_max_size=192,
            page_slice=120,
            embed_batch_size=256,
            vram_fraction=clamped_frac,
        )
    if vram_gb >= 12.0:
        # RTX 5070 Ti (16 GB) tier: targets ~80-85% VRAM (~14-15 GB total with OS overhead).
        return GpuProfile(
            device_name=name,
            vram_gb=round(vram_gb, 1),
            cuda_available=True,
            layout_batch_size=72,
            table_batch_size=36,
            ocr_batch_size=36,
            queue_max_size=144,
            page_slice=100,
            embed_batch_size=192,
            vram_fraction=clamped_frac,
        )
    if vram_gb >= 8.0:
        return GpuProfile(
            device_name=name,
            vram_gb=round(vram_gb, 1),
            cuda_available=True,
            layout_batch_size=36,
            table_batch_size=18,
            ocr_batch_size=18,
            queue_max_size=72,
            page_slice=75,
            embed_batch_size=128,
            vram_fraction=clamped_frac,
        )
    return GpuProfile(
        device_name=name,
        vram_gb=round(vram_gb, 1),
        cuda_available=True,
        layout_batch_size=16,
        table_batch_size=10,
        ocr_batch_size=10,
        queue_max_size=32,
        page_slice=50,
        embed_batch_size=48,
        vram_fraction=clamped_frac,
    )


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
    cleaned_items: list[tuple[str, int, int]] = []
    for title, start_page, level in raw_items:
        norm_title = clean_heading(title)
        if not norm_title:
            continue
        clamped_page = max(1, min(int(start_page), max(1, page_count)))
        cleaned_items.append((norm_title, clamped_page, max(0, int(level))))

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
    return items
