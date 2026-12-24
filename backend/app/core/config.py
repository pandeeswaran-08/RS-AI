import json
from functools import lru_cache
from typing import Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    APP_NAME: str = "SpatialBioAI API"
    APP_DESCRIPTION: str = (
        "Lightweight backend foundation for SpatialBioAI spatial transcriptomics "
        "and tissue microenvironment research."
    )
    APP_VERSION: str = "0.2.0"
    API_VERSION: str = "v1"
    API_V1_PREFIX: str = "/api/v1"

    ENVIRONMENT: Literal["development", "test", "production"] = "development"
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"

    HOST: str = "127.0.0.1"
    PORT: int = 8000

    # Relative paths compatible with Windows 11 local execution
    DATABASE_URL: str = "sqlite:///./data/spatialbioai.db"
    UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_BYTES: int = 5_368_709_120  # 5 GB safe chunked streaming cap

    # Explicitly restricted CORS origins for Vite local dev frontend
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # Security foundation settings (JWT & hashing ready for Phase 3)
    SECRET_KEY: str = "dev-only-change-before-production-use"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Isolated Phase 2 development-only user context (never permitted in production)
    ENABLE_DEV_USER_CONTEXT: bool = False
    DEV_USER_EMAIL: str = "researcher@spatialbio.org"
    DEV_USER_NAME: str = "Dr. Elena Rostova"

    # Scientific Literature & RAG Settings (Phase 2B)
    EXTERNAL_API_TIMEOUT_SEC: float = 12.0
    NCBI_EMAIL: str = ""
    NCBI_API_KEY: str = ""
    RAG_DEFAULT_MAX_PUBLICATIONS: int = 8
    RAG_CHUNK_SIZE: int = 650
    RAG_CHUNK_OVERLAP: int = 100

    # Optional LLM Integration (Gemini Interactions API or Local Ollama)
    ENABLE_LLM: bool = False
    LLM_PROVIDER: Literal["auto", "gemini", "ollama", "none"] = "auto"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-4-hydrogen"
    GEMINI_FALLBACK_MODEL: str = "gemini-2.5-flash"
    GEMINI_INTERACTIONS_URL: str = (
        "https://generativelanguage.googleapis.com/v1beta/interactions"
    )
    OLLAMA_BASE_URL: str = "http://127.0.0.1:11434"
    OLLAMA_MODEL: str = "llama3.2:3b"

    # Optional Semantic Embedding Adapter (lazy-loaded only when explicitly enabled)
    ENABLE_SEMANTIC_EMBEDDINGS: bool = False
    EMBEDDING_MODEL_NAME: str = "sentence-transformers/all-MiniLM-L6-v2"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, list):
            return [origin.strip() for origin in value if origin.strip()]
        if isinstance(value, str):
            raw = value.strip()
            if raw.startswith("["):
                parsed = json.loads(raw)
                return [str(origin).strip() for origin in parsed if str(origin).strip()]
            return [origin.strip() for origin in raw.split(",") if origin.strip()]
        return ["http://localhost:5173"]

    @field_validator("CORS_ORIGINS")
    @classmethod
    def forbid_wildcard_cors(cls, origins: list[str]) -> list[str]:
        if "*" in origins:
            raise ValueError("Wildcard '*' CORS origin is not allowed.")
        return origins


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
