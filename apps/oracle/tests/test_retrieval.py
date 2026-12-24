"""Unit tests for edition-isolated retrieval, hybrid RRF, reranking, and errata alerts."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

from realm_oracle.core.catalog import (
    check_errata,
    get_catalog,
    get_stats,
    get_toc,
    search_tables,
)
from realm_oracle.core.config import db_path_for_edition
from realm_oracle.core.reader import (
    read_pages,
    read_section,
    search_sections,
)
from realm_oracle.core.search import search_chunks


def test_physical_edition_isolation_and_shared_intra_edition_lore(temp_workspace: Path) -> None:
    """Querying 5th searches V5 + W5 together while NEVER returning V20 results."""
    db5 = db_path_for_edition("5th", temp_workspace)
    res = search_chunks(
        "5th",
        "Second Inquisition",
        mode="fts",
        rerank=False,
        limit=10,
        db_path_override=db5,
    )
    systems = {r["system"] for r in res["results"]}
    assert "v5" in systems
    assert "w5" in systems
    assert "v20" not in systems
    assert all(r["edition"] == "5th" for r in res["results"])

    # Verify 20th DB is completely separate.
    db20 = db_path_for_edition("20th", temp_workspace)
    res20 = search_chunks(
        "20th",
        "Willpower",
        mode="fts",
        rerank=False,
        db_path_override=db20,
    )
    assert len(res20["results"]) == 1
    assert res20["results"][0]["system"] == "v20"


def test_system_filter_and_prefer_system_boost(temp_workspace: Path) -> None:
    """``system`` hard-filters; ``prefer_system`` boosts while retaining shared lore."""
    db5 = db_path_for_edition("5th", temp_workspace)
    strict = search_chunks(
        "5th",
        "Second Inquisition",
        system="v5",
        mode="fts",
        rerank=False,
        limit=10,
        db_path_override=db5,
    )
    assert {r["system"] for r in strict["results"]} == {"v5"}

    preferred = search_chunks(
        "5th",
        "Second Inquisition",
        prefer_system="w5",
        mechanics_only=True,
        mode="fts",
        rerank=False,
        limit=10,
        db_path_override=db5,
    )
    assert preferred["results"][0]["system"] == "w5"
    assert any(r["system"] == "v5" for r in preferred["results"])
    assert all(r["book_role"] != "story" for r in preferred["results"])


def test_porter_stemming_and_crash_proof_queries(temp_workspace: Path) -> None:
    """Porter stemming matches 'frenzies' -> 'frenzy', and malformed queries never crash."""
    db5 = db_path_for_edition("5th", temp_workspace)
    res = search_chunks(
        "5th",
        "frenzies",
        system="v5",
        mode="fts",
        rerank=False,
        db_path_override=db5,
    )
    assert len(res["results"]) >= 1

    for bad_q in ("blood-potency", "non-lethal", "AND OR NOT", '"unclosed'):
        out = search_chunks(
            "5th",
            bad_q,
            mode="fts",
            rerank=False,
            db_path_override=db5,
        )
        assert isinstance(out["results"], list)


def test_reranker_and_errata_alert_injection(temp_workspace: Path) -> None:
    """Cross-encoder reranking reorders candidates and V5 Core p.213 raises errata alert."""
    db5 = db_path_for_edition("5th", temp_workspace)

    def _fake_rerank(_query: str, docs: list[str]) -> list[float]:
        # Reward whichever candidate mentions Bite Attack.
        return [5.0 if "Bite Attack" in d else 0.5 for d in docs]

    with patch("realm_oracle.core.search.rerank_documents", side_effect=_fake_rerank):
        res = search_chunks(
            "5th",
            "vampire bite attack",
            system="v5",
            mode="fts",
            rerank=True,
            db_path_override=db5,
        )

    assert "rerank" in res["mode_used"]
    # Errata has higher authority weight (1.35x) than Core (1.25x), so errata ranks first.
    assert res["results"][0]["book_role"] == "errata"
    assert any(r["printed_page"] == 213 for r in res["results"])
    assert any("ERRATA ALERT" in a["message"] for a in res["errata_alerts"])


def test_per_book_sweep_limits_results_per_sourcebook(temp_workspace: Path) -> None:
    """``per_book=1`` returns at most one chunk from each matching sourcebook."""
    db5 = db_path_for_edition("5th", temp_workspace)
    res = search_chunks(
        "5th",
        "Second Inquisition",
        per_book=1,
        mode="fts",
        rerank=False,
        limit=10,
        db_path_override=db5,
    )
    books = [r["book"] for r in res["results"]]
    assert len(books) == len(set(books))


def test_read_section_pagination_and_system_scoped_errata(temp_workspace: Path) -> None:
    """``read_section`` paginates multi-page chapters and attaches V5 errata alerts."""
    db5 = db_path_for_edition("5th", temp_workspace)
    sec = read_section(
        "5th",
        "Core Book",
        "The Blood",
        system="v5",
        max_pages=1,
        page_offset=0,
        db_path_override=db5,
    )
    assert sec is not None
    assert sec["truncated"] is True
    assert sec["continuation_hint"] is not None
    assert len(sec["other_matches"]) >= 0

    sec_p2 = read_section(
        "5th",
        "Core Book",
        "The Blood",
        system="v5",
        max_pages=1,
        page_offset=1,
        db_path_override=db5,
    )
    assert sec_p2 is not None
    assert sec_p2["truncated"] is False
    assert any("ERRATA ALERT" in a["message"] for a in sec_p2["errata_alerts"])

    # W5 Core p.213 must NOT receive V5 errata alerts.
    w5_pg = read_pages("5th", "Corebook", 213, system="w5", db_path_override=db5)
    assert w5_pg is not None
    assert w5_pg["errata_alerts"] == []


def test_tables_sections_errata_toc_catalog_stats(temp_workspace: Path) -> None:
    """All companion reader utilities return clean structured data."""
    db5 = db_path_for_edition("5th", temp_workspace)

    tbls = search_tables("5th", "Blood Potency", system="v5", db_path_override=db5)
    assert len(tbls["tables"]) == 1
    assert "| 1 | Add 1 die | 1 Superficial |" in tbls["tables"][0]["markdown"]

    secs = search_sections("5th", "Rage", system="w5", db_path_override=db5)
    assert len(secs) == 1
    assert secs[0]["start_page"] == 133

    err = check_errata("5th", system="v5", printed_page=213, db_path_override=db5)
    assert len(err) == 1
    assert "Bite Attacks" in err[0]["topic"]

    toc = get_toc("5th", "Core Book", system="v5", db_path_override=db5)
    assert toc is not None
    assert len(toc["sections"]) == 2

    cat = get_catalog("5th", system="v5", db_path_override=db5)
    assert len(cat) == 3

    stats = get_stats("5th", db_path_override=db5)
    assert stats[0]["exists"] is True
    assert stats[0]["books"] == 4


def test_search_tables_authority_ranking_and_mechanics_only(tmp_path: Path) -> None:
    """Core tables outrank story tables with identical keywords; mechanics_only excludes story."""
    import json

    from conftest import make_cached_book_payload

    from realm_oracle.ingest.indexer import reindex_from_cache

    story = make_cached_book_payload(
        edition="5th",
        system="v5",
        book_role="story",
        filename="Fall of London.pdf",
        title="Fall of London",
        sections=[],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 5,
                "printed_label": "5",
                "ocr_used": False,
                "blocks": [
                    {
                        "kind": "table",
                        "caption": "NPC Blood Potency",
                        "text": "| Blood Potency | Surge |\n| --- | --- |\n| 1 | 1 |",
                    }
                ],
            }
        ],
    )
    core = make_cached_book_payload(
        edition="5th",
        system="v5",
        book_role="core",
        filename="Core Book.pdf",
        title="V5 Core Book",
        sections=[],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 216,
                "printed_label": "216",
                "ocr_used": False,
                "blocks": [
                    {
                        "kind": "table",
                        "caption": "Blood Potency",
                        "text": (
                            "| Level | Surge | Mended | Bonus |\n"
                            "| --- | --- | --- | --- |\n"
                            "| 1 | Add 1 die | 1 Superficial | None |\n"
                            "| 2 | Add 1 die | 2 Superficial | Add 1 die |\n"
                            "| 3 | Add 2 dice | 2 Superficial | Add 1 die |"
                        ),
                    }
                ],
            }
        ],
    )
    for payload in (story, core):
        out = (
            tmp_path / ".cache" / "oracle" / "extracted" / "5th" / "v5" / f"{payload['slug']}.json"
        )
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(payload), encoding="utf-8")

    reindex_from_cache(skip_embed=True, refresh_offsets=False, workspace_root=tmp_path)
    db5 = db_path_for_edition("5th", tmp_path)

    ranked = search_tables("5th", "Blood Potency", system="v5", db_path_override=db5)
    assert ranked["tables"][0]["book_role"] == "core"
    assert ranked["tables"][0]["caption"] == "Blood Potency"

    mech = search_tables(
        "5th", "Blood Potency", system="v5", mechanics_only=True, db_path_override=db5
    )
    assert len(mech["tables"]) == 1
    assert all(t["book_role"] != "story" for t in mech["tables"])


def test_read_section_pagination_skips_blank_page_gaps(tmp_path: Path) -> None:
    """Pagination next_offset advances by PDF page span so blank art gaps don't repeat."""
    import json

    from conftest import make_cached_book_payload

    from realm_oracle.ingest.indexer import reindex_from_cache

    book = make_cached_book_payload(
        edition="5th",
        system="v5",
        book_role="core",
        filename="Core Book.pdf",
        title="V5 Core Book",
        sections=[
            {
                "parent_idx": None,
                "title": "Chapter One",
                "breadcrumb": "Chapter One",
                "level": 0,
                "pdf_start_page": 1,
                "pdf_end_page": 4,
                "printed_start_page": 1,
                "printed_end_page": 4,
                "source": "outline",
            }
        ],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 1,
                "printed_label": "1",
                "ocr_used": False,
                "blocks": [{"kind": "text", "text": "Page one text."}],
            },
            # pdf_page 2 is blank art (no blocks emitted).
            {
                "pdf_page": 2,
                "printed_page": 2,
                "printed_label": "2",
                "ocr_used": False,
                "blocks": [],
            },
            {
                "pdf_page": 3,
                "printed_page": 3,
                "printed_label": "3",
                "ocr_used": False,
                "blocks": [{"kind": "text", "text": "Page three text."}],
            },
            {
                "pdf_page": 4,
                "printed_page": 4,
                "printed_label": "4",
                "ocr_used": False,
                "blocks": [{"kind": "text", "text": "Page four text."}],
            },
        ],
    )
    out = tmp_path / ".cache" / "oracle" / "extracted" / "5th" / "v5" / f"{book['slug']}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(book), encoding="utf-8")

    reindex_from_cache(skip_embed=True, refresh_offsets=False, workspace_root=tmp_path)
    db5 = db_path_for_edition("5th", tmp_path)

    p1 = read_section("5th", "Core Book", "Chapter One", max_pages=3, db_path_override=db5)
    assert p1 is not None
    assert p1["truncated"] is True
    assert p1["continuation_hint"] is not None
    assert "page_offset=3" in p1["continuation_hint"]

    p2 = read_section(
        "5th", "Core Book", "Chapter One", max_pages=3, page_offset=3, db_path_override=db5
    )
    assert p2 is not None
    assert p2["shown_start_page"] == 4
    assert "Page three text" not in p2["content"]
    assert "Page four text" in p2["content"]


def test_read_section_fts_fallback_and_table_prefix_merge(temp_workspace: Path) -> None:
    """``read_section`` falls back to stemmed FTS5 and ``search_tables`` merges prefix hits."""
    db5 = db_path_for_edition("5th", temp_workspace)
    # "Frenzies" doesn't match "Frenzy" via LIKE, so sections_fts Porter fallback resolves it.
    sec = read_section(
        "5th",
        "Core Book",
        "Frenzies",
        system="v5",
        db_path_override=db5,
    )
    assert sec is not None
    assert sec["section"] == "Frenzy"

    # Extra token "Chart" makes strict AND miss, so prefix merge still surfaces Blood Potency.
    tbls = search_tables("5th", "Blood Potency Chart", system="v5", limit=3, db_path_override=db5)
    assert len(tbls["tables"]) >= 1
    assert tbls["tables"][0]["caption"] == "Blood Potency"


def test_mechanics_only_excludes_non_rules_sections(tmp_path: Path) -> None:
    """``mechanics_only=True`` skips Character Sheet, TOC, and leaf Index chunks."""
    import json

    from conftest import make_cached_book_payload

    from realm_oracle.ingest.indexer import reindex_from_cache

    book = make_cached_book_payload(
        edition="20th",
        system="w20",
        book_role="core",
        filename="W20 - Core Rulebook.pdf",
        title="W20 Core Rulebook",
        sections=[
            {
                "parent_idx": None,
                "title": "Garou Forms",
                "breadcrumb": "Chapter Six > Garou Forms",
                "level": 1,
                "pdf_start_page": 1,
                "pdf_end_page": 1,
                "printed_start_page": 170,
                "printed_end_page": 170,
                "source": "outline",
            },
            {
                "parent_idx": None,
                "title": "Character Sheet",
                "breadcrumb": "Character Sheet",
                "level": 0,
                "pdf_start_page": 2,
                "pdf_end_page": 2,
                "printed_start_page": 551,
                "printed_end_page": 551,
                "source": "outline",
            },
            {
                "parent_idx": None,
                "title": "Table of Contents",
                "breadcrumb": "Table of Contents",
                "level": 0,
                "pdf_start_page": 3,
                "pdf_end_page": 3,
                "printed_start_page": 6,
                "printed_end_page": 6,
                "source": "outline",
            },
            {
                "parent_idx": None,
                "title": "Index",
                "breadcrumb": "Back Matter > Index",
                "level": 1,
                "pdf_start_page": 4,
                "pdf_end_page": 4,
                "printed_start_page": 560,
                "printed_end_page": 560,
                "source": "outline",
            },
        ],
        pages=[
            {
                "pdf_page": 1,
                "printed_page": 170,
                "printed_label": "170",
                "ocr_used": False,
                "blocks": [
                    {"kind": "text", "text": "Crinos form grants +4 Strength and +3 Stamina."}
                ],
            },
            {
                "pdf_page": 2,
                "printed_page": 551,
                "printed_label": "551",
                "ocr_used": False,
                "blocks": [{"kind": "text", "text": "Crinos form Strength(+4)_____ Stamina_____"}],
            },
            {
                "pdf_page": 3,
                "printed_page": 6,
                "printed_label": "6",
                "ocr_used": False,
                "blocks": [{"kind": "text", "text": "Crinos form modifiers ... 170"}],
            },
            {
                "pdf_page": 4,
                "printed_page": 560,
                "printed_label": "560",
                "ocr_used": False,
                "blocks": [{"kind": "text", "text": "Crinos form, 170, 551"}],
            },
        ],
    )
    out = tmp_path / ".cache" / "oracle" / "extracted" / "20th" / "w20" / f"{book['slug']}.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(book), encoding="utf-8")

    reindex_from_cache(skip_embed=True, refresh_offsets=False, workspace_root=tmp_path)
    db20 = db_path_for_edition("20th", tmp_path)

    mech = search_chunks(
        "20th",
        "Crinos form",
        system="w20",
        mechanics_only=True,
        mode="fts",
        rerank=False,
        limit=10,
        db_path_override=db20,
    )
    assert len(mech["results"]) == 1
    assert mech["results"][0]["printed_page"] == 170

    # Raw page read still accesses Character Sheet pages normally.
    sheet = read_pages("20th", "W20", 551, system="w20", db_path_override=db20)
    assert sheet is not None
    assert "Strength(+4)" in sheet["content"]
