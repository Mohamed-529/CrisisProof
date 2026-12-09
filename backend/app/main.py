from __future__ import annotations

import re
import time
import uuid
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Deque, Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import database as db
from .config import get_settings
from .demo_seed import seed_signature_demo_incident
from .evidence_graph import build_evidence_graph_and_copilot
from .gemini_extractor import extract_claims_multimodal, is_gemini_configured
from .logging_config import configure_logging
from .models import (
    AuditIntegrityResponse,
    AuditRecord,
    AuthLoginRequest,
    AuthTokenResponse,
    CreateIncidentRequest,
    EvidenceState,
    IncidentDetailResponse,
    IncidentSummary,
    OperatorDecisionRequest,
    ReportModality,
    ReportRecord,
    SendPromptRequest,
    SystemMetricsResponse,
)
from .security import (
    AuthenticatedUser,
    check_login_lockout,
    clear_login_failures,
    create_session_token,
    get_optional_user,
    record_login_failure,
    require_admin_role,
    require_operator_role,
    revoke_all_tokens,
    revoke_token,
    validate_upload_bytes,
)
from .storage import EvidenceStorage
from .verification_engine import (
    build_exif_deterministic_check,
    extract_exif_metadata,
    fetch_weather_cross_check,
)

settings = get_settings()
logger = configure_logging(settings.log_format)


@asynccontextmanager
async def lifespan(app: FastAPI):
    db.init_db()
    # Automatically seed the signature 3-report demo if DB is empty
    if not db.list_incidents():
        await seed_signature_demo_incident()
    yield


app = FastAPI(
    title=settings.app_name,
    description="Claim-Level Evidence Graph & Operator Co-Pilot powered by Gemini 2.5 Flash + NetworkX",
    version=settings.app_version,
    lifespan=lifespan,
)

ALLOWED_ORIGINS = list(settings.allowed_origins)
MAX_UPLOAD_BYTES = settings.max_upload_bytes

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept", "Authorization"],
)

_WRITE_RATE_BUCKETS: Dict[str, List[float]] = defaultdict(list)
_RATE_LIMIT_MAX_WRITES = settings.rate_limit_max_writes
_RATE_LIMIT_WINDOW_SEC = settings.rate_limit_window_sec
_API_LATENCY_MS: Deque[float] = deque(maxlen=500)
_VERIFICATION_LATENCY_MS: Deque[float] = deque(maxlen=200)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    req_id = getattr(request.state, "request_id", uuid.uuid4().hex[:12])
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": exc.detail, "error_code": f"HTTP_{exc.status_code}", "request_id": req_id},
        headers={"X-Request-ID": req_id},
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    req_id = getattr(request.state, "request_id", uuid.uuid4().hex[:12])
    return JSONResponse(
        status_code=422,
        content={
            "detail": "Request validation failed.",
            "errors": exc.errors(),
            "error_code": "VALIDATION_ERROR",
            "request_id": req_id,
        },
        headers={"X-Request-ID": req_id},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    req_id = getattr(request.state, "request_id", uuid.uuid4().hex[:12])
    logger.error(
        f"Unhandled server error: {type(exc).__name__}",
        exc_info=True,
        extra={"request_id": req_id, "path": request.url.path, "method": request.method},
    )
    return JSONResponse(
        status_code=500,
        content={
            "detail": "Internal server error. Please reference the request_id.",
            "error_code": "INTERNAL_ERROR",
            "request_id": req_id,
        },
        headers={"X-Request-ID": req_id},
    )


@app.middleware("http")
async def security_headers_and_rate_limit(request: Request, call_next):
    req_id = request.headers.get("X-Request-ID") or uuid.uuid4().hex[:12]
    request.state.request_id = req_id
    start_ts = time.perf_counter()

    if request.method == "POST" and request.url.path.startswith("/api/"):
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        bucket = [t for t in _WRITE_RATE_BUCKETS[client_ip] if now - t < _RATE_LIMIT_WINDOW_SEC]
        if len(bucket) >= _RATE_LIMIT_MAX_WRITES:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": "Rate limit exceeded. Please wait before submitting again.",
                    "error_code": "RATE_LIMITED",
                    "request_id": req_id,
                },
                headers={"X-Request-ID": req_id},
            )
        bucket.append(now)
        _WRITE_RATE_BUCKETS[client_ip] = bucket

    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - start_ts) * 1000.0, 2)
    if request.url.path.startswith("/api/"):
        _API_LATENCY_MS.append(elapsed_ms)
        logger.info(
            "API request completed",
            extra={
                "request_id": req_id,
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "latency_ms": elapsed_ms,
                "client_ip": request.client.host if request.client else "unknown",
            },
        )

    response.headers.setdefault("X-Request-ID", req_id)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault(
        "Permissions-Policy", "camera=(), geolocation=(self), microphone=(self)"
    )
    return response

db.ensure_dirs()
app.mount("/uploads", StaticFiles(directory=str(db.UPLOAD_DIR)), name="uploads")


def _is_meaningless_gibberish(text: str) -> bool:
    """Reject keyboard-mash gibberish (e.g., 'hjewnuwebfyhwb') while preserving valid English/Tamil/Hindi/Tanglish."""
    s = (text or "").strip()
    if not s:
        return True
    # Preserve non-ASCII scripts (Tamil, Hindi, Unicode) as long as they have >= 2 characters
    if any(ord(ch) > 127 for ch in s):
        return len(s) < 2
    # Pure punctuation / symbols or repeated single character (e.g. "aaaaaa")
    letters = [c.lower() for c in s if c.isalpha()]
    if len(letters) < 3 or len(set(letters)) <= 1:
        return True
    tokens = [t for t in re.split(r"\s+", s) if t]
    # Single-word ASCII input: reject if it looks like random consonant-mash (5+ consonants in a row or very low vowel ratio)
    if len(tokens) == 1:
        word = re.sub(r"[^a-zA-Z]", "", tokens[0]).lower()
        if len(word) >= 6:
            vowels = sum(1 for c in word if c in "aeiou")
            if vowels / len(word) < 0.22 or re.search(r"[bcdfghjklmnpqrstvwxyz]{5,}", word):
                return True
    # Multi-word ASCII: reject if majority of words are long consonant-mash tokens
    alpha_words = [re.sub(r"[^a-zA-Z]", "", t).lower() for t in tokens]
    alpha_words = [w for w in alpha_words if len(w) >= 6]
    if alpha_words:
        mash_count = sum(
            1
            for w in alpha_words
            if (sum(1 for c in w if c in "aeiou") / len(w) < 0.16)
            or bool(re.search(r"[bcdfghjklmnpqrstvwxyz]{6,}", w))
        )
        if mash_count == len(alpha_words) and len(tokens) <= 2:
            return True
    return False


def _hydrate_incident(incident_id: str) -> IncidentDetailResponse:
    inc_row = db.get_incident(incident_id)
    if not inc_row:
        raise HTTPException(status_code=404, detail="Incident not found")

    report_rows = db.get_reports(incident_id)
    reports = [ReportRecord(**r) for r in report_rows]
    extracted_rows = db.get_extracted_claims(incident_id)
    checks_rows = db.get_deterministic_checks(incident_id)
    sent_prompt_ids = db.get_sent_prompt_ids(incident_id)
    audit_rows = db.get_audit_logs(incident_id)
    audits = [AuditRecord(**a) for a in audit_rows]

    claims, graph, copilot = build_evidence_graph_and_copilot(
        incident_id=incident_id,
        reports=reports,
        extracted_rows=extracted_rows,
        deterministic_checks=checks_rows,
        sent_prompt_ids=sent_prompt_ids,
    )

    summary = IncidentSummary(
        id=inc_row["id"],
        title=inc_row["title"],
        region=inc_row["region"],
        created_at=inc_row["created_at"],
        report_count=len(reports),
        claim_count=len(claims),
        conflict_count=sum(1 for c in claims if c.evidence_state == EvidenceState.CONFLICTING),
        unverified_count=sum(
            1
            for c in claims
            if c.evidence_state in (EvidenceState.UNVERIFIED, EvidenceState.LOCATION_UNCONFIRMED)
        ),
    )

    return IncidentDetailResponse(
        incident=summary,
        reports=reports,
        claims=claims,
        graph=graph,
        copilot=copilot,
        audit_trail=audits,
        gemini_configured=is_gemini_configured(),
    )


@app.get("/api/health")
async def health():
    return {
        "status": "ok",
        "service": "CrisisProof",
        "version": settings.app_version,
        "gemini_configured": is_gemini_configured(),
        "model": settings.gemini_model,
        "storage_backend": "gcs" if settings.gcs_bucket_name else "local",
    }


@app.post("/api/auth/login", response_model=AuthTokenResponse)
async def auth_login(payload: AuthLoginRequest, request: Request):
    client_ip = request.client.host if request.client else "unknown"
    lockout_key = f"{client_ip}:{payload.username.strip().lower()}"
    check_login_lockout(lockout_key)

    role = payload.role.strip().lower()
    if role == "citizen":
        clear_login_failures(lockout_key)
        token = create_session_token(payload.username.strip(), "citizen")
        return AuthTokenResponse(
            access_token=token,
            username=payload.username.strip(),
            role="citizen",
            expires_in=settings.token_ttl_seconds,
        )
    if role == "operator":
        if payload.access_code.strip() != settings.operator_access_code:
            record_login_failure(lockout_key)
            raise HTTPException(status_code=401, detail="Invalid operator access code")
        clear_login_failures(lockout_key)
        token = create_session_token(payload.username.strip(), "operator")
        return AuthTokenResponse(
            access_token=token,
            username=payload.username.strip(),
            role="operator",
            expires_in=settings.token_ttl_seconds,
        )
    if role == "admin":
        if payload.access_code.strip() != settings.admin_access_code:
            record_login_failure(lockout_key)
            raise HTTPException(status_code=401, detail="Invalid admin access code")
        clear_login_failures(lockout_key)
        token = create_session_token(payload.username.strip(), "admin")
        return AuthTokenResponse(
            access_token=token,
            username=payload.username.strip(),
            role="admin",
            expires_in=settings.token_ttl_seconds,
        )
    raise HTTPException(status_code=422, detail="Unsupported role. Must be citizen, operator, or admin.")


@app.post("/api/auth/logout")
async def auth_logout(user: Optional[AuthenticatedUser] = Depends(get_optional_user)):
    if user is None:
        raise HTTPException(status_code=401, detail="Active session token required to log out")
    revoke_token(user.jti)
    return {"revoked": True, "username": user.username}


@app.post("/api/auth/revoke-all")
async def auth_revoke_all(_admin: AuthenticatedUser = Depends(require_admin_role)):
    """Admin-only emergency endpoint to immediately invalidate all issued session tokens."""
    new_version = revoke_all_tokens()
    return {"revoked_all": True, "min_token_version": new_version}


@app.get("/api/auth/me")
async def auth_me(user: Optional[AuthenticatedUser] = Depends(get_optional_user)):
    if user is None:
        return {"authenticated": False, "username": None, "role": "anonymous"}
    return {"authenticated": True, "username": user.username, "role": user.role}


@app.get("/api/metrics", response_model=SystemMetricsResponse)
async def get_system_metrics():
    """Return real operational and verification evaluation metrics computed from stored data."""
    raw = db.get_system_metrics_raw()
    incidents = db.list_incidents()

    total_claims = 0
    supported_claims = 0
    review_claims = 0
    duplicates_detected = 0

    for inc in incidents:
        detail = _hydrate_incident(inc["id"])
        total_claims += len(detail.claims)
        supported_claims += sum(
            1 for c in detail.claims if c.evidence_state == EvidenceState.SUPPORTED
        )
        review_claims += sum(
            1
            for c in detail.claims
            if c.evidence_state
            in (
                EvidenceState.CONFLICTING,
                EvidenceState.UNVERIFIED,
                EvidenceState.LOCATION_UNCONFIRMED,
                EvidenceState.INSUFFICIENT_EVIDENCE,
            )
        )
        duplicates_detected += sum(
            1 for e in detail.graph.edges if e.relation.value == "DUPLICATE_OF"
        )

    reports_processed = raw["reports_processed"]
    supported_pct = round((supported_claims / total_claims) * 100.0, 1) if total_claims else 0.0
    review_pct = round((review_claims / total_claims) * 100.0, 1) if total_claims else 0.0
    fallback_pct = (
        round((raw["fallback_extractions"] / reports_processed) * 100.0, 1)
        if reports_processed
        else 0.0
    )

    avg_ver_ms = (
        round(sum(_VERIFICATION_LATENCY_MS) / len(_VERIFICATION_LATENCY_MS), 2)
        if _VERIFICATION_LATENCY_MS
        else 0.0
    )
    sorted_lat = sorted(_API_LATENCY_MS)
    p95_ms = (
        sorted_lat[min(len(sorted_lat) - 1, int(len(sorted_lat) * 0.95))]
        if sorted_lat
        else 0.0
    )

    return SystemMetricsResponse(
        incidents_total=raw["incidents_total"],
        reports_processed=reports_processed,
        duplicates_detected=duplicates_detected,
        claims_total=total_claims,
        claims_supported_pct=supported_pct,
        claims_requiring_review_pct=review_pct,
        gemini_live_extractions=raw["gemini_live_extractions"],
        fallback_extractions=raw["fallback_extractions"],
        gemini_fallback_rate_pct=fallback_pct,
        deterministic_checks_run=raw["deterministic_checks_run"],
        audit_decisions_recorded=raw["audit_decisions_recorded"],
        avg_verification_ms=avg_ver_ms,
        p95_api_ms=p95_ms,
    )


@app.get("/api/incidents", response_model=List[IncidentSummary])
async def list_incidents():
    rows = db.list_incidents_with_counts()
    return [
        IncidentSummary(
            id=r["id"],
            title=r["title"],
            region=r["region"],
            created_at=r["created_at"],
            report_count=int(r["report_count"] or 0),
            claim_count=int(r["claim_count"] or 0),
        )
        for r in rows
    ]


@app.post("/api/incidents", response_model=IncidentDetailResponse)
async def create_incident(
    payload: CreateIncidentRequest,
    _operator: AuthenticatedUser = Depends(require_operator_role),
):
    incident_id = f"INC-{uuid.uuid4().hex[:6].upper()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    db.create_incident(incident_id, payload.title.strip(), payload.region.strip(), now_iso)
    return _hydrate_incident(incident_id)


@app.get("/api/incidents/{incident_id}", response_model=IncidentDetailResponse)
async def get_incident(incident_id: str):
    return _hydrate_incident(incident_id)


@app.get("/api/incidents/{incident_id}/audit/verify", response_model=AuditIntegrityResponse)
async def verify_incident_audit_integrity(
    incident_id: str,
    _operator: AuthenticatedUser = Depends(require_operator_role),
):
    if not db.get_incident(incident_id):
        raise HTTPException(status_code=404, detail="Incident not found")
    return AuditIntegrityResponse(**db.verify_audit_chain(incident_id))


@app.post("/api/demo/reset", response_model=IncidentDetailResponse)
async def reset_signature_demo(
    _operator: AuthenticatedUser = Depends(require_operator_role),
):
    incident_id = await seed_signature_demo_incident()
    return _hydrate_incident(incident_id)


@app.post("/api/incidents/{incident_id}/reports", response_model=IncidentDetailResponse)
async def submit_report(
    incident_id: str,
    modality: ReportModality = Form(...),
    raw_text: str = Form(default=""),
    reporter_role: str = Form(default="Citizen"),
    reporter_name: str = Form(default="Anonymous"),
    language: str = Form(default="en"),
    location_hint: Optional[str] = Form(default=None),
    latitude: Optional[float] = Form(default=None),
    longitude: Optional[float] = Form(default=None),
    file: Optional[UploadFile] = File(default=None),
):
    if not db.get_incident(incident_id):
        raise HTTPException(status_code=404, detail="Incident not found")

    existing_reports = db.get_reports(incident_id)
    report_id = f"RPT-{len(existing_reports) + 1:02d}"
    now_iso = datetime.now(timezone.utc).isoformat()

    media_bytes: Optional[bytes] = None
    media_mime: Optional[str] = None
    media_filename: Optional[str] = None
    media_url: Optional[str] = None
    exif_meta = None

    cleaned_text = (raw_text or "").strip()
    cleaned_location = (location_hint or "").strip() or None
    has_upload = file is not None and bool(file.filename)

    if not cleaned_text and not has_upload:
        raise HTTPException(
            status_code=422,
            detail="Report must include non-empty text or an attached photo/audio file.",
        )
    if len(cleaned_text) > 10_000:
        raise HTTPException(
            status_code=422,
            detail="Report text exceeds maximum length of 10,000 characters.",
        )
    if not has_upload and _is_meaningless_gibberish(cleaned_text):
        raise HTTPException(
            status_code=422,
            detail="Please enter a meaningful description of the emergency (e.g., location and what happened) or attach a photo/voice note.",
        )

    if latitude is not None and not (-90.0 <= latitude <= 90.0):
        raise HTTPException(status_code=422, detail="Latitude must be between -90 and 90")
    if longitude is not None and not (-180.0 <= longitude <= 180.0):
        raise HTTPException(status_code=422, detail="Longitude must be between -180 and 180")

    verify_start = time.perf_counter()
    if file is not None and file.filename:
        media_bytes = await file.read()
        if len(media_bytes) > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"Uploaded file exceeds maximum allowed size of {MAX_UPLOAD_BYTES // (1024 * 1024)} MB",
            )
        media_mime = (file.content_type or "").lower() or (
            "image/jpeg" if modality == ReportModality.PHOTO else "audio/webm"
        )
        media_mime = validate_upload_bytes(modality.value, media_mime, media_bytes)

        raw_ext = Path(file.filename).suffix.lower()
        safe_ext = raw_ext if raw_ext in {".jpg", ".jpeg", ".png", ".webp", ".mp3", ".wav", ".webm", ".ogg", ".m4a"} else (
            ".jpg" if modality == ReportModality.PHOTO else ".webm"
        )
        media_filename = f"{incident_id}_{report_id}_{uuid.uuid4().hex[:6]}{safe_ext}"
        storage = EvidenceStorage(db.UPLOAD_DIR)
        try:
            _, media_url = storage.save_evidence(media_filename, media_bytes, media_mime)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid upload path")

        if modality == ReportModality.PHOTO and media_bytes:
            exif_meta = extract_exif_metadata(media_bytes)

    existing_claims = db.get_extracted_claims(incident_id)
    extraction, engine_used = await extract_claims_multimodal(
        modality=modality,
        raw_text=cleaned_text,
        location_hint=cleaned_location,
        existing_claims=existing_claims,
        media_bytes=media_bytes,
        media_mime_type=media_mime,
    )

    db.insert_report(
        {
            "id": report_id,
            "incident_id": incident_id,
            "modality": modality.value,
            "reporter_role": reporter_role.strip() or "Citizen",
            "reporter_name": reporter_name.strip() or "Anonymous",
            "language": language.strip() or "en",
            "raw_text": cleaned_text,
            "transcript": extraction.transcript,
            "visual_observations": extraction.visual_observations,
            "location_hint": cleaned_location or extraction.detected_location_text,
            "latitude": latitude,
            "longitude": longitude,
            "media_filename": media_filename,
            "media_url": media_url,
            "exif": exif_meta.model_dump() if exif_meta else None,
            "extraction_engine": engine_used,
            "submitted_at": now_iso,
        }
    )

    for clm in extraction.claims:
        db.insert_extracted_claim(
            {
                "id": f"ec-{uuid.uuid4().hex[:8]}",
                "incident_id": incident_id,
                "report_id": report_id,
                "canonical_key": clm.canonical_key,
                "claim_text": clm.claim_text,
                "category": clm.category.value,
                "stance": clm.stance,
                "evidence_scope": clm.evidence_scope,
                "visible_street_sign": extraction.visible_street_sign,
                "created_at": now_iso,
            }
        )

    # Deterministic EXIF checks for uploaded images
    if exif_meta is not None:
        time_chk, gps_chk = build_exif_deterministic_check(
            exif_meta, extraction.visible_street_sign
        )
        db.insert_deterministic_check(
            {
                **time_chk.model_dump(),
                "incident_id": incident_id,
                "report_id": report_id,
                "claim_key": "road_water_accumulation",
            }
        )
        loc_key = next(
            (c.canonical_key for c in extraction.claims if c.canonical_key.startswith("location_")),
            None,
        )
        db.insert_deterministic_check(
            {
                **gps_chk.model_dump(),
                "incident_id": incident_id,
                "report_id": report_id,
                "claim_key": loc_key,
            }
        )

    # Optional weather check if GPS coordinates were supplied
    if latitude is not None and longitude is not None:
        w_chk = await fetch_weather_cross_check(
            latitude, longitude, location_hint or "Submitted GPS"
        )
        db.insert_deterministic_check(
            {
                **w_chk.model_dump(),
                "incident_id": incident_id,
                "report_id": report_id,
                "claim_key": "road_water_accumulation",
            }
        )

    _VERIFICATION_LATENCY_MS.append(round((time.perf_counter() - verify_start) * 1000.0, 2))
    return _hydrate_incident(incident_id)


@app.post("/api/incidents/{incident_id}/prompts/send", response_model=IncidentDetailResponse)
async def send_verification_prompt(
    incident_id: str,
    payload: SendPromptRequest,
    _operator: AuthenticatedUser = Depends(require_operator_role),
):
    detail = _hydrate_incident(incident_id)
    matching = next(
        (p for p in detail.copilot.verification_prompts if p.id == payload.prompt_id), None
    )
    if not matching:
        raise HTTPException(status_code=404, detail="Verification prompt not found")

    now_iso = datetime.now(timezone.utc).isoformat()
    db.mark_prompt_sent(
        record_id=f"sp-{uuid.uuid4().hex[:8]}",
        incident_id=incident_id,
        prompt_id=payload.prompt_id,
        operator_name=payload.operator_name,
        sent_at=now_iso,
    )

    # Also log verification outreach in the immutable audit trail
    db.insert_audit_log(
        {
            "id": f"AUD-{uuid.uuid4().hex[:6].upper()}",
            "incident_id": incident_id,
            "operator_name": payload.operator_name,
            "action_type": "VERIFICATION_PROMPT_SENT",
            "action_label": f"Sent verification request: {matching.title}",
            "operator_notes": matching.prompt_text,
            "graph_hash": detail.graph.graph_hash,
            "claim_states_snapshot": {c.id: f"{c.text} -> {c.evidence_state.value}" for c in detail.claims},
            "evidence_gaps_at_decision": detail.copilot.evidence_gaps,
            "created_at": now_iso,
        }
    )
    return _hydrate_incident(incident_id)


@app.post("/api/incidents/{incident_id}/decisions", response_model=IncidentDetailResponse)
async def record_operator_decision(
    incident_id: str,
    payload: OperatorDecisionRequest,
    _operator: AuthenticatedUser = Depends(require_operator_role),
):
    detail = _hydrate_incident(incident_id)
    now_iso = datetime.now(timezone.utc).isoformat()

    db.insert_audit_log(
        {
            "id": f"AUD-{uuid.uuid4().hex[:6].upper()}",
            "incident_id": incident_id,
            "operator_name": payload.operator_name.strip(),
            "action_type": payload.action_type.strip(),
            "action_label": payload.action_label.strip(),
            "operator_notes": payload.operator_notes.strip(),
            "graph_hash": detail.graph.graph_hash,
            "claim_states_snapshot": {
                c.id: f"{c.text} -> {c.evidence_state.value}" for c in detail.claims
            },
            "evidence_gaps_at_decision": detail.copilot.evidence_gaps,
            "created_at": now_iso,
        }
    )
    return _hydrate_incident(incident_id)


# Serve built React frontend when running in Docker / Cloud Run
FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path:
            candidate = (FRONTEND_DIST / full_path).resolve()
            if candidate.is_relative_to(FRONTEND_DIST.resolve()) and candidate.is_file():
                return FileResponse(str(candidate))
        return FileResponse(
            str(FRONTEND_DIST / "index.html"),
            headers={"Cache-Control": "no-store, no-cache, must-revalidate"},
        )
