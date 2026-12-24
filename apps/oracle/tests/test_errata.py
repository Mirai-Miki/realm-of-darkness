"""Unit tests for errata parsing and strict system-scoped alert resolution."""

from __future__ import annotations

from pathlib import Path

from realm_oracle.core.config import db_path_for_edition
from realm_oracle.core.errata import extract_errata_links, find_errata_alerts
from realm_oracle.core.schema import open_edition_db


def test_extract_errata_links_parses_page_refs_and_companion_updates() -> None:
    """Extracts inline/Markdown-prefixed '(p. NNN)' refs and multi-line Companion updates."""
    errata_pages = [
        (
            2,
            2,
            "",
            "# Bite Attacks (p. 213):\nUpdated section: Deals exactly 2 Aggravated damage.\n"
            "## Mawla (p. 192):\nUpdated retainer wording.",
        )
    ]
    links = extract_errata_links("v5", "errata", errata_pages)
    assert any(
        lnk.target_printed_page == 213 and lnk.target_topic == "Bite Attacks" for lnk in links
    )
    assert any(lnk.target_printed_page == 192 and lnk.target_topic == "Mawla" for lnk in links)

    companion_pages = [
        (
            61,
            61,
            "",
            "# Part IV:\n\nerrata and\n\nrules update\n\n"
            "Updated blood\n\npotency table and messy\n\ncritical guidance plus compulsion.",
        )
    ]
    comp_links = extract_errata_links("v5", "players_guide", companion_pages)
    assert any(
        lnk.target_topic == "Blood Potency" and lnk.target_printed_page == 216 for lnk in comp_links
    )
    assert any(
        lnk.target_topic == "Messy Critical" and lnk.target_printed_page == 207
        for lnk in comp_links
    )
    assert any(
        lnk.target_topic == "Compulsion" and lnk.target_printed_page == 208 for lnk in comp_links
    )


def test_extract_errata_links_parses_page_prefix_format() -> None:
    """Parses CoD / classic White Wolf 'Page NNN: ...' errata entries."""
    cod_pages = [
        (
            3,
            3,
            "Armory Errata",
            "Page 208: The EOD Merit should be 2 dots, not 4.\n"
            "Pages 91-92: The Size traits of the Dart and Sling should be 1/P.",
        )
    ]
    links = extract_errata_links("cod", "errata", cod_pages)
    assert any(lnk.target_printed_page == 208 and "EOD Merit" in lnk.target_topic for lnk in links)
    assert any(lnk.target_printed_page == 91 for lnk in links)
    assert any(lnk.target_printed_page == 92 for lnk in links)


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


def test_extract_errata_skips_known_topic_fallback_on_explicit_errata_pages() -> None:
    """Dedicated errata PDFs mentioning 'Blood Potency' inside other rules don't hit p. 216."""
    errata_pages = [
        (
            2,
            2,
            "",
            "# Diablerie (p. 235):\n"
            "Roll Humanity + Blood Potency vs. victim's Resolve + Blood Potency.",
        )
    ]
    links = extract_errata_links("v5", "errata", errata_pages)
    assert any(lnk.target_printed_page == 235 and lnk.target_topic == "Diablerie" for lnk in links)
    assert not any(lnk.target_printed_page == 216 for lnk in links)


def test_find_errata_alerts_prioritizes_exact_page_and_deduplicates_companion(
    tmp_path: Path,
) -> None:
    """Blood Potency alert returns Companion p. 63, dedups p. 61, and drops Blood Bond p. 58."""
    import sqlite3

    from realm_oracle.core.schema import init_schema

    db_path = tmp_path / "5th_errata.db"
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    init_schema(conn, enable_vec=False)
    try:
        err_id = int(
            conn.execute(
                """
                INSERT INTO books (
                    relative_path, filename, sha256, edition, system, book_role, title,
                    page_count, page_offset, extractor_engine, extractor_version,
                    mtime, file_size, indexed_at
                ) VALUES ('5th/v5/err.pdf', 'Core Errata V5 2.0.pdf', 'a', '5th', 'v5',
                          'errata', 'Core Errata V5 2.0', 6, 0, 'docling', '2.0', 0, 1, 'now')
                """
            ).lastrowid
            or 0
        )
        comp_id = int(
            conn.execute(
                """
                INSERT INTO books (
                    relative_path, filename, sha256, edition, system, book_role, title,
                    page_count, page_offset, extractor_engine, extractor_version,
                    mtime, file_size, indexed_at
                ) VALUES ('5th/v5/comp.pdf', 'Companion.pdf', 'b', '5th', 'v5',
                          'players_guide', 'Companion', 65, 0, 'docling', '2.0', 0, 1, 'now')
                """
            ).lastrowid
            or 0
        )
        conn.executemany(
            """
            INSERT INTO errata_links (
                system, errata_book_id, errata_pdf_page, errata_printed_page,
                target_book_role, target_printed_page, target_topic, excerpt
            ) VALUES (?, ?, ?, ?, 'core', ?, ?, ?)
            """,
            [
                ("v5", err_id, 1, 1, 58, "Blood Bond", "Blood Bond update."),
                ("v5", comp_id, 61, 61, 216, "Blood Potency", "Commentary on Blood Potency."),
                ("v5", comp_id, 63, 63, 216, "Blood Potency", "Updated Blood Potency table."),
                ("v5", comp_id, 63, 63, 216, "Blood Surge", "Updated Blood Surge column."),
            ],
        )
        conn.commit()

        alerts = find_errata_alerts(conn, "v5", printed_pages=[216], query="Blood Potency", limit=3)
        assert len(alerts) == 1
        assert alerts[0]["errata_filename"] == "Companion.pdf"
        assert alerts[0]["errata_page"] == 63
        assert alerts[0]["topic"] == "Blood Potency"
        assert all(a["topic"] != "Blood Bond" for a in alerts)
    finally:
        conn.close()
