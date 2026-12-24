"""Canonical taxonomy, authority weights, and filesystem path resolution."""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Literal, get_args

Edition = Literal["5th", "20th", "cod"]
SystemId = Literal[
    "v5",
    "w5",
    "h5",
    "v20",
    "w20",
    "m20",
    "c20",
    "wr20",
    "dtf",
    "cod",
    "vtr",
    "wtf",
    "mta",
    "ctl",
    "htv",
]
BookRole = Literal["errata", "core", "players_guide", "screen", "supplement", "story", "sheet"]

EDITIONS: tuple[Edition, ...] = get_args(Edition)
SYSTEM_IDS: tuple[SystemId, ...] = get_args(SystemId)

EDITION_SYSTEMS: dict[Edition, tuple[SystemId, ...]] = {
    "5th": ("v5", "w5", "h5"),
    "20th": ("v20", "w20", "m20", "c20", "wr20", "dtf"),
    "cod": ("cod", "vtr", "wtf", "mta", "ctl", "htv"),
}

SYSTEM_TO_EDITION: dict[SystemId, Edition] = {
    system: edition for edition, systems in EDITION_SYSTEMS.items() for system in systems
}

# Authority multipliers reward canonical rules sources over fiction/chronicle modules.
BOOK_ROLE_WEIGHTS: dict[BookRole, float] = {
    "errata": 1.35,
    "core": 1.25,
    "players_guide": 1.20,
    "screen": 1.05,
    "supplement": 1.00,
    "story": 0.75,
    "sheet": 0.50,
}

EXTRACTOR_VERSION = "2.0.0"
EMBEDDING_MODEL = "BAAI/bge-base-en-v1.5"
EMBEDDING_DIM = 768
RERANKER_MODEL = "Xenova/ms-marco-MiniLM-L-6-v2"
PREFER_SYSTEM_BOOST = 1.15

# Folder-name substrings mapping Chronicles of Darkness directories to canonical IDs.
_COD_FOLDER_MAP: tuple[tuple[str, SystemId], ...] = (
    ("vampire the requiem", "vtr"),
    ("werewolf", "wtf"),
    ("mage", "mta"),
    ("changeling", "ctl"),
    ("hunter", "htv"),
    ("world of darkness", "cod"),
)

_SHEET_KEYWORDS: tuple[str, ...] = (
    "character sheet",
    "ready made characters",
    "interactive",
    "worksheet",
    "summarysheet",
    "summary sheet",
    "notessheet",
    "notes sheet",
    "pcsheet",
    "npcsheet",
    "antagonistsheet",
    "htv1-page",
    "htv2-page",
    "htv4-page",
    "chart",
)

_CORE_EXACT_STEMS: frozenset[str] = frozenset(
    {
        "core book",
        "corebook",
        "core rulebook",
        "h5 core rulebook",
        "chronicles of darkness core rulebook",
        "world of darkness",
        "vampire - the requiem",
        "werewolf - the forsaken",
        "mage - the awakening",
        "changeling - the lost",
        "changeling the lost 2e corebook",
        "hunter - the vigil",
        "demon - the fallen - core",
        "mage 20th anniversary edition",
        "changeling the dreaming 20th anniversary",
    }
)

_STORY_KEYWORDS: tuple[str, ...] = (
    "fall of london",
    "auld sanguine",
    "last dance",
    "let the streets run red",
    "dust to dust",
    "gloria mundi",
    "sas -",
    "tales from",
    "ghost stories",
    "taste of the moon",
    "trails of ash and bone",
    "deepest of wounds",
    "the new kid",
    "cookbook",
    "jyhad diary",
    "quickstart",
    "jumpstart",
)


@dataclass(frozen=True, slots=True)
class BookMetadata:
    """Normalized classification metadata derived from a sourcebook's relative path.

    Attributes:
        edition: Top-level rules edition (``5th``, ``20th``, or ``cod``).
        system: Canonical game line identifier inside the edition.
        book_role: Authority/content classification used for ranking and filtering.
        title: Human-readable title derived from the filename.
        slug: Filesystem-safe stable slug unique within an edition/system pair.
    """

    edition: Edition
    system: SystemId
    book_role: BookRole
    title: str
    slug: str


def resolve_workspace_root() -> Path:
    """Resolve the monorepo root directory.

    Checks ``ORACLE_WORKSPACE_ROOT`` first so MCP launches work regardless of CWD,
    then walks upward from this file looking for ``pnpm-workspace.yaml`` or ``.git``.

    Returns:
        Absolute path to the workspace root directory.
    """
    env_root = os.environ.get("ORACLE_WORKSPACE_ROOT")
    if env_root:
        return Path(env_root).resolve()

    current = Path(__file__).resolve()
    for parent in current.parents:
        if (parent / "pnpm-workspace.yaml").exists() or (parent / ".git").exists():
            return parent
    return Path.cwd().resolve()


def books_root(workspace_root: Path | None = None) -> Path:
    """Return the root directory containing official PDF sourcebooks.

    Args:
        workspace_root: Optional override for the workspace root directory.

    Returns:
        Absolute path to ``notes/books``.
    """
    root = workspace_root or resolve_workspace_root()
    return root / "notes" / "books"


def oracle_cache_root(workspace_root: Path | None = None) -> Path:
    """Return the root cache directory for extracted JSON, SQLite DBs, and PNG renders.

    Args:
        workspace_root: Optional override for the workspace root directory.

    Returns:
        Absolute path to ``.cache/oracle``.
    """
    root = workspace_root or resolve_workspace_root()
    return root / ".cache" / "oracle"


def db_path_for_edition(edition: Edition, workspace_root: Path | None = None) -> Path:
    """Return the physically isolated SQLite database path for an edition.

    Args:
        edition: Target rules edition (``5th``, ``20th``, or ``cod``).
        workspace_root: Optional override for the workspace root directory.

    Returns:
        Path to ``.cache/oracle/db/<edition>.db``.
    """
    return oracle_cache_root(workspace_root) / "db" / f"{edition}.db"


def extracted_cache_path(
    edition: Edition,
    system: SystemId,
    slug: str,
    workspace_root: Path | None = None,
) -> Path:
    """Return the canonical immutable Stage-1 JSON cache path for a book.

    Args:
        edition: Rules edition.
        system: Game line identifier.
        slug: Filesystem-safe book slug.
        workspace_root: Optional override for the workspace root directory.

    Returns:
        Path to ``.cache/oracle/extracted/<edition>/<system>/<slug>.json``.
    """
    return oracle_cache_root(workspace_root) / "extracted" / edition / system / f"{slug}.json"


def render_dir(workspace_root: Path | None = None) -> Path:
    """Return the output directory for on-demand PNG page renders.

    Args:
        workspace_root: Optional override for the workspace root directory.

    Returns:
        Path to ``.cache/oracle/rendered``.
    """
    return oracle_cache_root(workspace_root) / "rendered"


def validate_edition_system(edition: Edition, system: str | None) -> SystemId | None:
    """Validate that an optional game system belongs to the requested edition.

    Args:
        edition: Target rules edition.
        system: Optional game line identifier supplied by caller.

    Returns:
        Normalized ``SystemId`` or ``None`` if omitted.

    Raises:
        ValueError: If ``system`` is unknown or belongs to a different edition.
    """
    if system is None:
        return None
    normalized = system.strip().lower()
    allowed = EDITION_SYSTEMS[edition]
    if normalized not in allowed:
        raise ValueError(
            f"System '{system}' is not valid for edition '{edition}'. "
            f"Allowed systems: {', '.join(allowed)}."
        )
    return normalized


def slugify(text: str) -> str:
    """Convert a relative path or filename stem into a deterministic ASCII slug.

    Args:
        text: Input string to normalize.

    Returns:
        Lowercase hyphenated slug safe for filenames on Windows and POSIX.
    """
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", text.lower()).strip("-")
    return cleaned or "book"


def _detect_edition(parts: list[str], stem_lower: str) -> Edition:
    """Infer the rules edition from directory hierarchy with filename fallback."""
    if parts:
        top = parts[0].lower()
        if top == "5th":
            return "5th"
        if top == "20th":
            return "20th"
        if top == "cod":
            return "cod"

    for sys_id, ed in SYSTEM_TO_EDITION.items():
        if sys_id != "cod" and re.search(rf"\b{re.escape(sys_id)}\b", stem_lower):
            return ed
    raise ValueError(f"Unable to determine edition for sourcebook path: {'/'.join(parts)}")


def _detect_system(edition: Edition, parts: list[str], stem_lower: str) -> SystemId:
    """Infer the canonical game system ID inside a validated edition."""
    allowed = EDITION_SYSTEMS[edition]
    if len(parts) >= 3:
        folder = parts[1].lower()
        if folder in allowed:
            return folder
        if edition == "cod":
            for needle, sys_id in _COD_FOLDER_MAP:
                if needle in folder:
                    return sys_id
            return "cod"

    if edition == "cod":
        return "cod"

    for sys_id in allowed:
        if re.search(rf"\b{re.escape(sys_id)}\b", stem_lower):
            return sys_id

    raise ValueError(
        f"Unable to determine system in edition '{edition}' for path: {'/'.join(parts)}"
    )


def _classify_role(rel_lower: str, stem_lower: str) -> BookRole:
    """Assign an authority/content role used for ranking boosts and default filtering."""
    if any(kw in rel_lower for kw in _SHEET_KEYWORDS):
        return "sheet"
    if "errata" in stem_lower or "rules update" in stem_lower:
        return "errata"
    if "screen" in stem_lower or "quickreference" in stem_lower or "quick reference" in stem_lower:
        return "screen"
    if any(kw in stem_lower for kw in _STORY_KEYWORDS):
        return "story"
    if (
        "players guide" in stem_lower
        or "player's guide" in stem_lower
        or "storytellers guide" in stem_lower
        or "storyteller's guide" in stem_lower
        or "companion" in stem_lower
    ):
        return "players_guide"
    if (
        stem_lower in _CORE_EXACT_STEMS
        or "core rulebook" in stem_lower
        or "corebook" in stem_lower
        or "core book" in stem_lower
        or "20th anniversary" in stem_lower
        or ("dark ages" in stem_lower and "core" in stem_lower)
    ):
        return "core"
    return "supplement"


def detect_metadata(rel_path: Path) -> BookMetadata:
    """Derive canonical edition, system, role, title, and slug from a PDF's relative path.

    Args:
        rel_path: Path relative to ``notes/books/``.

    Returns:
        Populated ``BookMetadata`` dataclass.

    Raises:
        ValueError: If the edition or system cannot be determined cleanly.
    """
    parts = list(rel_path.parts)
    rel_lower = str(rel_path).replace("\\", "/").lower()
    stem = rel_path.stem
    stem_lower = stem.lower()

    edition = _detect_edition(parts, stem_lower)
    system = _detect_system(edition, parts, stem_lower)
    book_role = _classify_role(rel_lower, stem_lower)
    title = re.sub(r"\s+", " ", stem.replace("_", " ").replace("-", " ")).strip()
    slug = slugify(stem)

    return BookMetadata(
        edition=edition,
        system=system,
        book_role=book_role,
        title=title,
        slug=slug,
    )
