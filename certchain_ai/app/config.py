from functools import lru_cache
from pathlib import Path
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime settings for the AI OCR service."""

    app_name: str = "CertChain AI OCR"
    api_prefix: str = "/api/v1"
    paddle_lang: str = "en"
    paddle_use_angle_cls: bool = True
    upload_dir: Path = Field(default=Path("tmp/uploads"))
    pdf_output_dir: Path = Field(default=Path("tmp/pdf_pages"))
    max_upload_mb: int = 25
    gemini_api_key: str | None = None
    gemini_api_keys: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta"
    gemini_timeout_seconds: int = 20

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.upload_dir.mkdir(parents=True, exist_ok=True)
    settings.pdf_output_dir.mkdir(parents=True, exist_ok=True)
    return settings
