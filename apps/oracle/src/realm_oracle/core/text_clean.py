"""TTRPG text normalization, line-wrap de-hyphenation, and safe FTS5 query parsing."""

from __future__ import annotations

import re
from dataclasses import dataclass

# Prefixes that commonly form genuine hyphenated compounds across line breaks
# (e.g., "Thin-\nBlood" or "non-\nlethal") and should keep their hyphen when joined.
_PRESERVED_COMPOUND_PREFIXES: frozenset[str] = frozenset(
    {
        "non",
        "self",
        "anti",
        "multi",
        "semi",
        "quasi",
        "thin",
        "half",
        "one",
        "two",
        "three",
        "four",
        "five",
        "six",
        "seven",
        "eight",
        "nine",
        "ten",
        "cross",
        "all",
        "well",
        "co",
        "ex",
        "single",
        "double",
        "triple",
        "long",
        "short",
        "close",
        "mid",
        "high",
        "low",
    }
)

_FTS_RESERVED_OPERATORS: frozenset[str] = frozenset({"AND", "OR", "NOT", "NEAR"})

_LIGATURES: dict[str, str] = {
    "\ufb00": "ff",
    "\ufb01": "fi",
    "\ufb02": "fl",
    "\ufb03": "ffi",
    "\ufb04": "ffl",
    "\u2002": " ",
    "\u2003": " ",
    "\u2009": " ",
    "\u00a0": " ",
    "\u200b": "",
    "\u00ad": "",
    "\ufffc": "",
    # Verified TTRPG PUA rating dots, tracker boxes, dice bullets, arrows, and checkmarks.
    "\uf0a1": "○",
    "\uf0a8": "☐",
    "\uf06f": "☐",
    "\uf06c": "●",
    "\uf0fc": "✓",
    "\uf06e": "■",
    "\uf0e0": "→",
    "\uf09f": "●",
    "\uf0f1": "",
    "\uf0f2": "",
}

_DEHYPHEN_RE = re.compile(r"([A-Za-z]{2,})([ \t]*)-\s*\r?\n[ \t]*([a-z]{2,})")
_INLINE_DEHYPHEN_RE = re.compile(r"([A-Za-z]{2,})-[ \t]+([a-z]{2,})")
_CROSS_TAIL_RE = re.compile(r"([A-Za-z]{2,})([ \t]*)-$")
_CROSS_HEAD_RE = re.compile(r"^([a-z]{2,})(.*)$", re.DOTALL)
_BROKEN_BULLET_RE = re.compile(r"(?m)^[ \t]*(?:-[ \t]+)?(?:[ƒ■▪●\uf0b7][ \t]+)+")
# Strip C0/C1 control bytes (except \t, \n, \r) and U+FFFD replacement dot leaders.
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x80-\x9f\ufffd]+")
# Decode Symbol/PUA-shifted ASCII runs (e.g. Mage 20th p.250 "\uf04e\uf061\uf06d\uf065" -> "Name").
_PUA_ASCII_RUN_RE = re.compile(r"[\uf020-\uf07e]{3,}")
# Repair kerning spaces after fi/fl/ffi/ffl ligatures ("diffi culty" -> "difficulty").
# Intentionally excludes "ff" so valid phrases like "off the" / "stuff of" are untouched.
_LIGATURE_SPACE_EXCLUDED: frozenset[str] = frozenset({"wifi", "hifi", "scifi", "sufi", "mufti"})
_LIGATURE_SPACE_RE = re.compile(r"(?<![A-Za-z-])([A-Za-z]*(?:ffi|ffl|fi|fl)) ([a-z]{2,})\b")
# Remove per-buyer store watermark lines while keeping legitimate publisher credit URLs.
_WATERMARK_LINE_RE = re.compile(
    r"(?im)^[^\n]*(?:\.pdf-renegadegames\.com|renegadegames\.com-#|"
    r"drivethrurpg\.com[^\n]*order|#a[0-9a-f]{5,})[^\n]*$"
)
# Normalize Paradox empty-dot runs of '¡' without touching Spanish punctuation like '¡Hola!'.
_DOT_RUN_BANG_RE = re.compile(r"¡{2,}|(?<=[●•○])¡|¡(?=[●•○])|(?<=[●•○] )¡|¡(?= [●•○])")
_SPACED_PAGE_NUM_RE = re.compile(r"^\d(?:[ \t]+\d){0,3}$")
_SPACED_CAPS_HDR_RE = re.compile(r"^(?:[A-Z] ){3,}[A-Z](?:\s+[A-Z](?: [A-Z])+)*$")
_QUOTED_PHRASE_RE = re.compile(r'"([^"]+)"')
_TOKEN_RE = re.compile(r"[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*")


@dataclass(frozen=True, slots=True)
class FtsQueryPlan:
    """Sanitized SQLite FTS5 query variants with zero syntax-error risk.

    Attributes:
        strict_query: Exact AND-joined terms and phrases for highest precision.
        prefix_query: Prefix-expanded query used when strict matching under-recalls.
        terms: Normalized searchable tokens extracted from the raw input.
    """

    strict_query: str
    prefix_query: str
    terms: tuple[str, ...]


def _join_hyphen_parts(left: str, pre_space: str, right: str) -> str:
    """Rejoin a hyphenated word split across lines or blocks using shared prefix rules."""
    # Whitespace before the hyphen (like "re -\nalize" in V20/W5) is always a wrap break.
    if pre_space:
        return f"{left}{right}"
    if left.lower() in _PRESERVED_COMPOUND_PREFIXES:
        return f"{left}-{right}"
    return f"{left}{right}"


def dehyphenate(text: str) -> str:
    """Repair soft line-wrap hyphens introduced by narrow TTRPG PDF columns.

    Preserves genuine compound prefixes (e.g., ``non-lethal``, ``self-control``)
    unless there was whitespace before the hyphen (e.g., ``re -\\nalize`` -> ``realize``),
    which indicates PDF kerning broke a single word.

    Args:
        text: Raw extracted text possibly containing line-break hyphens.

    Returns:
        Text with soft word wraps rejoined.
    """
    return _DEHYPHEN_RE.sub(
        lambda m: _join_hyphen_parts(m.group(1), m.group(2), m.group(3)),
        text,
    )


def merge_cross_block_hyphen(prev_text: str, next_text: str) -> tuple[str, str] | None:
    """Repair a hyphenated word split across two consecutive Docling text blocks.

    Args:
        prev_text: Cleaned text of the preceding block.
        next_text: Cleaned text of the immediately following block.

    Returns:
        ``(merged_prev, remainder_next)`` if a split word was joined, or ``None``.
    """
    tail = _CROSS_TAIL_RE.search(prev_text)
    if tail is None:
        return None
    head = _CROSS_HEAD_RE.match(next_text)
    if head is None:
        return None
    joined = _join_hyphen_parts(tail.group(1), tail.group(2), head.group(1))
    return prev_text[: tail.start()] + joined, head.group(2).lstrip()


def is_running_noise_block(text: str) -> bool:
    """Identify standalone running-header or spaced-digit page-number noise blocks.

    Args:
        text: Cleaned block text.

    Returns:
        ``True`` if the block is purely a spaced page number or running header.
    """
    stripped = text.strip()
    if not stripped:
        return True
    return bool(_SPACED_PAGE_NUM_RE.fullmatch(stripped) or _SPACED_CAPS_HDR_RE.fullmatch(stripped))


def dehyphenate_inline(text: str) -> str:
    """Repair inline space-hyphens flattened inside Docling table cells.

    Docling strips newlines when wrapping narrow table cells, yielding tokens such
    as ``"Super- ficial"`` or ``"hu- man"``. Preserves genuine compound prefixes
    (e.g., ``"single- shot"`` -> ``"single-shot"``).

    Args:
        text: Text possibly containing flattened inline wrap hyphens.

    Returns:
        Text with soft inline hyphens rejoined cleanly.
    """

    def _replace(match: re.Match[str]) -> str:
        left, right = match.group(1), match.group(2)
        if left.lower() in _PRESERVED_COMPOUND_PREFIXES:
            return f"{left}-{right}"
        return f"{left}{right}"

    return _INLINE_DEHYPHEN_RE.sub(_replace, text)


def clean_table_markdown(table_md: str) -> str:
    """Normalize glyphs and inline soft-hyphens inside a GFM Markdown table.

    Preserves pipe delimiters and single-newline row boundaries intact.

    Args:
        table_md: Raw Markdown table emitted by Docling or PyMuPDF.

    Returns:
        Cleaned GFM Markdown table.
    """
    return dehyphenate_inline(normalize_glyphs(table_md))


def repair_ligature_spaces(text: str) -> str:
    """Repair kerning spaces inserted after ``fi``/``fl``/``ffi``/``ffl`` ligatures.

    Older White Wolf / Onyx Path PDFs split words like ``"diffi culty"``, ``"fi nd"``,
    and ``"refl exive"``. Excludes ``ff`` words (``"off the"``) and short standalone
    exceptions (``"wifi"``, ``"sufi"``).

    Args:
        text: Text possibly containing ligature-induced spaces.

    Returns:
        Text with split ligature words rejoined.
    """

    def _replace(match: re.Match[str]) -> str:
        left, right = match.group(1), match.group(2)
        if left.lower() in _LIGATURE_SPACE_EXCLUDED:
            return match.group(0)
        return f"{left}{right}"

    return _LIGATURE_SPACE_RE.sub(_replace, text)


def _decode_pua_ascii_run(match: re.Match[str]) -> str:
    """Shift mixed-char PUA runs (U+F020..U+F07E) back to ASCII; keep repeated glyphs."""
    run = match.group(0)
    # Single repeated glyphs (e.g., 10x \uf06f tracker boxes) must fall through to _LIGATURES.
    if len(set(run)) == 1:
        return run
    return "".join(chr(ord(ch) - 0xF000) for ch in run)


def normalize_glyphs(text: str) -> str:
    """Normalize PDF typography artifacts while preserving TTRPG dot ratings.

    Converts ligatures, non-breaking/en spaces, PUA-shifted ASCII runs, ligature-split
    words, and broken private-use bullet glyphs into clean Markdown while keeping dot
    ratings (``•``, ``●`` inline).

    Args:
        text: Raw extracted text.

    Returns:
        Normalized Unicode text.
    """
    out = _WATERMARK_LINE_RE.sub("", text)
    out = _CONTROL_CHARS_RE.sub("", out)
    # Decode multi-char PUA-shifted ASCII words before single-glyph symbol mapping.
    out = _PUA_ASCII_RUN_RE.sub(_decode_pua_ascii_run, out)
    for bad, good in _LIGATURES.items():
        if bad in out:
            out = out.replace(bad, good)
    out = _DOT_RUN_BANG_RE.sub(lambda m: "○" * len(m.group(0)), out)
    # Normalize bullet glyphs only at line starts so inline dot ratings (e.g. ●●●) stay intact.
    out = _BROKEN_BULLET_RE.sub("- ", out)
    out = re.sub(r"[ \t]+", " ", out)
    out = repair_ligature_spaces(out)
    out = re.sub(r"\n{3,}", "\n\n", out)
    return out.strip()


def clean_heading(title: str) -> str:
    """Collapse embedded newlines and redundant whitespace in PDF outline headings.

    Args:
        title: Raw section or bookmark title.

    Returns:
        Single-line cleaned heading text.
    """
    cleaned = title
    for bad, good in _LIGATURES.items():
        if bad in cleaned:
            cleaned = cleaned.replace(bad, good)
    return re.sub(r"\s+", " ", cleaned).strip()


def clean_page_text(text: str) -> str:
    """Run full TTRPG normalization and de-hyphenation on extracted page content.

    Args:
        text: Raw page or block text.

    Returns:
        Cleaned, search-ready text.
    """
    return normalize_glyphs(dehyphenate(text))


def _quote_fts_token(token: str) -> str:
    """Wrap a token in double quotes so FTS5 treats it strictly as a literal."""
    escaped = token.replace('"', "")
    return f'"{escaped}"'


def build_fts_queries(raw_query: str) -> FtsQueryPlan:
    """Parse arbitrary user/AI queries into crash-proof SQLite FTS5 MATCH strings.

    Handles hyphenated words (``blood-potency`` -> ``"blood potency"``), unbalanced
    quotes, punctuation, and reserved FTS5 keywords (``AND``, ``OR``, ``NOT``, ``NEAR``).

    Args:
        raw_query: Free-form query string.

    Returns:
        ``FtsQueryPlan`` containing strict AND query, relaxed prefix query, and terms.
    """
    if not raw_query or not raw_query.strip():
        return FtsQueryPlan(strict_query="", prefix_query="", terms=())

    strict_parts: list[str] = []
    prefix_parts: list[str] = []
    terms: list[str] = []

    # Step 1: Extract balanced quoted phrases verbatim before stripping loose quotes.
    remaining = raw_query
    for match in _QUOTED_PHRASE_RE.finditer(raw_query):
        phrase_tokens = _TOKEN_RE.findall(match.group(1).replace("-", " "))
        if phrase_tokens:
            phrase = " ".join(phrase_tokens)
            strict_parts.append(_quote_fts_token(phrase))
            prefix_parts.append(_quote_fts_token(phrase))
            terms.extend(t.lower() for t in phrase_tokens)
    remaining = _QUOTED_PHRASE_RE.sub(" ", remaining)
    # Remove any stray/unmatched quotation marks so FTS5 never throws unterminated string.
    remaining = remaining.replace('"', " ")

    # Step 2: Tokenize remaining text, splitting hyphenated compounds into phrase literals.
    for raw_tok in _TOKEN_RE.findall(remaining):
        if "-" in raw_tok:
            sub_tokens = [p for p in raw_tok.split("-") if p]
            if sub_tokens:
                phrase = " ".join(sub_tokens)
                strict_parts.append(_quote_fts_token(phrase))
                last = sub_tokens[-1]
                if len(last) >= 3:
                    prefix_parts.append(_quote_fts_token(phrase))
                else:
                    prefix_parts.append(_quote_fts_token(phrase))
                terms.extend(p.lower() for p in sub_tokens)
            continue

        upper = raw_tok.upper()
        if upper in _FTS_RESERVED_OPERATORS:
            # Drop bare boolean keywords only if they're meaningless; quote them as literals
            # so queries like "AND OR NOT" never crash FTS5.
            quoted = _quote_fts_token(raw_tok.lower())
            strict_parts.append(quoted)
            prefix_parts.append(quoted)
            terms.append(raw_tok.lower())
            continue

        lower = raw_tok.lower()
        strict_parts.append(_quote_fts_token(lower))
        if len(lower) >= 3 and lower.isalnum():
            prefix_parts.append(f"{lower}*")
        else:
            prefix_parts.append(_quote_fts_token(lower))
        terms.append(lower)

    if not strict_parts:
        return FtsQueryPlan(strict_query="", prefix_query="", terms=())

    return FtsQueryPlan(
        strict_query=" ".join(strict_parts),
        prefix_query=" OR ".join(prefix_parts),
        terms=tuple(dict.fromkeys(terms)),
    )
