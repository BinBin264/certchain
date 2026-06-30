from __future__ import annotations

from pathlib import Path
from typing import Any

from app.config import get_settings
from app.utils.image_utils import ensure_rgb_image
from app.utils.text_utils import collapse_spaces


class OCRService:
    """PaddleOCR wrapper.

    PaddleOCR is loaded lazily because it is heavy and should not block unit tests
    that only exercise text hashing logic.
    """

    def __init__(self) -> None:
        self._ocr: Any | None = None

    def _get_engine(self) -> Any:
        if self._ocr is not None:
            return self._ocr

        try:
            from paddleocr import PaddleOCR
        except ImportError as exc:
            raise RuntimeError(
                "PaddleOCR is not installed. Run `pip install -r requirements.txt` "
                "inside certchain_AI with Python 3.10/3.11."
            ) from exc

        settings = get_settings()
        self._ocr = PaddleOCR(
            use_angle_cls=settings.paddle_use_angle_cls,
            lang=settings.paddle_lang,
            show_log=False,
        )
        return self._ocr

    def run_ocr(self, image_path: str) -> list[dict[str, Any]]:
        src = Path(image_path)
        if not src.exists():
            raise FileNotFoundError(f"Image not found: {src}")

        normalized_path = ensure_rgb_image(src)
        raw_result = self._get_engine().ocr(str(normalized_path), cls=True)
        return self._parse_paddle_result(raw_result)

    @staticmethod
    def _parse_paddle_result(raw_result: Any) -> list[dict[str, Any]]:
        items: list[dict[str, Any]] = []
        if not raw_result:
            return items

        # PaddleOCR commonly returns: [ [ [box, (text, score)], ... ] ]
        pages = raw_result if isinstance(raw_result, list) else [raw_result]
        for page in pages:
            if not page:
                continue
            for line in page:
                if not line or len(line) < 2:
                    continue
                box = line[0]
                text_score = line[1]
                if not text_score or len(text_score) < 2:
                    continue
                text = collapse_spaces(str(text_score[0]))
                if not text:
                    continue
                try:
                    confidence = float(text_score[1])
                except (TypeError, ValueError):
                    confidence = 0.0
                items.append(
                    {
                        "text": text,
                        "confidence": max(0.0, min(1.0, confidence)),
                        "box": [[float(x), float(y)] for x, y in box],
                    }
                )
        return items


_default_service = OCRService()


def run_ocr(image_path: str) -> list[dict[str, Any]]:
    return _default_service.run_ocr(image_path)
