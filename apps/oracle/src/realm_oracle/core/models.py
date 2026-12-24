"""Lazy thread-safe embedding and reranking model singletons.

Query paths use lightweight ``fastembed`` ONNX on CPU (0 MB GPU VRAM held idle).
Bulk ingestion can opt into ``prefer_gpu=True`` to run ``BAAI/bge-base-en-v1.5``
with PyTorch CUDA FP16 on the GPU without conflicting with CPU ``onnxruntime``.
"""

from __future__ import annotations

import logging
import os
import threading
from collections.abc import Sequence
from typing import Any, cast

from realm_oracle.core.config import EMBEDDING_MODEL, RERANKER_MODEL

# Avoid noisy Windows symlink fallback warnings from huggingface_hub.
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

logger = logging.getLogger(__name__)

_MODEL_LOCK = threading.Lock()
# Cap ONNX threads to avoid hybrid P+E core contention in onnxruntime (6x faster rerank).
_ONNX_THREADS = min(8, os.cpu_count() or 4)
_EMBEDDER: Any | None = None
_RERANKER: Any | None = None
_TORCH_TOKENIZER: Any | None = None
_TORCH_MODEL: Any | None = None


def get_embedder() -> Any:
    """Return the shared ``fastembed.TextEmbedding`` singleton (CPU ONNX).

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
            _EMBEDDER = TextEmbedding(model_name=EMBEDDING_MODEL, threads=_ONNX_THREADS)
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
            _RERANKER = TextCrossEncoder(model_name=RERANKER_MODEL, threads=_ONNX_THREADS)
    return _RERANKER


def _get_torch_embedder() -> tuple[Any, Any]:
    """Lazily load ``BAAI/bge-base-en-v1.5`` on CUDA FP16 for high-speed bulk ingest."""
    global _TORCH_TOKENIZER, _TORCH_MODEL
    if _TORCH_TOKENIZER is not None and _TORCH_MODEL is not None:
        return _TORCH_TOKENIZER, _TORCH_MODEL

    with _MODEL_LOCK:
        if _TORCH_TOKENIZER is None or _TORCH_MODEL is None:
            import torch
            from transformers import AutoModel, AutoTokenizer

            logger.info("Loading PyTorch CUDA embedding model: %s", EMBEDDING_MODEL)
            tokenizer = AutoTokenizer.from_pretrained(EMBEDDING_MODEL)
            model = AutoModel.from_pretrained(EMBEDDING_MODEL, dtype=torch.float16)
            model.to("cuda").eval()
            _TORCH_TOKENIZER = tokenizer
            _TORCH_MODEL = model
    return _TORCH_TOKENIZER, _TORCH_MODEL


def _embed_texts_torch_cuda(texts: Sequence[str], *, batch_size: int) -> list[list[float]]:
    """Compute CLS-pooled, L2-normalized BGE embeddings on CUDA (matches fastembed)."""
    import torch
    import torch.nn.functional as fn

    tokenizer, model = _get_torch_embedder()
    all_vectors: list[list[float]] = []

    amp_mod: Any = cast(Any, torch.amp)
    with torch.inference_mode(), amp_mod.autocast("cuda", dtype=torch.float16):
        for start in range(0, len(texts), batch_size):
            batch = list(texts[start : start + batch_size])
            encoded = tokenizer(
                batch,
                padding=True,
                truncation=True,
                max_length=512,
                return_tensors="pt",
            ).to("cuda")
            outputs = model(**encoded)
            # BGE models use CLS token pooling + L2 normalization for cosine similarity.
            cls_emb = outputs.last_hidden_state[:, 0]
            normalized = fn.normalize(cls_emb.float(), p=2, dim=1)
            all_vectors.extend(normalized.cpu().tolist())
    return all_vectors


def embed_texts(
    texts: Sequence[str],
    *,
    batch_size: int = 32,
    prefer_gpu: bool = False,
) -> list[list[float]]:
    """Compute normalized dense embeddings for a sequence of texts.

    Args:
        texts: Texts to embed.
        batch_size: Number of strings passed per inference batch.
        prefer_gpu: Use PyTorch CUDA FP16 when available (ideal for bulk ingestion).

    Returns:
        List of 768-dimensional float vectors preserving input order.
    """
    if not texts:
        return []

    if prefer_gpu:
        try:
            import torch

            if torch.cuda.is_available():
                return _embed_texts_torch_cuda(texts, batch_size=batch_size)
        except Exception as exc:
            logger.warning("CUDA embedding unavailable; falling back to ONNX CPU: %s", exc)

    embedder = get_embedder()
    vectors = list(embedder.embed(list(texts), batch_size=batch_size))
    return [vec.tolist() if hasattr(vec, "tolist") else list(vec) for vec in vectors]


def release_gpu_models() -> None:
    """Release cached PyTorch CUDA embedding weights and clear CUDA allocator pools."""
    global _TORCH_TOKENIZER, _TORCH_MODEL
    with _MODEL_LOCK:
        _TORCH_TOKENIZER = None
        _TORCH_MODEL = None
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass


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
