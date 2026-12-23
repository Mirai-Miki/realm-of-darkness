"""Unit tests for MCP tool schemas and CLI argument parsing."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import pytest

from realm_oracle.cli.main import build_parser, main
from realm_oracle.server.mcp_server import mcp


def test_mcp_exposes_expected_tools_with_required_edition() -> None:
    """All Oracle MCP tools must require the ``edition`` argument."""
    tools = asyncio.run(mcp.list_tools())
    names = {t.name for t in tools}
    expected = {
        "oracle_search",
        "oracle_sections",
        "oracle_read_section",
        "oracle_read_pages",
        "oracle_lookup_tables",
        "oracle_check_errata",
        "oracle_render_page",
        "oracle_toc",
        "oracle_catalog",
    }
    assert expected.issubset(names)

    for tool in tools:
        schema = tool.input_schema
        required = schema.get("required", [])
        assert "edition" in required, f"{tool.name} must require 'edition'"
        ed_schema = schema["properties"]["edition"]
        assert set(ed_schema["enum"]) == {"5th", "20th", "cod"}


def test_cli_search_and_stats_json(
    temp_workspace: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """CLI executes edition-isolated search and stats cleanly against temp workspace."""
    monkeypatch.setenv("ORACLE_WORKSPACE_ROOT", str(temp_workspace))
    main(
        [
            "search",
            "Blood Potency",
            "--edition",
            "5th",
            "--system",
            "v5",
            "--mode",
            "fts",
            "--no-rerank",
            "--json",
        ]
    )
    payload = json.loads(capsys.readouterr().out)
    assert payload["edition"] == "5th"
    assert len(payload["results"]) >= 1

    main(["stats", "--edition", "5th"])
    stats = json.loads(capsys.readouterr().out)
    assert stats[0]["books"] == 4


def test_cli_requires_edition_on_query_commands() -> None:
    """CLI parser rejects query commands that omit ``--edition``."""
    parser = build_parser()
    with pytest.raises(SystemExit):
        parser.parse_args(["search", "Rouse Check"])


def test_cli_reindex_serializes_slotted_summary_json(
    temp_workspace: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """CLI ``reindex`` outputs valid JSON for ``@dataclass(slots=True)`` IngestSummary."""
    monkeypatch.setenv("ORACLE_WORKSPACE_ROOT", str(temp_workspace))
    main(["reindex", "--edition", "5th", "--skip-embed", "--no-refresh-offsets"])
    summary = json.loads(capsys.readouterr().out)
    assert summary["indexed_books"] == 4
    assert summary["errors"] == []
