from __future__ import annotations

import tempfile
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

from app.config import get_settings
from app.services.hash_service import sha256_hash
from app.services.normalize_service import normalize_full_ocr_text
from app.services.ocr_service import run_ocr
from app.services.pdf_service import convert_pdf_to_images
from app.services.qr_service import decode_qr_payload
from app.services.gemini_service import extract_certificate_fields
from app.utils.image_utils import is_image_file, is_pdf_file
from app.utils.text_utils import collapse_spaces


def build_ocr_text(ocr_items: list[dict[str, Any]]) -> str:
    """Reconstruct full OCR text from OCR items in reading order."""

    lines = [collapse_spaces(str(item.get("text", ""))) for item in ocr_items]
    return "\n".join(line for line in lines if line)


def merge_ocr_text_parts(parts: list[str]) -> str:
    seen: set[str] = set()
    merged: list[str] = []

    for part in parts:
        for raw_line in part.splitlines():
            line = collapse_spaces(raw_line.strip())
            if not line:
                continue
            normalized = line.casefold()
            if normalized in seen:
                continue
            seen.add(normalized)
            merged.append(line)

    return "\n".join(merged)


def extract_toeic_context_text(image_path: str) -> str:
    source = Path(image_path)
    if not source.exists():
        return ""

    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image).convert("RGB")
        width, height = image.size
        if width < 200 or height < 200:
            return ""

        regions = [
            (int(width * 0.12), int(height * 0.05), int(width * 0.82), int(height * 0.28), 2),
            (0, int(height * 0.20), width, int(height * 0.36), 2),
            (int(width * 0.03), int(height * 0.58), int(width * 0.50), int(height * 0.88), 2),
            (int(width * 0.50), int(height * 0.58), int(width * 0.98), int(height * 0.88), 2),
        ]

        with tempfile.TemporaryDirectory() as tmp_dir:
            lines: list[str] = []
            seen: set[str] = set()

            for index, (left, top, right, bottom, scale) in enumerate(regions, start=1):
                crop_width = right - left
                crop_height = bottom - top
                if crop_width < 40 or crop_height < 40:
                    continue

                crop = image.crop((left, top, right, bottom))
                if scale > 1:
                    crop = crop.resize((crop.width * scale, crop.height * scale))

                crop_path = Path(tmp_dir) / f"toeic_context_{index}.png"
                crop.save(crop_path)

                for item in run_ocr(str(crop_path)):
                    text = collapse_spaces(str(item.get("text", "")))
                    if not text:
                        continue
                    normalized = text.casefold()
                    if normalized in seen:
                        continue
                    seen.add(normalized)
                    lines.append(text)

            return "\n".join(lines)


def process_certificate_file(
    input_path: str,
    certificate_type: str | None = None,
    prompt_template: str | None = None,
) -> dict[str, Any]:
    """Run OCR-only hash pipeline for an image/PDF certificate."""

    source = Path(input_path)
    if not source.exists():
        raise FileNotFoundError(f"Input file not found: {source}")

    settings = get_settings()
    all_ocr_items: list[dict[str, Any]] = []
    qr_payload = decode_qr_payload(str(source))
    normalized_type = (certificate_type or "").strip().upper()
    structured_context_parts: list[str] = []

    if is_pdf_file(source):
        file_type = "pdf"
        settings.pdf_output_dir.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=settings.pdf_output_dir) as tmp_dir:
            image_paths = convert_pdf_to_images(str(source), tmp_dir)
            if not image_paths:
                raise ValueError("PDF has no pages to OCR")
            for image_path in image_paths:
                all_ocr_items.extend(run_ocr(image_path))
                if normalized_type == "TOEIC":
                    extra_context = extract_toeic_context_text(image_path)
                    if extra_context:
                        structured_context_parts.append(extra_context)
    elif is_image_file(source):
        file_type = "image"
        all_ocr_items = run_ocr(str(source))
        if normalized_type == "TOEIC":
            extra_context = extract_toeic_context_text(str(source))
            if extra_context:
                structured_context_parts.append(extra_context)
    else:
        raise ValueError(f"Unsupported file type: {source.suffix}")

    ocr_text = build_ocr_text(all_ocr_items)
    canonical_string = normalize_full_ocr_text(ocr_text)
    digest = sha256_hash(canonical_string)
    structured_input_text = merge_ocr_text_parts([ocr_text, *structured_context_parts])
    structured_fields, structured_data, structured_fields_error = extract_certificate_fields(
        structured_input_text,
        certificate_type=certificate_type,
        prompt_template=prompt_template,
    )

    return {
        "success": True,
        "file_type": file_type,
        "ocr_text": ocr_text,
        "normalized_text": canonical_string,
        "ocr_items": all_ocr_items,
        "canonical_string": canonical_string,
        "hash": digest,
        "qr_payload": qr_payload,
        "certificate_type": certificate_type,
        "structured_fields": structured_fields,
        "structured_data": structured_data,
        "structured_fields_source": "gemini" if structured_fields else None,
        "structured_fields_error": structured_fields_error,
        "message": "OCR full-text hash completed",
    }
