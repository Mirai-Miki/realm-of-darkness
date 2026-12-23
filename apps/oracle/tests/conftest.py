"""Shared pytest fixtures for building synthetic edition databases and PDFs."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pytest

from realm_oracle.core.config import EXTRACTOR_VERSION
from realm_oracle.ingest.indexer import reindex_from_cache


def make_cached_book_payload(
    *,
    edition: str,
    system: str,
    book_role: str,
    filename: str,
    title: str,
    sections: list[dict[str, Any]],
    pages: list[dict[str, Any]],
    page_offset: int = 0,
    sha256: str = "deadbeef",
) -> dict[str, Any]:
    """Build a canonical Stage-1 JSON extraction payload for fast DB unit tests."""
    return {
        "relative_path": f"{edition}/{system}/{filename}",
        "filename": filename,
        "sha256": sha256,
        "edition": edition,
        "system": system,
        "book_role": book_role,
        "title": title,
        "slug": Path(filename).stem.lower().replace(" ", "-"),
        "page_count": len(pages),
        "page_offset": page_offset,
        "extractor_engine": "docling",
        "extractor_version": EXTRACTOR_VERSION,
        "mtime": 1700000000.0,
        "file_size": 1024,
        "sections": sections,
        "pages": pages,
    }


@pytest.fixture
def temp_workspace(tmp_path: Path) -> Path:
    """Create a temporary workspace root with ``5th`` and ``20th`` cached JSON books."""
    import json

    v5_core = make_cached_book_payload(
        edition="5th",
        system="v5",
        book_role="core",
        filename="Core Book.pdf",
        title="V5 Core Book",
        page_offset=2,
        sections=[
            {
                "parent_idx": None,
                "title": "The Blood",
                "breadcrumb": "The Blood",
                "level": 0,
                "pdf_start_page": 1,
                "pdf_end_page": 2,
                "printed_start_page": 1,
                "printed_end_page": 2,
                "source": "outline",
            },
            {
                "parent_idx": 0,
                "title": "Frenzy",
                "breadcrumb": "The Blood > Frenzy",
                "level": 1,
                "pdf_start_page": 2,
                "pdf_end_page": 2,
                "printed_start_page": 213,
                "printed_end_page": 213,
                "source": "outline",
            },
        ],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 216,
                "printed_label": "216",
                "ocr_used": False,
                "blocks": [
                    {"kind": "heading", "text": "Blood Potency", "level": 2},
                    {
                        "kind": "text",
                        "text": (
                            "Rouse checks fuel vampiric Blood Surge and mending "
                            "Superficial damage. Second Inquisition surveillance "
                            "targets Kindred domains across major cities."
                        ),
                    },
                    {
                        "kind": "table",
                        "caption": "Blood Potency",
                        "text": (
                            "| Blood Potency | Blood Surge | Damage Mended |\n"
                            "| --- | --- | --- |\n"
                            "| 1 | Add 1 die | 1 Superficial |\n"
                            "| 2 | Add 1 die | 2 Superficial |"
                        ),
                    },
                ],
            },
            {
                "pdf_page": 2,
                "printed_page": 213,
                "printed_label": "213",
                "ocr_used": False,
                "blocks": [
                    {"kind": "heading", "text": "Bite Attacks and Frenzy", "level": 2},
                    {
                        "kind": "text",
                        "text": (
                            "Vampires declare a Bite Attack before rolling Brawl. "
                            "A starving vampire resists hunger frenzy with Willpower."
                        ),
                    },
                ],
            },
        ],
    )

    v5_errata = make_cached_book_payload(
        edition="5th",
        system="v5",
        book_role="errata",
        filename="Core Errata V5 2.0.pdf",
        title="Core Errata V5 2.0",
        page_offset=0,
        sections=[],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 1,
                "printed_label": "1",
                "ocr_used": False,
                "blocks": [
                    {
                        "kind": "text",
                        "text": (
                            "Bite Attacks (p. 213):\n"
                            "Updated rule: Bite deals exactly 2 Aggravated damage "
                            "regardless of margin of success."
                        ),
                    }
                ],
            }
        ],
    )

    v5_story = make_cached_book_payload(
        edition="5th",
        system="v5",
        book_role="story",
        filename="Fall of London.pdf",
        title="Fall of London",
        page_offset=0,
        sections=[],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 10,
                "printed_label": "10",
                "ocr_used": False,
                "blocks": [
                    {
                        "kind": "text",
                        "text": (
                            "London chronicle notes mention Second Inquisition "
                            "raids and fictional frenzy scenes."
                        ),
                    }
                ],
            }
        ],
    )

    w5_core = make_cached_book_payload(
        edition="5th",
        system="w5",
        book_role="core",
        filename="Corebook.pdf",
        title="W5 Corebook",
        page_offset=2,
        sections=[
            {
                "parent_idx": None,
                "title": "Chapter Five: Rules",
                "breadcrumb": "Chapter Five: Rules",
                "level": 0,
                "pdf_start_page": 1,
                "pdf_end_page": 2,
                "printed_start_page": 133,
                "printed_end_page": 134,
                "source": "outline",
            },
            {
                "parent_idx": 0,
                "title": "Rage Checks",
                "breadcrumb": "Chapter Five: Rules > Rage Checks",
                "level": 1,
                "pdf_start_page": 1,
                "pdf_end_page": 1,
                "printed_start_page": 133,
                "printed_end_page": 133,
                "source": "outline",
            },
        ],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 133,
                "printed_label": "133",
                "ocr_used": False,
                "blocks": [
                    {"kind": "heading", "text": "Rage Checks", "level": 2},
                    {
                        "kind": "text",
                        "text": (
                            "A Garou rolls 1d10 against Difficulty 6. Failure lowers Rage by 1. "
                            "Shared lore: Second Inquisition monitors werewolf packs too."
                        ),
                    },
                ],
            },
            {
                "pdf_page": 2,
                "printed_page": 213,
                "printed_label": "213",
                "ocr_used": False,
                "blocks": [
                    {
                        "kind": "text",
                        "text": (
                            "Garou combat tactics page 213 with zero connection to V5 Bite Attacks."
                        ),
                    }
                ],
            },
        ],
    )

    v20_core = make_cached_book_payload(
        edition="20th",
        system="v20",
        book_role="core",
        filename="V20 - Core Rulebook.pdf",
        title="V20 Core Rulebook",
        page_offset=8,
        sections=[
            {
                "parent_idx": None,
                "title": "Combat",
                "breadcrumb": "Combat",
                "level": 0,
                "pdf_start_page": 1,
                "pdf_end_page": 1,
                "printed_start_page": 272,
                "printed_end_page": 272,
                "source": "outline",
            }
        ],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 272,
                "printed_label": "272",
                "ocr_used": False,
                "blocks": [
                    {
                        "kind": "text",
                        "text": (
                            "In V20, 1s cancel successes and Second Inquisition does not exist. "
                            "Spend Willpower for one guaranteed success."
                        ),
                    }
                ],
            }
        ],
    )

    for payload in (v5_core, v5_errata, v5_story, w5_core, v20_core):
        out_path = (
            tmp_path
            / ".cache"
            / "oracle"
            / "extracted"
            / payload["edition"]
            / payload["system"]
            / f"{payload['slug']}.json"
        )
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(payload), encoding="utf-8")

    reindex_from_cache(skip_embed=True, workspace_root=tmp_path)
    return tmp_path
