from __future__ import annotations

from pathlib import Path

import cv2
import fitz
import numpy as np
from PIL import Image

from app.utils.image_utils import is_image_file, is_pdf_file


def decode_qr_payload(input_path: str) -> str | None:
    """Return the first QR payload found in an image/PDF certificate."""

    source = Path(input_path)

    if is_image_file(source):
        return _decode_image(source)

    if is_pdf_file(source):
        return _decode_pdf(source)

    return None


def _decode_pdf(source: Path) -> str | None:
    document = fitz.open(str(source))
    try:
        for page in document:
            pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
            image = np.frombuffer(pixmap.samples, dtype=np.uint8).reshape(
                pixmap.height,
                pixmap.width,
                pixmap.n,
            )
            payload = _decode_array(image)
            if payload:
                return payload
    finally:
        document.close()

    return None


def _decode_image(source: Path) -> str | None:
    with Image.open(source) as image:
        rgb_image = image.convert("RGB")
        return _decode_array(np.array(rgb_image))


def _decode_array(image: np.ndarray) -> str | None:
    detector = cv2.QRCodeDetector()
    for candidate in _qr_candidates(image):
        payload = _decode_with_detector(detector, candidate)
        if payload:
          return payload
    return None


def _decode_with_detector(detector: cv2.QRCodeDetector, image: np.ndarray) -> str | None:
    decoded, payloads, _points, _straight = detector.detectAndDecodeMulti(image)

    if decoded:
        for payload in payloads:
            if payload:
                return str(payload)

    payload, _points, _straight = detector.detectAndDecode(image)
    return str(payload) if payload else None


def _qr_candidates(image: np.ndarray) -> list[np.ndarray]:
    height, width = image.shape[:2]
    candidates: list[np.ndarray] = [image]

    for scale in (2, 3):
        scaled = cv2.resize(image, (width * scale, height * scale), interpolation=cv2.INTER_CUBIC)
        candidates.append(scaled)

    crop_specs = [
        (0.50, 0.50, 1.00, 1.00),
        (0.00, 0.72, 1.00, 1.00),
        (0.72, 0.72, 1.00, 1.00),
        (0.78, 0.78, 1.00, 1.00),
    ]

    for left_ratio, top_ratio, right_ratio, bottom_ratio in crop_specs:
        left = int(width * left_ratio)
        top = int(height * top_ratio)
        right = int(width * right_ratio)
        bottom = int(height * bottom_ratio)
        crop = image[top:bottom, left:right]
        if crop.size == 0:
            continue
        candidates.append(crop)
        for scale in (2, 3):
            scaled_crop = cv2.resize(
                crop,
                (crop.shape[1] * scale, crop.shape[0] * scale),
                interpolation=cv2.INTER_CUBIC,
            )
            candidates.append(scaled_crop)

    return candidates
