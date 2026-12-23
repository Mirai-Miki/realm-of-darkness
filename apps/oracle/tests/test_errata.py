"""Unit tests for errata parsing and strict system-scoped alert resolution."""

from __future__ import annotations

from pathlib import Path

from realm_oracle.core.config import db_path_for_edition
from realm_oracle.core.errata import extract_errata_links, find_errata_alerts
from realm_oracle.core.schema import open_edition_db


def test_extract_errata_links_parses_page_refs_and_companion_updates() -> None:
    """Extracts both inline '(p. NNN)' refs and known Companion rules updates."""
    errata_pages = [
        (
            2,
            2,
            "",
            "Bite Attacks (p. 213):\nUpdated section: Deals exactly 2 Aggravated damage.",
        )
    ]
    links = extract_errata_links("v5", "errata", errata_pages)
    assert any(
        lnk.target_printed_page == 213 and "Bite Attacks" in lnk.target_topic for lnk in links
    )

    companion_pages = [
        (
            61,
            61,
            "",
            "Part IV: Errata and Rules Update\nUpdated Blood Potency table with new Blood Surge.",
        )
    ]
    comp_links = extract_errata_links("v5", "players_guide", companion_pages)
    assert any(
        lnk.target_topic == "Blood Potency" and lnk.target_printed_page == 216 for lnk in comp_links
    )


def test_errata_alerts_are_strictly_system_scoped(temp_workspace: Path) -> None:
    """V5 Core p. 213 triggers an alert while W5 Core p. 213 must NOT trigger V5 errata."""
    db_path = db_path_for_edition("5th", temp_workspace)
    conn, _ = open_edition_db(db_path, load_vec=False, read_only=True)
    try:
        v5_alerts = find_errata_alerts(conn, "v5", printed_pages=[213])
        assert len(v5_alerts) >= 1
        assert "ERRATA ALERT" in v5_alerts[0]["message"]

        w5_alerts = find_errata_alerts(conn, "w5", printed_pages=[213])
        assert w5_alerts == []
    finally:
        conn.close()
