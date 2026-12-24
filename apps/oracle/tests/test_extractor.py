"""Unit tests for printed page offsets, hierarchical outlines, and PyMuPDF extraction."""

from __future__ import annotations

from pathlib import Path

import pymupdf as fitz
from helpers import make_synthetic_pdf

from realm_oracle.core.config import detect_metadata
from realm_oracle.ingest.extractor import (
    build_hierarchical_sections,
    detect_printed_page_offset,
    extract_book_pymupdf,
)
from realm_oracle.ingest.pdf_meta import detect_gpu_profile, should_run_ocr


def test_detect_printed_page_offset_from_margins(tmp_path: Path) -> None:
    """Modal offset detector must recover exact pdf_page - printed_page offset."""
    pdf = make_synthetic_pdf(
        tmp_path / "offset.pdf",
        [f"Body text for page {i}." for i in range(1, 21)],
        page_offset=2,
    )
    doc = fitz.open(str(pdf))
    try:
        offset, labels = detect_printed_page_offset(doc)
    finally:
        doc.close()
    assert offset == 2
    assert labels[0][0] is None
    assert labels[2][0] == 1
    assert labels[19][0] == 18


def test_detect_printed_page_offset_spaced_digits_and_watermarks(tmp_path: Path) -> None:
    """Space-kerned Paradox footers ('2 1 6', '1 0') and watermarks resolve cleanly."""
    pdf_path = tmp_path / "spaced.pdf"
    doc = fitz.open()
    for pdf_num in range(1, 25):
        page = doc.new_page(width=612, height=792)
        printed = pdf_num - 2
        if printed >= 1:
            spaced_num = " ".join(str(printed))
            # Embed a store watermark line in the same footer block and prose digits above.
            footer = f"{spaced_num}\nV5-Sabbat.pdf-renegadegames.com-#a11397-103"
            page.insert_text((280, 760), footer, fontsize=10)
        page.insert_text((72, 745), "See chapter 10 for 20 rules details.", fontsize=9)
    doc.save(str(pdf_path))
    doc.close()

    reopened = fitz.open(str(pdf_path))
    try:
        offset, labels = detect_printed_page_offset(reopened)
    finally:
        reopened.close()

    assert offset == 2
    assert labels[2][0] == 1
    assert labels[11][0] == 10
    assert labels[23][0] == 22


def test_detect_printed_page_offset_spaced_ten_zero_offset(tmp_path: Path) -> None:
    """Space-kerned '1 0' on PDF p. 10 must yield offset 0, not bogus +10."""
    pdf_path = tmp_path / "zero_offset.pdf"
    doc = fitz.open()
    for pdf_num in range(1, 21):
        page = doc.new_page(width=612, height=792)
        page.insert_text((280, 760), " ".join(str(pdf_num)), fontsize=10)
    doc.save(str(pdf_path))
    doc.close()

    reopened = fitz.open(str(pdf_path))
    try:
        offset, labels = detect_printed_page_offset(reopened)
    finally:
        reopened.close()

    assert offset == 0
    assert labels[9][0] == 10
    assert labels[19][0] == 20


def test_detect_printed_page_offset_overrides_bad_page_labels(tmp_path: Path) -> None:
    """Misconfigured PDF /PageLabels (off by 1) yield to strong margin-digit consensus."""
    pdf_path = tmp_path / "bad_labels.pdf"
    doc = fitz.open()
    for pdf_num in range(1, 31):
        page = doc.new_page(width=612, height=792)
        printed = pdf_num - 2
        if printed >= 1:
            page.insert_text((280, 760), " ".join(str(printed)), fontsize=10)
    # Set bogus /PageLabels off by 1 (cover='i', page 2='1', ..., so label_modal=+1).
    doc.set_page_labels(
        [
            {"startpage": 0, "style": "r", "firstpagenum": 1},
            {"startpage": 1, "style": "D", "firstpagenum": 1},
        ]
    )
    doc.save(str(pdf_path))
    doc.close()

    reopened = fitz.open(str(pdf_path))
    try:
        offset, labels = detect_printed_page_offset(reopened)
    finally:
        reopened.close()

    assert offset == 2
    assert labels[9][0] == 8
    assert labels[29][0] == 28


def test_build_hierarchical_sections_fixes_end_pages() -> None:
    """Chapters must span all nested children and the final section must reach page_count."""
    raw = [
        ("Chapter One\nBasics", 3, 0),
        ("Attributes", 4, 1),
        ("Skills", 8, 1),
        ("Chapter Two: Rules", 12, 0),
        ("Rage Checks", 15, 1),
    ]
    sections = build_hierarchical_sections(raw, page_count=20, page_offset=2, source="outline")

    ch1 = sections[0]
    assert ch1["title"] == "Chapter One Basics"
    assert ch1["pdf_start_page"] == 3
    assert ch1["pdf_end_page"] == 11
    assert ch1["printed_start_page"] == 1
    assert ch1["printed_end_page"] == 9

    skills = sections[2]
    assert skills["breadcrumb"] == "Chapter One Basics > Skills"
    assert skills["pdf_end_page"] == 11

    ch2 = sections[3]
    assert ch2["pdf_start_page"] == 12
    assert ch2["pdf_end_page"] == 20

    rage = sections[4]
    assert rage["pdf_start_page"] == 15
    assert rage["pdf_end_page"] == 20
    assert rage["printed_start_page"] == 13
    assert rage["printed_end_page"] == 18


def test_extract_book_pymupdf_synthetic_pdf(tmp_path: Path) -> None:
    """Fallback PyMuPDF extractor outputs canonical schema with bookmarks and offsets."""
    rel = Path("5th/w5/Corebook.pdf")
    pdf = make_synthetic_pdf(
        tmp_path / rel,
        ["Cover", "Credits", "Rage Check rules: 1d10 vs Difficulty 6.", "Forms summary."],
        toc=[[1, "Chapter Five: Rules", 3], [2, "Rage Checks", 3]],
        page_offset=2,
    )
    meta = detect_metadata(rel)
    payload = extract_book_pymupdf(pdf, str(rel).replace("\\", "/"), meta)

    assert payload["edition"] == "5th"
    assert payload["system"] == "w5"
    assert payload["book_role"] == "core"
    assert payload["page_count"] == 4
    assert len(payload["sections"]) == 2
    assert payload["sections"][0]["pdf_end_page"] == 4
    assert any("Rage Check" in b["text"] for b in payload["pages"][2]["blocks"])


def test_detect_gpu_profile_scales_with_vram() -> None:
    """Batch sizes and slice windows scale monotonically with available GPU VRAM."""
    cpu = detect_gpu_profile(vram_gb_override=0.0)
    gb6 = detect_gpu_profile(vram_gb_override=6.0)
    gb8 = detect_gpu_profile(vram_gb_override=8.0)
    gb16 = detect_gpu_profile(vram_gb_override=16.0)
    gb24 = detect_gpu_profile(vram_gb_override=24.0)

    assert not cpu.cuda_available
    assert cpu.layout_batch_size < gb6.layout_batch_size
    assert gb6.layout_batch_size < gb8.layout_batch_size
    assert gb8.layout_batch_size < gb16.layout_batch_size
    assert gb16.layout_batch_size < gb24.layout_batch_size
    assert gb16.layout_batch_size == 72
    assert gb16.table_batch_size == 36
    assert gb16.embed_batch_size == 192
    assert gb16.vram_fraction == 0.85


def test_should_run_ocr_gating_policy() -> None:
    """Auto OCR skips decorative art dividers in born-digital rulebooks."""
    assert not should_run_ocr("never", "core", sparse_image_pages=100, total_pages=100)
    assert should_run_ocr("always", "core", sparse_image_pages=1, total_pages=400)
    assert not should_run_ocr("auto", "core", sparse_image_pages=30, total_pages=431)
    assert should_run_ocr("auto", "screen", sparse_image_pages=2, total_pages=6)
    assert should_run_ocr("auto", "supplement", sparse_image_pages=80, total_pages=100)


def test_torch_cuda_embeddings_match_fastembed_onnx() -> None:
    """PyTorch CUDA FP16 BGE embeddings must match fastembed ONNX (cosine > 0.999)."""
    import math

    import pytest
    import torch

    from realm_oracle.core.models import embed_texts, release_gpu_models

    if not torch.cuda.is_available():
        pytest.skip("CUDA unavailable on host")

    samples = [
        "Rouse Check rolls 1d10 against Difficulty 6.",
        "A Garou in Crinos form gains bonus dice to Physical pools.",
        "Blood Potency determines Blood Surge and mending speed.",
    ]
    try:
        gpu_vecs = embed_texts(samples, batch_size=3, prefer_gpu=True)
        cpu_vecs = embed_texts(samples, batch_size=3, prefer_gpu=False)
    finally:
        release_gpu_models()

    assert len(gpu_vecs) == len(cpu_vecs) == len(samples)
    for gv, cv in zip(gpu_vecs, cpu_vecs, strict=True):
        dot = sum(a * b for a, b in zip(gv, cv, strict=True))
        gn = math.sqrt(sum(a * a for a in gv))
        cn = math.sqrt(sum(b * b for b in cv))
        cos_sim = dot / (gn * cn)
        assert cos_sim > 0.999, f"Expected cosine > 0.999, got {cos_sim:.6f}"


def test_is_mojibake_text_and_group_contiguous_pages() -> None:
    """Broken-CMap gibberish and C1 bytes trigger mojibake detection; prose does not."""
    from realm_oracle.ingest.docling_helpers import group_contiguous_pages
    from realm_oracle.ingest.pdf_meta import is_mojibake_text

    # Construct mojibake sample via latin-1 bytes to satisfy strict ASCII ambiguity lint rules.
    garbled = (
        b"\xc9\xae\xb7\xac\xac\xbb\xb2 \xbe\xa7\xe6 \xd0\xbf\xb3\xbb\xb4\xbf "
        b"\xdd\xb1\xb4\xb4\xb7\xb2-\xf4 \xdf\xbf\xae\xb1\xb2 "
        b"\xdc\xbb\xb3\xbe-\xb5\xb7\xf3 \xde\xb1\xa9\xbc\xbb\xb2"
    ).decode("latin-1")
    c1_bad = "normal prefix " + "\x88\x98\x8f\x9c\x93" * 3 + " trailing gibberish text here"
    clean_spanish = "¡Hola! La descripción del vampiro es rápida, elegante y completamente legible."
    assert is_mojibake_text(garbled)
    assert is_mojibake_text(c1_bad)
    assert not is_mojibake_text(clean_spanish)
    assert not is_mojibake_text("short")

    assert group_contiguous_pages({1, 2, 3, 7, 8, 9, 10}, max_span=2) == [
        (1, 2),
        (3, 3),
        (7, 8),
        (9, 10),
    ]
    assert group_contiguous_pages(set()) == []


def test_sanitize_outline_items_unwraps_pdf_and_drops_goback() -> None:
    """Wrapper .pdf/.indd roots unwrap promoting children; _GoBack and U+FFFC drop."""
    from realm_oracle.ingest.pdf_meta import sanitize_outline_items

    raw = [
        ("WtWf-HtV-HunterTheVigil.pdf", 1, 0),
        ("Tactics", 223, 1),
        ("Sub-Tactic\ufffc", 224, 2),
        ("W20CB_252-.pdf", 252, 0),
        ("_GoBack", 252, 1),
        ("Book.indd", 260, 0),
        ("Appendix", 260, 1),
    ]
    cleaned = sanitize_outline_items(raw)
    assert cleaned == [
        ("Tactics", 223, 0),
        ("Sub-Tactic", 224, 1),
        ("Appendix", 260, 0),
    ]

    sections = build_hierarchical_sections(raw, page_count=270, page_offset=2, source="outline")
    assert all(".pdf" not in s["breadcrumb"].lower() for s in sections)
    assert all(".indd" not in s["breadcrumb"].lower() for s in sections)
    assert all("_goback" not in s["breadcrumb"].lower() for s in sections)
    assert all("\ufffc" not in s["breadcrumb"] for s in sections)
    assert sections[0]["breadcrumb"] == "Tactics"
    assert sections[1]["breadcrumb"] == "Tactics > Sub-Tactic"


def test_ocr_margin_offset_fallback_recovers_mojibake_and_skips_clean_pdf(tmp_path: Path) -> None:
    """RapidOCR margin fallback runs only on mojibake/image-sparse PDFs and votes +2."""
    from types import SimpleNamespace
    from unittest.mock import patch

    from realm_oracle.ingest.pdf_meta import _vote_ocr_margin_offset

    # 1. Clean native-text PDF must NOT invoke RapidOCR.
    clean_pdf = make_synthetic_pdf(
        tmp_path / "clean.pdf",
        [f"Clean readable text body for page {i}." for i in range(1, 21)],
        page_offset=2,
    )
    doc_clean = fitz.open(str(clean_pdf))
    try:
        with patch("realm_oracle.ingest.pdf_meta._get_rapid_ocr") as mock_get_ocr:
            res = _vote_ocr_margin_offset(doc_clean)
        assert res == (None, 0, res[2])
        mock_get_ocr.assert_not_called()
    finally:
        doc_clean.close()

    # 2. Broken-CMap mojibake PDF invokes RapidOCR margin strips and recovers offset +2.
    garbled = (
        b"\xc9\xae\xb7\xac\xac\xbb\xb2 \xbe\xa7\xe6 \xd0\xbf\xb3\xbb\xb4\xbf "
        b"\xdd\xb1\xb4\xb4\xb7\xb2-\xf4 \xdf\xbf\xae\xb1\xb2 "
        b"\xdc\xbb\xb3\xbe-\xb5\xb7\xf3 \xde\xb1\xa9\xbc\xbb\xb2"
    ).decode("latin-1")
    moji_path = tmp_path / "moji.pdf"
    doc_m = fitz.open()
    for pdf_num in range(1, 31):
        page = doc_m.new_page(width=612, height=792)
        page.insert_text((72, 200), garbled, fontsize=10)
        # Render the true printed page number cleanly in the bottom margin (invisible to native).
        page.insert_text((72, 760), f"{pdf_num}", fontsize=10)  # placeholder
    doc_m.save(str(moji_path))
    doc_m.close()

    # Map call index (2 strips per sampled page) to printed page number (pdf_num - 2).
    doc_ro = fitz.open(str(moji_path))
    try:
        calls: list[int] = []

        def _fake_ocr(_img_bytes: bytes, *, use_cls: bool = True) -> SimpleNamespace:
            assert use_cls is False
            idx = len(calls)
            calls.append(idx)
            # Sampled pages for 30p (15%..85% -> idx 4..25, 9 evenly spaced)
            start_idx = int(30 * 0.15)
            end_idx = int(30 * 0.85)
            step = (end_idx - start_idx) / 8
            sample_indices = sorted({round(start_idx + i * step) for i in range(9)})
            page_idx = sample_indices[idx]
            pdf_num = page_idx + 1
            return SimpleNamespace(txts=[str(pdf_num - 2)])

        with patch("realm_oracle.ingest.pdf_meta._get_rapid_ocr", return_value=_fake_ocr):
            offset, votes, _sampled = _vote_ocr_margin_offset(doc_ro)
        assert offset == 2
        assert votes >= 3
    finally:
        doc_ro.close()
