from typing import Any, Literal
from pydantic import BaseModel, Field


class OCRItem(BaseModel):
    text: str
    confidence: float = Field(ge=0.0, le=1.0)
    box: list[list[float]]


class StructuredField(BaseModel):
    value: str
    confidence: float = Field(ge=0.0, le=1.0)
    source: str


class VerifyDataResponse(BaseModel):
    success: bool
    file_type: Literal["image", "pdf"]
    ocr_text: str
    normalized_text: str
    ocr_items: list[OCRItem]
    canonical_string: str
    hash: str
    qr_payload: str | None = None
    certificate_type: str | None = None
    structured_fields: dict[str, StructuredField] | None = None
    structured_data: dict[str, Any] | None = None
    structured_fields_source: str | None = None
    structured_fields_error: str | None = None
    message: str


class ErrorResponse(BaseModel):
    success: bool = False
    message: str
