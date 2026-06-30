from __future__ import annotations

from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.pipeline import process_certificate_file
from app.schemas import ErrorResponse, VerifyDataResponse
from app.utils.image_utils import SUPPORTED_IMAGE_EXTENSIONS

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    description="OCR full-text hashing service for CertChain.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_EXTENSIONS = SUPPORTED_IMAGE_EXTENSIONS | {".pdf"}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": settings.app_name}


@app.post(
    f"{settings.api_prefix}/ocr/verify-data",
    response_model=VerifyDataResponse,
    responses={400: {"model": ErrorResponse}, 500: {"model": ErrorResponse}},
)
async def verify_data(
    file: UploadFile = File(...),
    certificate_type: str | None = Form(default=None),
    prompt_template: str | None = Form(default=None),
) -> VerifyDataResponse:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {suffix}")

    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    target_path = settings.upload_dir / f"{uuid4().hex}{suffix}"

    try:
        size = 0
        with target_path.open("wb") as buffer:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > settings.max_upload_bytes:
                    raise HTTPException(
                        status_code=400,
                        detail=f"File too large. Max size is {settings.max_upload_mb} MB.",
                    )
                buffer.write(chunk)

        result = process_certificate_file(
            str(target_path),
            certificate_type=certificate_type,
            prompt_template=prompt_template,
        )
        return VerifyDataResponse(**result)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    finally:
        try:
            target_path.unlink(missing_ok=True)
        except OSError:
            # Do not fail response because temporary cleanup failed.
            pass
        await file.close()
