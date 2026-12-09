# Security & Safety Architecture — CrisisProof

## Application Security Controls
- **Input & Upload Validation:** All multipart uploads are capped at `15 MB` (`413` on overflow), restricted to explicit image/audio MIME allowlists (`415` on mismatch), and sanitized against path traversal (`Path.resolve()` + parent directory check).
- **Coordinate & Schema Validation:** Latitude/longitude inputs are strictly validated (`-90..90`, `-180..180`) alongside Pydantic v2 request schemas.
- **SQL Injection Prevention:** 100% parameterized SQLite queries with `PRAGMA foreign_keys = ON` and WAL journaling.
- **HTTP Security Headers & Rate Limiting:** Middleware enforces `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, configurable `ALLOWED_ORIGINS` CORS, and per-IP write rate limiting (`60 req/min`).
- **Container Hardening:** Multi-stage `Dockerfile` runs Uvicorn under a non-root `crisisproof` user with a built-in `/api/health` container healthcheck and zero hardcoded credentials (`GEMINI_API_KEY` injected via environment/Secret Manager).

## AI Safety & Operational Guardrails
1. **No Single Incident Confidence Score:** Every atomic claim holds an independent verification state.
2. **Gemini Never Self-Certifies:** Multimodal extraction (`gemini-2.5-flash`) produces structured claims and candidate stances only; deterministic Pillow EXIF + Open-Meteo telemetry + NetworkX graph rules determine evidence states.
3. **Explicit Abstention:** Uncorroborated single-source assertions remain `UNVERIFIED` rather than guessed; forwarded duplicates (`DUPLICATE_OF`) are excluded from corroboration.
4. **Human-in-the-Loop Only (Zero Auto-Dispatch):** Every operational decision requires an explicit Duty Operator name and written rationale, persisted in an append-only audit log locked to the exact `SHA-256` graph hash.
