"""Edition-isolated hybrid search (FTS5 + sqlite-vec RRF + cross-encoder reranking)."""

from __future__ import annotations

import logging
import sqlite3
import struct
import time
from pathlib import Path
from typing import Any, Literal, cast

from realm_oracle.core.config import (
    BOOK_ROLE_WEIGHTS,
    PREFER_SYSTEM_BOOST,
    BookRole,
    Edition,
    db_path_for_edition,
    validate_edition_system,
)
from realm_oracle.core.errata import find_errata_alerts
from realm_oracle.core.models import embed_texts, rerank_documents
from realm_oracle.core.schema import has_vec_table, open_edition_db
from realm_oracle.core.text_clean import build_fts_queries

logger = logging.getLogger(__name__)

SearchMode = Literal["hybrid", "fts", "semantic"]

# Standard Reciprocal Rank Fusion smoothing constant.
_RRF_K = 60
_CANDIDATE_POOL = 25
_RERANK_TOP_K = 12


def _pack_f32(vector: list[float]) -> bytes:
    """Serialize a float list into little-endian float32 bytes expected by sqlite-vec."""
    return struct.pack(f"{len(vector)}f", *vector)


def _fts_candidates(
    conn: sqlite3.Connection,
    query: str,
    *,
    system: str | None,
    book: str | None,
    mechanics_only: bool,
    limit: int,
) -> tuple[list[tuple[int, float]], str]:
    """Run weighted Porter-stemmed FTS5 search with strict -> prefix fallback."""
    plan = build_fts_queries(query)
    if not plan.strict_query:
        return [], "empty"

    def _run(fts_expr: str) -> list[tuple[int, float]]:
        clauses = ["chunks_fts MATCH ?"]
        params: list[Any] = [fts_expr]
        if system:
            clauses.append("c.system = ?")
            params.append(system)
        if book:
            clauses.append("(b.filename LIKE ? OR b.relative_path LIKE ? OR b.title LIKE ?)")
            params.extend([f"%{book}%", f"%{book}%", f"%{book}%"])
        if mechanics_only:
            clauses.append("b.book_role NOT IN ('story', 'sheet')")

        # Weight section_breadcrumb (col 0) 5x higher than body prose (col 1).
        sql = f"""
            SELECT c.id, bm25(chunks_fts, 5.0, 1.0) AS rank_score
            FROM chunks_fts
            JOIN chunks c ON c.id = chunks_fts.rowid
            JOIN books b ON b.id = c.book_id
            WHERE {" AND ".join(clauses)}
            ORDER BY rank_score ASC
            LIMIT ?
        """
        params.append(limit)
        try:
            rows = conn.execute(sql, params).fetchall()
            return [(int(r["id"]), float(r["rank_score"])) for r in rows]
        except sqlite3.OperationalError as exc:
            logger.warning("FTS5 query failed cleanly for %r: %s", fts_expr, exc)
            return []

    strict_hits = _run(plan.strict_query)
    if len(strict_hits) >= max(3, min(limit, 5)):
        return strict_hits, "fts_strict"

    prefix_hits = _run(plan.prefix_query)
    if not strict_hits:
        return prefix_hits, "fts_prefix"

    # Merge strict hits first, then novel prefix hits.
    seen = {cid for cid, _ in strict_hits}
    merged = list(strict_hits)
    for cid, score in prefix_hits:
        if cid not in seen:
            merged.append((cid, score))
            seen.add(cid)
            if len(merged) >= limit:
                break
    return merged, "fts_strict+prefix"


def _vec_candidates(
    conn: sqlite3.Connection,
    query: str,
    *,
    system: str | None,
    book: str | None,
    mechanics_only: bool,
    limit: int,
) -> list[tuple[int, float]]:
    """Run cosine KNN vector retrieval against ``chunks_vec`` if populated."""
    if not has_vec_table(conn):
        return []
    count_row = conn.execute("SELECT 1 FROM chunks_vec LIMIT 1").fetchone()
    if count_row is None:
        return []

    # Over-fetch slightly when applying book/role post-filters so enough hits remain.
    fetch_k = limit * 3 if (book or mechanics_only) else limit
    q_vec = _pack_f32(embed_texts([query])[0])

    if system:
        raw_rows = conn.execute(
            """
            SELECT chunk_id, distance
            FROM chunks_vec
            WHERE embedding MATCH ? AND system = ? AND k = ?
            ORDER BY distance ASC
            """,
            (q_vec, system, fetch_k),
        ).fetchall()
    else:
        raw_rows = conn.execute(
            """
            SELECT chunk_id, distance
            FROM chunks_vec
            WHERE embedding MATCH ? AND k = ?
            ORDER BY distance ASC
            """,
            (q_vec, fetch_k),
        ).fetchall()

    if not raw_rows:
        return []
    if not (book or mechanics_only):
        return [(int(r["chunk_id"]), float(r["distance"])) for r in raw_rows[:limit]]

    ids = [int(r["chunk_id"]) for r in raw_rows]
    dist_by_id = {int(r["chunk_id"]): float(r["distance"]) for r in raw_rows}
    placeholders = ", ".join("?" for _ in ids)
    clauses = [f"c.id IN ({placeholders})"]
    params: list[Any] = [*ids]
    if book:
        clauses.append("(b.filename LIKE ? OR b.relative_path LIKE ? OR b.title LIKE ?)")
        params.extend([f"%{book}%", f"%{book}%", f"%{book}%"])
    if mechanics_only:
        clauses.append("b.book_role NOT IN ('story', 'sheet')")

    valid = {
        int(r["id"])
        for r in conn.execute(
            f"""
            SELECT c.id FROM chunks c
            JOIN books b ON b.id = c.book_id
            WHERE {" AND ".join(clauses)}
            """,
            params,
        ).fetchall()
    }
    filtered = [(cid, dist_by_id[cid]) for cid in ids if cid in valid]
    return filtered[:limit]


def _authority_multiplier(
    book_role: str,
    row_system: str,
    prefer_system: str | None,
) -> float:
    """Compute authority prior multiplier combining book role and preferred system."""
    role_weight = float(BOOK_ROLE_WEIGHTS.get(cast(BookRole, book_role), 1.0))
    if prefer_system and row_system == prefer_system:
        return role_weight * PREFER_SYSTEM_BOOST
    return role_weight


def _apply_per_book_limit(
    items: list[dict[str, Any]],
    *,
    per_book: int,
    limit: int,
) -> list[dict[str, Any]]:
    """Keep at most ``per_book`` highest-ranked chunks per sourcebook."""
    counts: dict[str, int] = {}
    selected: list[dict[str, Any]] = []
    for item in items:
        key = str(item["book"])
        seen = counts.get(key, 0)
        if seen >= per_book:
            continue
        counts[key] = seen + 1
        selected.append(item)
        if len(selected) >= limit:
            break
    return selected


def search_chunks(
    edition: Edition,
    query: str,
    *,
    system: str | None = None,
    prefer_system: str | None = None,
    book: str | None = None,
    mechanics_only: bool = False,
    per_book: int | None = None,
    limit: int = 5,
    mode: SearchMode = "hybrid",
    rerank: bool = True,
    db_path_override: Path | None = None,
) -> dict[str, Any]:
    """Search sourcebook chunks within a single physically isolated edition database.

    Stage 1 merges Porter-stemmed FTS5 BM25 hits and ``sqlite-vec`` cosine KNN hits
    via Reciprocal Rank Fusion (``k=60``). Stage 2 optionally reranks the top 12
    candidates with the local cross-encoder (``RERANKER_MODEL``) and multiplies by
    ``book_role`` authority weights and optional ``prefer_system`` boost.

    Args:
        edition: Target rules edition (physically selects ``<edition>.db``).
        query: Search query string.
        system: Optional hard game-line filter inside the edition.
        prefer_system: Optional soft boost keeping shared intra-edition lore visible.
        book: Optional substring matching book filename, title, or relative path.
        mechanics_only: Exclude ``story`` and ``sheet`` books when ``True``.
        per_book: Optional cap on results returned per matching book.
        limit: Maximum number of results to return.
        mode: Retrieval mode (``"hybrid"``, ``"fts"``, or ``"semantic"``).
        rerank: Apply cross-encoder reranking when multiple candidates exist.
        db_path_override: Optional SQLite DB path override for testing.

    Returns:
        Structured result dict with ``mode_used``, ``elapsed_ms``, ``results``,
        and system-scoped ``errata_alerts``.

    Raises:
        FileNotFoundError: If the edition database has not been ingested yet.
        ValueError: If ``system`` or ``prefer_system`` does not belong to ``edition``.
    """
    t0 = time.perf_counter()
    norm_sys = validate_edition_system(edition, system)
    norm_prefer = validate_edition_system(edition, prefer_system)

    db_path = db_path_override or db_path_for_edition(edition)
    if not db_path.exists():
        raise FileNotFoundError(
            f"Edition database not found: {db_path}. Run `oracle ingest --edition {edition}` first."
        )

    need_vec = mode in ("hybrid", "semantic")
    conn, vec_loaded = open_edition_db(db_path, load_vec=need_vec, read_only=True)
    try:
        pool_size = max(_CANDIDATE_POOL, limit * 3)
        fts_hits: list[tuple[int, float]] = []
        fts_detail = "skipped"
        vec_hits: list[tuple[int, float]] = []

        if mode in ("hybrid", "fts"):
            fts_hits, fts_detail = _fts_candidates(
                conn,
                query,
                system=norm_sys,
                book=book,
                mechanics_only=mechanics_only,
                limit=pool_size,
            )

        if need_vec and vec_loaded:
            try:
                vec_hits = _vec_candidates(
                    conn,
                    query,
                    system=norm_sys,
                    book=book,
                    mechanics_only=mechanics_only,
                    limit=pool_size,
                )
            except Exception as exc:
                logger.warning("Vector search unavailable; using FTS fallback: %s", exc)
                vec_hits = []

        # Combine rankings using Reciprocal Rank Fusion (scores from BM25 & cosine aren't additive).
        rrf_scores: dict[int, float] = {}
        for rank, (cid, _) in enumerate(fts_hits, start=1):
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (_RRF_K + rank)
        for rank, (cid, _) in enumerate(vec_hits, start=1):
            rrf_scores[cid] = rrf_scores.get(cid, 0.0) + 1.0 / (_RRF_K + rank)

        if fts_hits and vec_hits:
            mode_used = f"hybrid({fts_detail}+vec)"
        elif vec_hits:
            mode_used = "semantic"
        elif fts_hits:
            mode_used = fts_detail if mode == "fts" else f"fts_fallback({fts_detail})"
        else:
            return {
                "edition": edition,
                "system_filter": norm_sys,
                "prefer_system": norm_prefer,
                "mode_used": "empty",
                "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
                "errata_alerts": [],
                "results": [],
            }

        top_ids = sorted(rrf_scores, key=lambda cid: rrf_scores[cid], reverse=True)[:pool_size]
        placeholders = ", ".join("?" for _ in top_ids)
        rows = conn.execute(
            f"""
            SELECT
                c.id, c.system, c.pdf_page, c.printed_page, c.section_breadcrumb,
                c.content, c.has_table,
                b.filename, b.relative_path, b.title, b.book_role, b.edition
            FROM chunks c
            JOIN books b ON b.id = c.book_id
            WHERE c.id IN ({placeholders})
            """,
            top_ids,
        ).fetchall()
        row_by_id = {int(r["id"]): r for r in rows}
        candidates = [row_by_id[cid] for cid in top_ids if cid in row_by_id]

        def _to_result(row: Any, base_score: float) -> dict[str, Any]:
            mult = _authority_multiplier(str(row["book_role"]), str(row["system"]), norm_prefer)
            # Cross-encoder logits can be negative; scale positively around relevance ordering.
            final_score = base_score * mult if base_score >= 0 else base_score / mult
            cite_page = row["printed_page"] if row["printed_page"] is not None else row["pdf_page"]
            return {
                "chunk_id": int(row["id"]),
                "edition": str(row["edition"]),
                "system": str(row["system"]),
                "book": str(row["filename"]),
                "path": str(row["relative_path"]),
                "title": str(row["title"]),
                "book_role": str(row["book_role"]),
                "pdf_page": int(row["pdf_page"]),
                "printed_page": row["printed_page"],
                "section": str(row["section_breadcrumb"]) or "N/A",
                "has_table": bool(row["has_table"]),
                "citation": f"[{row['title']}, p. {cite_page}]",
                "score": round(final_score, 4),
                "content": str(row["content"]),
            }

        reranked = False
        scored_items: list[dict[str, Any]]
        if rerank and len(candidates) > 1:
            rerank_head = candidates[:_RERANK_TOP_K]
            rerank_tail = candidates[_RERANK_TOP_K:]
            try:
                docs = [f"{r['section_breadcrumb']}\n{r['content']}" for r in rerank_head]
                head_scores = rerank_documents(query, docs)
                reranked = True
                scored_head = [
                    _to_result(row, base_score)
                    for row, base_score in zip(rerank_head, head_scores, strict=True)
                ]
                scored_head.sort(key=lambda item: float(item["score"]), reverse=True)
                # Keep un-reranked tail below the reranked head in authority-adjusted RRF order.
                scored_tail = [_to_result(row, rrf_scores[int(row["id"])]) for row in rerank_tail]
                scored_tail.sort(key=lambda item: float(item["score"]), reverse=True)
                scored_items = scored_head + scored_tail
            except Exception as exc:
                logger.warning("Cross-encoder reranker unavailable; using RRF order: %s", exc)
                scored_items = [_to_result(row, rrf_scores[int(row["id"])]) for row in candidates]
                scored_items.sort(key=lambda item: float(item["score"]), reverse=True)
        else:
            scored_items = [_to_result(row, rrf_scores[int(row["id"])]) for row in candidates]
            scored_items.sort(key=lambda item: float(item["score"]), reverse=True)
        if per_book and per_book > 0:
            results = _apply_per_book_limit(scored_items, per_book=per_book, limit=limit)
        else:
            results = scored_items[:limit]

        # Collect system-scoped errata alerts for all returned pages & query tokens.
        pages_by_sys: dict[str, list[int]] = {}
        for item in results:
            if item["printed_page"] is not None:
                pages_by_sys.setdefault(str(item["system"]), []).append(int(item["printed_page"]))

        all_alerts: list[dict[str, Any]] = []
        seen_alert_msgs: set[str] = set()
        alert_systems = [norm_sys] if norm_sys else sorted(pages_by_sys.keys())
        for alert_sys in alert_systems:
            for alert in find_errata_alerts(
                conn,
                alert_sys,
                printed_pages=pages_by_sys.get(alert_sys),
                query=query,
                limit=3,
            ):
                if alert["message"] not in seen_alert_msgs:
                    seen_alert_msgs.add(alert["message"])
                    all_alerts.append(alert)

        if reranked:
            mode_used = f"{mode_used}+rerank"

        return {
            "edition": edition,
            "system_filter": norm_sys,
            "prefer_system": norm_prefer,
            "mode_used": mode_used,
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
            "errata_alerts": all_alerts,
            "results": results,
        }
    finally:
        conn.close()
