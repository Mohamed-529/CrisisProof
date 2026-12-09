from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Tuple

from dotenv import load_dotenv

load_dotenv()


def _parse_bool(value: str, default: bool = False) -> bool:
    raw = (value or "").strip().lower()
    if not raw:
        return default
    return raw in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    app_name: str
    app_version: str
    environment: str
    data_dir: Path
    allowed_origins: Tuple[str, ...]
    max_upload_bytes: int
    rate_limit_max_writes: int
    rate_limit_window_sec: float
    gemini_model: str
    gemini_timeout_sec: float
    gemini_max_retries: int
    operator_auth_required: bool
    operator_access_code: str
    admin_access_code: str
    jwt_secret: str
    jwt_secret_previous: str
    audit_hmac_secret: str
    database_url: str
    token_ttl_seconds: int
    gcs_bucket_name: str
    log_format: str

    @property
    def gemini_api_key(self) -> str:
        return os.getenv("GEMINI_API_KEY", "").strip()

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.gemini_api_key)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    default_data_dir = Path(__file__).resolve().parent.parent / "data"
    raw_origins = os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:8000,https://crisis-proof-ashen.vercel.app,https://crisisproof-q73l.onrender.com",
    )
    origins = tuple(o.strip() for o in raw_origins.split(",") if o.strip())

    return Settings(
        app_name="CrisisProof API",
        app_version="2.0.0",
        environment=os.getenv("CRISISPROOF_ENV", "development").strip(),
        data_dir=Path(os.getenv("CRISISPROOF_DATA_DIR", str(default_data_dir))),
        allowed_origins=origins,
        max_upload_bytes=int(os.getenv("MAX_UPLOAD_BYTES", str(15 * 1024 * 1024))),
        rate_limit_max_writes=int(os.getenv("RATE_LIMIT_MAX_WRITES", "60")),
        rate_limit_window_sec=float(os.getenv("RATE_LIMIT_WINDOW_SEC", "60.0")),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip(),
        gemini_timeout_sec=float(os.getenv("GEMINI_TIMEOUT_SEC", "15.0")),
        gemini_max_retries=int(os.getenv("GEMINI_MAX_RETRIES", "2")),
        operator_auth_required=_parse_bool(os.getenv("OPERATOR_AUTH_REQUIRED", "false"), default=False),
        operator_access_code=os.getenv("OPERATOR_ACCESS_CODE", "EOC-2026").strip(),
        admin_access_code=os.getenv("ADMIN_ACCESS_CODE", "ADMIN-2026").strip(),
        jwt_secret=os.getenv("OPERATOR_JWT_SECRET", "crisisproof-dev-secret-change-in-prod").strip(),
        jwt_secret_previous=os.getenv("OPERATOR_JWT_SECRET_PREVIOUS", "").strip(),
        audit_hmac_secret=os.getenv("AUDIT_HMAC_SECRET", "crisisproof-audit-hmac-dev-secret").strip(),
        database_url=os.getenv("DATABASE_URL", "").strip(),
        token_ttl_seconds=int(os.getenv("TOKEN_TTL_SECONDS", "28800")),
        gcs_bucket_name=os.getenv("GCS_BUCKET_NAME", "").strip(),
        log_format=os.getenv("LOG_FORMAT", "json").strip().lower(),
    )
