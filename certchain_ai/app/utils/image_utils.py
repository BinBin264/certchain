from pathlib import Path
from PIL import Image, ImageOps


SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp"}


def is_image_file(path: str | Path) -> bool:
    return Path(path).suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS


def is_pdf_file(path: str | Path) -> bool:
    return Path(path).suffix.lower() == ".pdf"


def ensure_rgb_image(input_path: str | Path, output_path: str | Path | None = None) -> str:
    """Normalize image orientation and color mode for OCR engines."""

    src = Path(input_path)
    dst = Path(output_path) if output_path else src
    with Image.open(src) as image:
        image = ImageOps.exif_transpose(image)
        if image.mode != "RGB":
            image = image.convert("RGB")
        if dst != src:
            dst.parent.mkdir(parents=True, exist_ok=True)
            image.save(dst)
    return str(dst)
