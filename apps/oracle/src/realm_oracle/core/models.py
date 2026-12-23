"""Lazy thread-safe ONNX model singletons for dense embeddings and reranking.

This module intentionally avoids importing ``torch`` or ``docling`` so the MCP
query server stays lightweight (~600 MB RAM, 0 MB GPU VRAM idle).
"""

from __future__ import annotations

import logging
import threading
from collections.abc import Sequence
from typing import Any

from realm_oracle.core.config import EMBEDDING_MODEL, RERANKER_MODEL

logger = logging.getLogger(__name__)

_MODEL_LOCK = threading.Lock()
_EMBEDDER: Any | None = None
_RERANKER: Any | None = None


def get_embedder() -> Any:
    """Return the shared ``fastembed.TextEmbedding`` singleton.

    Returns:
        Initialized ``TextEmbedding`` instance for ``EMBEDDING_MODEL``.
    """
    global _EMBEDDER
    if _EMBEDDER is not None:
        return _EMBEDDER

    with _MODEL_LOCK:
        if _EMBEDDER is None:
            from fastembed import TextEmbedding

            logger.info("Loading ONNX embedding model: %s", EMBEDDING_MODEL)
            _EMBEDDER = TextEmbedding(model_name=EMBEDDING_MODEL)
    return _EMBEDDER


def get_reranker() -> Any:
    """Return the shared ``fastembed.rerank.cross_encoder.TextCrossEncoder`` singleton.

    Returns:
        Initialized ``TextCrossEncoder`` instance for ``RERANKER_MODEL``.
    """
    global _RERANKER
    if _RERANKER is not None:
        return _RERANKER

    with _MODEL_LOCK:
        if _RERANKER is None:
            from fastembed.rerank.cross_encoder import TextCrossEncoder

            logger.info("Loading ONNX cross-encoder reranker: %s", RERANKER_MODEL)
            _RERANKER = TextCrossEncoder(model_name=RERANKER_MODEL)
    return _RERANKER


def embed_texts(texts: Sequence[str], *, batch_size: int = 32) -> list[list[float]]:
    """Compute normalized dense embeddings for a sequence of texts.

    Args:
        texts: Texts to embed.
        batch_size: Number of strings passed per ONNX inference batch.

    Returns:
        List of 768-dimensional float vectors preserving input order.
    """
    if not texts:
        return []
    embedder = get_embedder()
    vectors = list(embedder.embed(list(texts), batch_size=batch_size))
    return [vec.tolist() if hasattr(vec, "tolist") else list(vec) for vec in vectors]


def rerank_documents(query: str, documents: Sequence[str]) -> list[float]:
    """Score query-document pairs using the local ONNX cross-encoder reranker.

    Args:
        query: User or AI search query.
        documents: Candidate chunk texts in the order to be scored.

    Returns:
        List of relevance scores aligned 1:1 with ``documents``.
    """
    if not documents:
        return []
    reranker = get_reranker()
    raw_scores = list(reranker.rerank(query, list(documents)))
    # Normalize float iterables and RerankResult objects across fastembed versions.
    scores: list[float] = []
    for item in raw_scores:
        if hasattr(item, "score"):
            scores.append(float(item.score))
        else:
            scores.append(float(item))
    return scores
