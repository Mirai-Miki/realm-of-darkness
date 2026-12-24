"""GPU VRAM profiling and PyTorch memory cap helpers for Docling and embedding runs."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class GpuProfile:
    """Dynamically tuned batch sizes scaled to available GPU VRAM.

    Attributes:
        device_name: Detected CUDA device name or ``"cpu"``.
        vram_gb: Total GPU VRAM in GiB (``0.0`` when running on CPU).
        cuda_available: ``True`` when PyTorch CUDA acceleration is usable.
        layout_batch_size: Docling layout model batch size.
        table_batch_size: Docling TableFormer ACCURATE batch size.
        ocr_batch_size: Docling OCR batch size (used only when OCR triggers).
        queue_max_size: Threaded pipeline queue capacity keeping GPU fed.
        page_slice: Pages converted per checkpointed Docling ``convert()`` call.
        embed_batch_size: PyTorch CUDA batch size for Stage-2 chunk embeddings.
    """

    device_name: str
    vram_gb: float
    cuda_available: bool
    layout_batch_size: int
    table_batch_size: int
    ocr_batch_size: int
    queue_max_size: int
    page_slice: int
    embed_batch_size: int
    vram_fraction: float = 0.85


def apply_vram_limit(fraction: float = 0.85) -> float:
    """Cap PyTorch per-process CUDA memory so the OS and other apps keep headroom.

    Args:
        fraction: Target max VRAM fraction (clamped to ``0.25..0.95``).

    Returns:
        The clamped fraction applied (or ``0.0`` if CUDA is unavailable).
    """
    clamped = max(0.25, min(float(fraction), 0.95))
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.set_per_process_memory_fraction(clamped, 0)
            return clamped
    except Exception:
        pass
    return 0.0


def flush_cuda_cache() -> None:
    """Return idle PyTorch CUDA cached blocks to the OS between books."""
    try:
        import torch

        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:
        pass


def detect_gpu_profile(
    vram_gb_override: float | None = None,
    *,
    vram_fraction: float = 0.85,
) -> GpuProfile:
    """Inspect system CUDA VRAM and select balanced high-throughput batch sizes.

    Targets ~80-85% VRAM peak (~14-15 GB on a 16 GB card) so throughput stays high
    while leaving ~1-2 GB free for Windows DWM and desktop apps.

    Args:
        vram_gb_override: Optional VRAM value in GiB for deterministic testing.
        vram_fraction: Max per-process VRAM fraction (clamped to ``0.25..0.95``).

    Returns:
        ``GpuProfile`` scaled to the detected (or overridden) hardware tier.
    """
    clamped_frac = max(0.25, min(float(vram_fraction), 0.95))
    if vram_gb_override is not None:
        vram_gb = max(0.0, float(vram_gb_override))
        cuda_ok = vram_gb > 0.0
        name = f"override-{vram_gb:.1f}gb" if cuda_ok else "cpu"
    else:
        cuda_ok = False
        vram_gb = 0.0
        name = "cpu"
        try:
            import torch

            if torch.cuda.is_available():
                cuda_ok = True
                props = torch.cuda.get_device_properties(0)
                name = str(props.name)
                vram_gb = float(props.total_memory) / (1024**3)
        except Exception:
            cuda_ok = False

    if not cuda_ok:
        return GpuProfile(
            device_name="cpu",
            vram_gb=0.0,
            cuda_available=False,
            layout_batch_size=8,
            table_batch_size=8,
            ocr_batch_size=8,
            queue_max_size=32,
            page_slice=50,
            embed_batch_size=32,
            vram_fraction=0.0,
        )
    if vram_gb >= 20.0:
        return GpuProfile(
            device_name=name,
            vram_gb=round(vram_gb, 1),
            cuda_available=True,
            layout_batch_size=96,
            table_batch_size=48,
            ocr_batch_size=48,
            queue_max_size=192,
            page_slice=120,
            embed_batch_size=256,
            vram_fraction=clamped_frac,
        )
    if vram_gb >= 12.0:
        # RTX 5070 Ti (16 GB) tier: targets ~80-85% VRAM (~14-15 GB total with OS overhead).
        return GpuProfile(
            device_name=name,
            vram_gb=round(vram_gb, 1),
            cuda_available=True,
            layout_batch_size=72,
            table_batch_size=36,
            ocr_batch_size=36,
            queue_max_size=144,
            page_slice=100,
            embed_batch_size=192,
            vram_fraction=clamped_frac,
        )
    if vram_gb >= 8.0:
        return GpuProfile(
            device_name=name,
            vram_gb=round(vram_gb, 1),
            cuda_available=True,
            layout_batch_size=36,
            table_batch_size=18,
            ocr_batch_size=18,
            queue_max_size=72,
            page_slice=75,
            embed_batch_size=128,
            vram_fraction=clamped_frac,
        )
    return GpuProfile(
        device_name=name,
        vram_gb=round(vram_gb, 1),
        cuda_available=True,
        layout_batch_size=16,
        table_batch_size=10,
        ocr_batch_size=10,
        queue_max_size=32,
        page_slice=50,
        embed_batch_size=48,
        vram_fraction=clamped_frac,
    )
