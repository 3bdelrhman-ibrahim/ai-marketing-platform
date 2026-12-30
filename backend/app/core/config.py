"""Central application configuration. All secrets come from environment variables only."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(BACKEND_DIR / ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    app_name: str = "Marketing Intelligence Platform"
    app_env: str = "development"
    database_url: str = "sqlite:///./social_media.db"
    secret_key: str = "replace_with_a_secure_random_value"
    access_token_hours: int = 72

    groq_api_key: str = ""
    groq_model: str = ""
    groq_base_url: str = ""

    image_provider: str = "local"
    image_generation_api_key: str = ""
    image_generation_base_url: str = ""
    image_generation_model: str = ""
    image_generation_extra_config: str = ""
    video_provider: str = "local"
    video_generation_api_key: str = ""
    video_generation_base_url: str = ""
    video_generation_model: str = ""
    video_generation_extra_config: str = ""

    storage_dir: str = str(BACKEND_DIR / "storage")

    max_upload_mb: int = 10
    max_import_rows: int = 20000

    @property
    def groq_configured(self) -> bool:
        return bool(self.groq_api_key.strip() and self.groq_model.strip())

    @property
    def storage_path(self) -> Path:
        return Path(self.storage_dir).resolve()

    def storage_subdir(self, name: str) -> Path:
        p = self.storage_path / name
        p.mkdir(parents=True, exist_ok=True)
        return p


@lru_cache
def get_settings() -> Settings:
    return Settings()
