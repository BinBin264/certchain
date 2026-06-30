from __future__ import annotations

from app.services.hash_service import normalize_ocr_text


def normalize_full_ocr_text(text: str) -> str:
    """Normalize full OCR text before canonical hashing."""

    return normalize_ocr_text(text)
