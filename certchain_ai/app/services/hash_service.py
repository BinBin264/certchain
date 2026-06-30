import hashlib

from app.utils.text_utils import collapse_spaces, normalize_unicode


def normalize_ocr_text(text: str) -> str:
    """Normalize full OCR text before hashing.

    Hashing raw OCR output directly is too brittle because whitespace/case can
    differ between OCR runs. This function keeps the textual content, but makes
    case and spacing stable.
    """

    lines: list[str] = []
    for line in normalize_unicode(text).splitlines():
        cleaned = collapse_spaces(line).lower()
        if cleaned:
            lines.append(cleaned)
    return "\n".join(lines)


def build_canonical_string(ocr_text: str) -> str:
    """Build canonical full-text string for blockchain hashing."""

    return normalize_ocr_text(ocr_text)


def sha256_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()
