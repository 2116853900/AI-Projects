import os
import secrets
from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "VidSage API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False

    BASE_DIR: Path = Path(__file__).resolve().parent.parent.parent
    DATA_DIR: Path = BASE_DIR / "data"
    DATABASE_PATH: str = str(DATA_DIR / "vidsage.db")

    _api_key_encryption_key: str = ""

    MODELS_DIR: Path = BASE_DIR / "models"
    WHISPER_MODEL_SIZE: str = "medium"
    WHISPER_DEVICE: str = "auto"
    WHISPER_COMPUTE_TYPE: str = "auto"

    LLM_MODEL_PATH: str = ""
    LLM_CONTEXT_SIZE: int = 4096
    LLM_THREADS: int = 4

    GPU_ENABLED: bool = True
    GPU_MEMORY_FRACTION: float = 0.9
    GPU_BATCH_SIZE: int = 16

    FONT_PATH: str = ""
    TEMP_DIR: Path = BASE_DIR / "temp"

    CORS_ORIGINS: list[str] = ["http://localhost:5173", "http://localhost:3000"]

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "case_sensitive": True,
    }

    @property
    def API_KEY_ENCRYPTION_KEY(self) -> str:
        if not self._api_key_encryption_key:
            self._api_key_encryption_key = self._generate_or_load_key()
        return self._api_key_encryption_key

    def __init__(self, **kwargs):
        super().__init__(**kwargs)
        self.DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.MODELS_DIR.mkdir(parents=True, exist_ok=True)
        self.TEMP_DIR.mkdir(parents=True, exist_ok=True)

    def _generate_or_load_key(self) -> str:
        key_file = self.DATA_DIR / ".encryption_key"
        if key_file.exists():
            return key_file.read_text().strip()
        key = secrets.token_hex(32)
        key_file.parent.mkdir(parents=True, exist_ok=True)
        key_file.write_text(key)
        try:
            os.chmod(str(key_file), 0o600)
        except (OSError, NotImplementedError):
            import logging
            logging.getLogger(__name__).warning(
                "Unable to set restrictive permissions on encryption key file. "
                "Ensure the key file is protected at the filesystem level."
            )
        return key


settings = Settings()
