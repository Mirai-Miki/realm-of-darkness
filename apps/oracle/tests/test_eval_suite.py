"""Live golden TTRPG accuracy & latency benchmark (run after GPU ingestion).

Execute manually via:
    pnpm --filter @realm/oracle test:eval
"""

from __future__ import annotations

import pytest

from realm_oracle.core.catalog import search_tables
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
