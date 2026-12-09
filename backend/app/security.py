from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
import uuid
from collections import defaultdict
from dataclasses import dataclass
from typing import Dict, List, Optional, Set

from fastapi import Depends, HTTPException, Request

from . import database as db
from .config import get_settings

ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/png", "image/webp", "image/heic"}
ALLOWED_AUDIO_MIMES = {
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/x-m4a",
}

_LOGIN_MAX_ATTEMPTS = 5
_LOGIN_LOCKOUT_WINDOW_SEC = 300.0


@dataclass(frozen=True)
class AuthenticatedUser:
    username: str
    role: str  # "citizen" | "operator" | "admin"
    jti: str = ""
    token_version: int = 1


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def _active_jwt_secrets() -> List[str]:
    primary = os.getenv("OPERATOR_JWT_SECRET", "").strip() or get_settings().jwt_secret
    previous = os.getenv("OPERATOR_JWT_SECRET_PREVIOUS", "").strip() or get_settings().jwt_secret_previous
    secrets = [primary]
    if previous and previous != primary:
        secrets.append(previous)
    return secrets


def reset_security_state() -> None:
    """Clear persisted revocation and lockout state (used by test fixtures)."""
    db.clear_all_security_state_db()


def revoke_token(jti: str) -> None:
    if jti:
        db.persist_revoked_jti(jti, time.time())


def revoke_all_tokens() -> int:
    """Bump persisted global token version to immediately invalidate all previously issued tokens."""
    return db.bump_min_token_version()


def check_login_lockout(key: str) -> None:
    cutoff = time.time() - _LOGIN_LOCKOUT_WINDOW_SEC
    if db.count_recent_login_failures(key, cutoff) >= _LOGIN_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=429,
            detail="Too many failed login attempts. Account temporarily locked for 5 minutes.",
        )


def record_login_failure(key: str) -> None:
    db.record_login_failure_db(key, time.time())


def clear_login_failures(key: str) -> None:
    db.clear_login_failures_db(key)


def create_session_token(
    username: str,
    role: str,
    ttl_seconds: Optional[int] = None,
    secret_override: Optional[str] = None,
) -> str:
    """Create a compact HMAC-SHA256 signed JWT-style session token with jti and version."""
    settings = get_settings()
    ttl = ttl_seconds if ttl_seconds is not None else settings.token_ttl_seconds
    secret = secret_override or _active_jwt_secrets()[0]
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": username,
        "role": role,
        "jti": uuid.uuid4().hex,
        "ver": db.get_min_token_version(),
        "iat": int(time.time()),
        "exp": int(time.time()) + ttl,
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url_encode(sig)}"


def verify_session_token(token: str) -> AuthenticatedUser:
    """Verify HMAC-SHA256 signature (supporting secret rotation), expiration, revocation, and version."""
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(status_code=401, detail="Malformed authorization token")

    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")

    try:
        actual_sig = _b64url_decode(sig_b64)
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid authorization token encoding")

    valid_sig = False
    for secret in _active_jwt_secrets():
        expected_sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
        if hmac.compare_digest(actual_sig, expected_sig):
            valid_sig = True
            break

    if not valid_sig:
        raise HTTPException(status_code=401, detail="Invalid token signature")

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or time.time() > exp:
        raise HTTPException(status_code=401, detail="Session token has expired")

    jti = str(payload.get("jti", ""))
    if jti and db.is_jti_revoked(jti):
        raise HTTPException(status_code=401, detail="Session token has been revoked")

    ver = int(payload.get("ver", 1))
    if ver < db.get_min_token_version():
        raise HTTPException(status_code=401, detail="Session invalidated by security rotation")

    role = str(payload.get("role", "")).lower()
    if role not in {"citizen", "operator", "admin"}:
        raise HTTPException(status_code=401, detail="Invalid role in session token")

    username = str(payload.get("sub", "Operator")).strip() or "Operator"
    return AuthenticatedUser(username=username, role=role, jti=jti, token_version=ver)


def _is_auth_required() -> bool:
    raw = os.getenv("OPERATOR_AUTH_REQUIRED", "").strip().lower()
    if raw:
        return raw in {"1", "true", "yes", "on"}
    return get_settings().operator_auth_required


def get_optional_user(request: Request) -> Optional[AuthenticatedUser]:
    auth_header = request.headers.get("Authorization", "").strip()
    if not auth_header:
        return None
    if not auth_header.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authorization header must use Bearer scheme")
    token = auth_header[7:].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty Bearer token")
    return verify_session_token(token)


def require_operator_role(
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
) -> AuthenticatedUser:
    if user is not None:
        if user.role not in {"operator", "admin"}:
            raise HTTPException(
                status_code=403,
                detail="Forbidden: Operator or Admin role required for this action.",
            )
        return user

    if _is_auth_required():
        raise HTTPException(
            status_code=401,
            detail="Operator authentication required. Sign in via /api/auth/login.",
        )

    return AuthenticatedUser(username="EOC Duty Officer", role="operator")


def require_admin_role(
    user: Optional[AuthenticatedUser] = Depends(get_optional_user),
) -> AuthenticatedUser:
    """Strictly require Admin role for privileged security/rotation operations."""
    if user is None:
        raise HTTPException(status_code=401, detail="Admin authentication required.")
    if user.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Forbidden: Admin role strictly required for this operation.",
        )
    return user


def sniff_magic_mime(data: bytes) -> Optional[str]:
    """Inspect actual binary magic bytes of uploaded evidence files to prevent MIME spoofing."""
    if not data or len(data) < 4:
        return None

    head_lower = data[:64].lstrip().lower()
    if (
        data.startswith(b"MZ")
        or data.startswith(b"\x7fELF")
        or head_lower.startswith((b"<!doctype", b"<html", b"<script", b"<?php", b"#!/"))
    ):
        return "application/x-blocked"

    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if len(data) >= 12 and data[4:8] == b"ftyp" and data[8:12] in {b"heic", b"heix", b"mif1"}:
        return "image/heic"

    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WAVE":
        return "audio/wav"
    if data.startswith(b"ID3") or (len(data) >= 2 and data[0] == 0xFF and (data[1] & 0xE0) == 0xE0):
        return "audio/mpeg"
    if data.startswith(b"OggS"):
        return "audio/ogg"
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "audio/webm"
    if len(data) >= 12 and data[4:8] == b"ftyp":
        return "audio/mp4"

    return None


def validate_upload_bytes(modality: str, claimed_mime: str, data: bytes) -> str:
    if modality == "photo":
        if claimed_mime not in ALLOWED_IMAGE_MIMES:
            raise HTTPException(
                status_code=415, detail=f"Unsupported image MIME type: {claimed_mime}"
            )
        detected = sniff_magic_mime(data)
        if detected == "application/x-blocked" or (detected and detected not in ALLOWED_IMAGE_MIMES):
            raise HTTPException(
                status_code=415,
                detail="File content failed binary magic-byte inspection (MIME spoofing blocked).",
            )
        return detected or claimed_mime

    if modality == "voice":
        if claimed_mime not in ALLOWED_AUDIO_MIMES:
            raise HTTPException(
                status_code=415, detail=f"Unsupported audio MIME type: {claimed_mime}"
            )
        detected = sniff_magic_mime(data)
        if detected == "application/x-blocked" or (detected and detected not in ALLOWED_AUDIO_MIMES):
            raise HTTPException(
                status_code=415,
                detail="Audio file failed binary magic-byte inspection (MIME spoofing blocked).",
            )
        return detected or claimed_mime

    return claimed_mime
