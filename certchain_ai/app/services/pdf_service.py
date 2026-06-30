from pathlib import Path


def convert_pdf_to_images(pdf_path: str, output_dir: str, dpi: int = 200) -> list[str]:
    """Convert each PDF page to a PNG image using PyMuPDF.

    PyMuPDF is used instead of pdf2image to avoid requiring Poppler in Windows
    demo environments.
    """

    source = Path(pdf_path)
    if not source.exists():
        raise FileNotFoundError(f"PDF not found: {source}")
    if source.suffix.lower() != ".pdf":
        raise ValueError(f"Expected a PDF file, got: {source}")

    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)

    try:
        import fitz  # PyMuPDF
    except ImportError as exc:
        raise RuntimeError("PyMuPDF is not installed. Run `pip install -r requirements.txt`.") from exc

    image_paths: list[str] = []
    zoom = dpi / 72
    matrix = fitz.Matrix(zoom, zoom)

    with fitz.open(source) as document:
        for index, page in enumerate(document, start=1):
            pixmap = page.get_pixmap(matrix=matrix, alpha=False)
            image_path = output / f"{source.stem}_page_{index:03d}.png"
            pixmap.save(image_path)
            image_paths.append(str(image_path))

    return image_paths
