"""Unit tests for canonical edition/system metadata and book role classification."""

from __future__ import annotations

from pathlib import Path

import pytest

from realm_oracle.core.config import (
    BOOK_ROLE_WEIGHTS,
    db_path_for_edition,
    detect_metadata,
    validate_edition_system,
)


@pytest.mark.parametrize(
    ("rel", "edition", "system", "role"),
    [
        ("5th/v5/Core Book.pdf", "5th", "v5", "core"),
        ("5th/v5/Core Errata V5 2.0.pdf", "5th", "v5", "errata"),
        ("5th/v5/Players Guide.pdf", "5th", "v5", "players_guide"),
        ("5th/v5/Companion.pdf", "5th", "v5", "players_guide"),
        ("5th/v5/Fall of London.pdf", "5th", "v5", "story"),
        ("5th/w5/Corebook.pdf", "5th", "w5", "core"),
        ("5th/h5/h5 core rulebook.pdf", "5th", "h5", "core"),
        ("20th/v20/V20 - ST Screen.pdf", "20th", "v20", "screen"),
        ("20th/v20/V20 Ready Made Characters.pdf", "20th", "v20", "sheet"),
        ("cod/Vampire the Requiem/Vampire - The Requiem.pdf", "cod", "vtr", "core"),
        ("cod/Werewolf - The Forsaken/Werewolf - The Forsaken.pdf", "cod", "wtf", "core"),
        ("cod/Mage - The Awakening/Mage - The Awakening.pdf", "cod", "mta", "core"),
        ("cod/Changeling/Changeling - The Lost.pdf", "cod", "ctl", "core"),
        ("cod/Hunter - The Vigil/Hunter - The Vigil.pdf", "cod", "htv", "core"),
        ("cod/Hunter - The Vigil/Character Sheets/HtV1-Page.pdf", "cod", "htv", "sheet"),
        ("cod/World of Darkness/World of Darkness.pdf", "cod", "cod", "core"),
        ("cod/Chronicles of Darkness Core Rulebook.pdf", "cod", "cod", "core"),
        (
            "cod/Mage - The Awakening/Mage the Awakening - Character Sheet.pdf",
            "cod",
            "mta",
            "sheet",
        ),
        ("20th/w20/W20 - Cookbook.pdf", "20th", "w20", "story"),
        ("20th/v20/V20 - Becketts Jyhad Diary.pdf", "20th", "v20", "story"),
        ("20th/v20/V20 - Dark Ages Core.pdf", "20th", "v20", "core"),
        ("20th/w20/W20 - Storytellers Guide.pdf", "20th", "w20", "players_guide"),
    ],
)
def test_detect_metadata(rel: str, edition: str, system: str, role: str) -> None:
    """Verify edition, system, and role classification across all 3 editions."""
    meta = detect_metadata(Path(rel))
    assert meta.edition == edition
    assert meta.system == system
    assert meta.book_role == role
    assert meta.slug


def test_validate_edition_system_accepts_valid_and_rejects_cross_edition() -> None:
    """Cross-edition system filters must raise ValueError immediately."""
    assert validate_edition_system("5th", None) is None
    assert validate_edition_system("5th", "V5") == "v5"
    assert validate_edition_system("cod", "vtr") == "vtr"

    with pytest.raises(ValueError, match="not valid for edition '5th'"):
        validate_edition_system("5th", "v20")

    with pytest.raises(ValueError, match="not valid for edition '20th'"):
        validate_edition_system("20th", "v5")


def test_db_path_per_edition_isolation(tmp_path: Path) -> None:
    """Each edition resolves to its own physically isolated SQLite database file."""
    p5 = db_path_for_edition("5th", tmp_path)
    p20 = db_path_for_edition("20th", tmp_path)
    pcod = db_path_for_edition("cod", tmp_path)
    assert p5.name == "5th.db"
    assert p20.name == "20th.db"
    assert pcod.name == "cod.db"
    assert len({p5, p20, pcod}) == 3


def test_authority_weight_ordering() -> None:
    """Errata and core books must outrank supplements and chronicle stories."""
    assert BOOK_ROLE_WEIGHTS["errata"] > BOOK_ROLE_WEIGHTS["core"]
    assert BOOK_ROLE_WEIGHTS["core"] > BOOK_ROLE_WEIGHTS["supplement"]
    assert BOOK_ROLE_WEIGHTS["supplement"] > BOOK_ROLE_WEIGHTS["story"]
