"""Live golden TTRPG accuracy & latency benchmark (run after GPU ingestion).

Execute manually via:
    pnpm --filter @realm/oracle test:eval
"""

from __future__ import annotations

import pytest

from realm_oracle.core.catalog import check_errata, search_tables
from realm_oracle.core.reader import read_pages, read_section
from realm_oracle.core.search import search_chunks


@pytest.mark.eval
def test_v5_blood_potency_table_intact_and_errata_alert() -> None:
    """V5 Blood Potency table ranks Core/Companion #1 unfiltered and alerts on updates."""
    tbls = search_tables("5th", "Blood Potency", system="v5")
    assert len(tbls["tables"]) >= 1
    assert tbls["tables"][0]["book_role"] in ("core", "players_guide")
    assert "blood potency" in tbls["tables"][0]["caption"].lower()
    md = tbls["tables"][0]["markdown"]
    for level in range(1, 11):
        assert f"| {level} |" in md
    assert any("ERRATA ALERT" in a["message"] for a in tbls["errata_alerts"])
    assert any(
        a["errata_filename"] == "Companion.pdf" and a["errata_page"] == 63
        for a in tbls["errata_alerts"]
    )


@pytest.mark.eval
def test_v5_bite_attack_triggers_core_errata_alert() -> None:
    """Reading V5 Core p. 213 must surface Core Errata V5 2.0 alert."""
    pg = read_pages("5th", "Core Book", 213, system="v5", page_type="printed")
    assert pg is not None
    assert any("ERRATA ALERT" in a["message"] for a in pg["errata_alerts"])


@pytest.mark.eval
def test_w5_rage_checks_printed_page_133_and_chapter_span() -> None:
    """W5 Rage Checks resolves to printed p. 133 and Chapter Five spans multiple pages."""
    pg = read_pages("5th", "Corebook", 133, system="w5", page_type="printed")
    assert pg is not None
    assert "rage check" in pg["content"].lower()

    sec = read_section("5th", "Corebook", "Chapter Five: Rules", system="w5", max_pages=5)
    assert sec is not None
    assert sec["end_page"] > sec["start_page"] + 10


@pytest.mark.eval
def test_v5_obfuscate_dehyphenated_terms_searchable() -> None:
    """De-hyphenated words in Ghost in the Machine (Obfuscate L3) are searchable."""
    res = search_chunks("5th", "electronic identify automated", system="v5", limit=5)
    assert any("ghost in the machine" in r["content"].lower() for r in res["results"])


@pytest.mark.eval
def test_conceptual_hybrid_search_mending_damage() -> None:
    """Hybrid + reranker maps 'heal aggravated damage' to V5 mending rules."""
    res = search_chunks(
        "5th",
        "how do vampires heal aggravated damage",
        system="v5",
        mechanics_only=True,
        limit=3,
    )
    assert len(res["results"]) >= 1
    assert "aggravated" in res["results"][0]["content"].lower()


@pytest.mark.eval
def test_shared_5th_lore_and_zero_fts_crashes() -> None:
    """5th edition queries stay isolated to 5th and adversarial inputs never crash."""
    shared = search_chunks("5th", "Second Inquisition", prefer_system="v5", limit=10)
    assert all(r["edition"] == "5th" for r in shared["results"])
    # Second call measures warm hybrid+rerank latency (after ONNX model load).
    warm = search_chunks("5th", "Second Inquisition", prefer_system="v5", limit=10)
    assert warm["elapsed_ms"] < 600

    for bad_q in ("blood-potency", "non-lethal", "AND OR NOT", '"unclosed'):
        out = search_chunks("5th", bad_q, mode="fts", rerank=False)
        assert isinstance(out["results"], list)


@pytest.mark.eval
def test_w5_read_section_fts_fallback() -> None:
    """``read_section`` resolves 'Rage Checks' via Porter-stemmed FTS5 fallback."""
    sec = read_section("5th", "Corebook", "Rage Checks", system="w5", max_pages=2)
    assert sec is not None
    assert "rage" in sec["section"].lower()


@pytest.mark.eval
def test_20th_core_mechanics_and_tables() -> None:
    """20th edition core tables and mechanics resolve cleanly across V20, W20, and M20."""
    gen_tbl = search_tables("20th", "Generation Blood Pool", system="v20", mechanics_only=True)
    assert len(gen_tbl["tables"]) >= 1
    assert gen_tbl["tables"][0]["book_role"] == "core"

    xp_exact = search_tables("20th", "Experience Costs", system="v20", mechanics_only=True)
    assert len(xp_exact["tables"]) >= 1
    assert xp_exact["tables"][0]["book_role"] == "core"

    xp_broad = search_tables("20th", "Experience Point Costs", system="v20", mechanics_only=True)
    assert any(t["book_role"] == "core" for t in xp_broad["tables"][:3])

    w20 = search_chunks("20th", "Rage spending extra actions", system="w20", mechanics_only=True)
    assert len(w20["results"]) >= 1
    assert "w20 core" in w20["results"][0]["title"].lower()

    w20_forms = search_chunks(
        "20th",
        "Glabro Crinos Hispo Lupus Strength Stamina Manipulation modifiers",
        system="w20",
        mechanics_only=True,
    )
    assert len(w20_forms["results"]) >= 1
    assert all("character sheet" not in r["section"].lower() for r in w20_forms["results"])

    m20 = search_tables("20th", "Magickal Difficulty", system="m20", mechanics_only=True)
    assert len(m20["tables"]) >= 1
    assert "mage 20th" in m20["tables"][0]["title"].lower()
    assert all("table of contents" not in t["section"].lower() for t in m20["tables"])


@pytest.mark.eval
def test_cod_core_mechanics_blood_potency_errata_and_mojibake_free() -> None:
    """CoD edition resolves core rules, VtR Blood Potency #1, errata, and zero mojibake."""
    import sqlite3

    from realm_oracle.core.config import db_path_for_edition

    cod = search_chunks("cod", "Breaking Points integrity", system="cod", mechanics_only=True)
    assert len(cod["results"]) >= 1
    assert cod["results"][0]["book_role"] == "core"

    bp = search_tables("cod", "Blood Potency", system="vtr", mechanics_only=True)
    assert len(bp["tables"]) >= 1
    assert bp["tables"][0]["book_role"] == "core"

    err = check_errata("cod", limit=5)
    assert len(err) >= 5

    # Verify OCR-recovered broken-CMap PDFs are mojibake-free and have exact +2 offsets.
    conn = sqlite3.connect(f"file:{db_path_for_edition('cod').as_posix()}?mode=ro", uri=True)
    try:
        bad = 0
        for (txt,) in conn.execute("SELECT content_md FROM pages").fetchall():
            if len(txt) < 80:
                continue
            hi = sum(1 for ch in txt if 0x00C0 <= ord(ch) <= 0x00FF)
            if hi / len(txt) > 0.20:
                bad += 1
        assert bad == 0, f"Found {bad} mojibake pages in cod.db"
        for fname in ("World of Darkness - Antagonists.pdf", "Vampire the Requiem - VII.pdf"):
            row = conn.execute(
                "SELECT page_offset FROM books WHERE filename = ?", (fname,)
            ).fetchone()
            assert row is not None and int(row[0]) == 2, f"Expected offset 2 for {fname}, got {row}"
    finally:
        conn.close()
