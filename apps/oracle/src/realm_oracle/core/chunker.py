"""Rule-aware parent-child chunking and contextual embedding formatting."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

from realm_oracle.core.text_clean import (
    clean_heading,
    clean_page_text,
    clean_table_markdown,
    is_running_noise_block,
    merge_cross_block_hyphen,
)

BlockKind = Literal["heading", "text", "list", "table"]

DEFAULT_TARGET_WORDS = 320
DEFAULT_MAX_WORDS = 450
_MAX_BANNER_BLOCK_CHARS = 80
_MAX_BANNER_BLOCKS = 10
# Callout labels shouldn't overwrite the real rule heading used to caption following tables.
_CALLOUT_HEADING_PREFIXES: tuple[str, ...] = (
    "example:",
    "designer's comment:",
    "note:",
    "sidebar:",
    "tip:",
    "warning:",
)
_SHEET_DOT_GRID_RE = re.compile(r"(?:O{5,}|○{5,}|☐{5,})")


def _is_character_sheet_table(caption: str, headers: str, markdown: str) -> bool:
    """Detect embedded fill-in-the-blank or dot-grid character sheet tables."""
    if markdown.count("____") >= 3:
        return True
    return bool(_SHEET_DOT_GRID_RE.search(caption) or _SHEET_DOT_GRID_RE.search(headers))


def _is_non_rules_table(
    caption: str,
    leaf_bc: str,
    section_breadcrumb: str,
    headers: str,
    markdown: str,
) -> bool:
    """Return ``True`` for Index, Table of Contents, or character-sheet tables."""
    caption_lower = caption.lower()
    if caption_lower in ("index", "table of contents", "contents"):
        return True
    if leaf_bc in ("index", "table of contents", "contents"):
        return True
    if "table of contents" in section_breadcrumb.lower() or "table of contents" in caption_lower:
        return True
    return _is_character_sheet_table(caption, headers, markdown)


@dataclass(frozen=True, slots=True)
class ExtractedBlock:
    """Single layout block emitted by Docling or PyMuPDF for a page.

    Attributes:
        kind: Structural block type (``heading``, ``text``, ``list``, or ``table``).
        text: Markdown or plain text body for the block.
        level: Heading depth when ``kind == "heading"`` (1-indexed).
        caption: Optional caption/title associated with a table block.
        headers: Space- or comma-joined column headers for table FTS5 indexing.
    """

    kind: BlockKind
    text: str
    level: int = 2
    caption: str = ""
    headers: str = ""


@dataclass(frozen=True, slots=True)
class ExtractedPage:
    """Structured extraction output for one physical PDF page.

    Attributes:
        pdf_page: 1-indexed PDF page number.
        printed_page: Detected printed book page number, if available.
        printed_label: Native PDF page label string, if available.
        blocks: Ordered layout blocks representing column-correct reading flow.
        ocr_used: ``True`` if selective per-page OCR ran on this page.
    """

    pdf_page: int
    printed_page: int | None
    printed_label: str
    blocks: list[ExtractedBlock] = field(default_factory=list)
    ocr_used: bool = False


@dataclass(frozen=True, slots=True)
class ChunkRecord:
    """Searchable atomic chunk ready for SQLite insertion and embedding.

    Attributes:
        pdf_page: 1-indexed PDF page number.
        printed_page: Printed book page number when known.
        section_breadcrumb: Hierarchical section path for this chunk.
        chunk_index: 0-indexed position within the page.
        content: Cleaned chunk Markdown text.
        has_table: ``True`` if this chunk contains an atomic Markdown table.
    """

    pdf_page: int
    printed_page: int | None
    section_breadcrumb: str
    chunk_index: int
    content: str
    has_table: bool


@dataclass(frozen=True, slots=True)
class TableRecord:
    """Dedicated structured table row for exact tabular lookup.

    Attributes:
        pdf_page: 1-indexed PDF page number.
        printed_page: Printed book page number when known.
        section_breadcrumb: Hierarchical section path.
        caption: Nearest heading or table caption.
        headers: Extracted column header text for weighted search.
        markdown: Intact GitHub-Flavored Markdown table.
    """

    pdf_page: int
    printed_page: int | None
    section_breadcrumb: str
    caption: str
    headers: str
    markdown: str


def _word_count(text: str) -> int:
    """Count whitespace-delimited tokens in a text snippet."""
    return len(text.split())


def _extract_markdown_headers(markdown_table: str) -> str:
    """Parse the first header row of a GFM Markdown table into plain text."""
    for line in markdown_table.splitlines():
        stripped = line.strip()
        if stripped.startswith("|") and stripped.endswith("|"):
            cells = [clean_heading(c) for c in stripped.strip("|").split("|")]
            non_empty = [c for c in cells if c and not re.fullmatch(r"[:\- ]+", c)]
            if non_empty:
                return " | ".join(non_empty)
    return ""


def _split_oversized_text(text: str, max_words: int) -> list[str]:
    """Split a single unusually long prose block along paragraph or sentence boundaries."""
    words = text.split()
    if len(words) <= max_words:
        return [text]

    paragraphs = [p.strip() for p in re.split(r"\n{2,}", text) if p.strip()]
    if len(paragraphs) > 1:
        parts: list[str] = []
        current: list[str] = []
        current_words = 0
        for para in paragraphs:
            wc = _word_count(para)
            if current and current_words + wc > max_words:
                parts.append("\n\n".join(current))
                current = [para]
                current_words = wc
            else:
                current.append(para)
                current_words += wc
        if current:
            parts.append("\n\n".join(current))
        return parts

    # Hard word-window fallback for a single giant unparagraphed block.
    return [" ".join(words[i : i + max_words]) for i in range(0, len(words), max_words)]


def _prepare_page_blocks(blocks: list[ExtractedBlock]) -> list[tuple[ExtractedBlock, str]]:
    """Clean blocks, drop running-header noise, and merge cross-block soft hyphens."""
    prepared: list[tuple[ExtractedBlock, str]] = []
    for block in blocks:
        if block.kind == "table":
            table_md = clean_table_markdown(block.text.strip())
            if table_md:
                prepared.append((block, table_md))
            continue

        cleaned = clean_page_text(block.text)
        if not cleaned or is_running_noise_block(cleaned):
            continue

        # Merge words hyphenated across adjacent Docling TextItem blocks (e.g., "Per-\n\nsuasion").
        if prepared and block.kind == "text" and prepared[-1][0].kind == "text":
            merged = merge_cross_block_hyphen(prepared[-1][1], cleaned)
            if merged is not None:
                merged_prev, remainder = merged
                prepared[-1] = (prepared[-1][0], merged_prev)
                if not remainder:
                    continue
                cleaned = remainder

        prepared.append((block, cleaned))
    return prepared


def chunk_page_blocks(
    page: ExtractedPage,
    section_breadcrumb: str,
    *,
    target_words: int = DEFAULT_TARGET_WORDS,
    max_words: int = DEFAULT_MAX_WORDS,
) -> tuple[str, list[ChunkRecord], list[TableRecord]]:
    """Convert structured blocks for one page into Markdown, chunks, and table records.

    Tables are always emitted intact as standalone atomic chunks so stat blocks,
    Blood Potency matrices, and weapon ratings are never split mid-row.

    Args:
        page: Extracted page containing ordered layout blocks.
        section_breadcrumb: Active section breadcrumb string.
        target_words: Preferred chunk size before flushing on heading boundaries.
        max_words: Soft upper bound for prose chunks.

    Returns:
        Tuple of ``(page_markdown, chunks, tables)``.
    """
    rendered_parts: list[str] = []
    chunks: list[ChunkRecord] = []
    tables: list[TableRecord] = []

    buffer: list[str] = []
    buffer_words = 0
    recent_banner_blocks: list[str] = []
    chunk_idx = 0
    last_heading = clean_heading(section_breadcrumb.split(" > ")[-1]) if section_breadcrumb else ""
    leaf_bc = last_heading.lower()

    def _flush_buffer() -> None:
        nonlocal buffer, buffer_words, chunk_idx
        if not buffer:
            return
        content = "\n\n".join(buffer).strip()
        if content:
            chunks.append(
                ChunkRecord(
                    pdf_page=page.pdf_page,
                    printed_page=page.printed_page,
                    section_breadcrumb=section_breadcrumb,
                    chunk_index=chunk_idx,
                    content=content,
                    has_table=False,
                )
            )
            chunk_idx += 1
        buffer = []
        buffer_words = 0

    for block, cleaned in _prepare_page_blocks(page.blocks):
        if block.kind == "table":
            table_md = cleaned
            # Fold tiny heading-only buffers into the table rather than emitting orphan chunks.
            if buffer and buffer_words <= 15 and all(item.startswith("#") for item in buffer):
                buffer = []
                buffer_words = 0
            else:
                _flush_buffer()
            banner_text = clean_heading(" ".join(recent_banner_blocks))
            recent_banner_blocks.clear()

            raw_caption = clean_heading(block.caption)
            # Paradox renders table headers as dark banner text outside the grid; preserve
            # them in headers/chunks and fall back to them if caption is empty or bare digits.
            caption = (
                raw_caption
                if (raw_caption and not raw_caption.isdigit())
                else (last_heading or banner_text)
            )
            rendered_parts.append(table_md)

            md_headers = _extract_markdown_headers(table_md)
            # Keep Index, TOC, and embedded character-sheet tables readable in pages.content_md
            # without polluting tables_fts or generating giant blank-grid/TOC chunks.
            if _is_non_rules_table(caption, leaf_bc, section_breadcrumb, md_headers, table_md):
                continue

            explicit_headers = clean_heading(block.headers)
            if explicit_headers:
                headers = explicit_headers
            elif banner_text and md_headers and banner_text.lower() not in md_headers.lower():
                headers = f"{banner_text} | {md_headers}"
            else:
                headers = banner_text or md_headers

            tables.append(
                TableRecord(
                    pdf_page=page.pdf_page,
                    printed_page=page.printed_page,
                    section_breadcrumb=section_breadcrumb,
                    caption=caption,
                    headers=headers,
                    markdown=table_md,
                )
            )
            header_lines: list[str] = []
            if caption:
                header_lines.append(f"**{caption}**")
            if banner_text and banner_text.lower() != caption.lower():
                header_lines.append(f"Columns: {banner_text}")
            chunk_content = "\n\n".join([*header_lines, table_md])
            chunks.append(
                ChunkRecord(
                    pdf_page=page.pdf_page,
                    printed_page=page.printed_page,
                    section_breadcrumb=section_breadcrumb,
                    chunk_index=chunk_idx,
                    content=chunk_content,
                    has_table=True,
                )
            )
            chunk_idx += 1
            continue

        if block.kind == "heading":
            recent_banner_blocks.clear()
            heading_text = clean_heading(cleaned.lstrip("#").strip())
            if not heading_text:
                continue
            hashes = "#" * min(max(block.level, 1), 6)
            md_line = f"{hashes} {heading_text}"
            rendered_parts.append(md_line)
            if not heading_text.lower().startswith(_CALLOUT_HEADING_PREFIXES):
                last_heading = heading_text
            # Flush before starting a new sub-rule heading once the chunk has enough context.
            if buffer_words >= max(60, target_words // 3):
                _flush_buffer()
            buffer.append(md_line)
            buffer_words += _word_count(heading_text)
            continue

        # Capture short non-sentence blocks immediately preceding a table (banner headers).
        if len(cleaned) <= _MAX_BANNER_BLOCK_CHARS and not cleaned.endswith((".", "!", "?", ":")):
            recent_banner_blocks.append(cleaned)
            if len(recent_banner_blocks) > _MAX_BANNER_BLOCKS:
                recent_banner_blocks = recent_banner_blocks[-_MAX_BANNER_BLOCKS:]
        else:
            recent_banner_blocks.clear()

        rendered_parts.append(cleaned)
        for piece in _split_oversized_text(cleaned, max_words):
            wc = _word_count(piece)
            if buffer and buffer_words + wc > max_words:
                _flush_buffer()
            buffer.append(piece)
            buffer_words += wc

    _flush_buffer()
    page_md = "\n\n".join(rendered_parts).strip()
    return page_md, chunks, tables


def format_contextual_embedding_text(
    edition: str,
    system: str,
    book_title: str,
    breadcrumb: str,
    printed_page: int | None,
    content: str,
) -> str:
    """Prepend a deterministic provenance header to a chunk before dense embedding.

    Follows Anthropic's Contextual Retrieval pattern without incurring LLM calls
    during ingestion so embeddings distinguish identically named mechanics across books.

    Args:
        edition: Rules edition (``5th``, ``20th``, ``cod``).
        system: Game line ID (e.g., ``v5``, ``w5``).
        book_title: Clean sourcebook title.
        breadcrumb: Hierarchical section path.
        printed_page: Printed book page number, if detected.
        content: Cleaned chunk text.

    Returns:
        Contextualized text ready for embedding.
    """
    page_label = f"p. {printed_page}" if printed_page is not None else "p. ?"
    sec_label = breadcrumb or "General"
    header = f"[{edition}/{system}] {book_title} | {sec_label} | {page_label}"
    return f"{header}\n{content}"
