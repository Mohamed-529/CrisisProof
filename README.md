# CrisisProof — Claim-Level Evidence Graph & Operator Co-Pilot

> **From chaotic multimodal reports to evidence-backed emergency decisions.**
> **Live Production App:** [https://crisisproof-q73l.onrender.com](https://crisisproof-q73l.onrender.com)
> Built with **Google Gemini 2.5 Flash**, **NetworkX**, **FastAPI**, **React + TypeScript**, **Google Maps**, and **Docker**.

[![Tests](https://img.shields.io/badge/tests-92%20passing-0F1E3C?style=flat-square)](#automated-testing-92-tests)
[![Backend](https://img.shields.io/badge/backend-FastAPI%20%2B%20NetworkX-0F1E3C?style=flat-square)](#system-architecture)
[![AI](https://img.shields.io/badge/AI-Gemini%202.5%20Flash-C93B32?style=flat-square)](#google-cloud--services-integration)
[![Accessibility](https://img.shields.io/badge/accessibility-WCAG%202.2%20AA-0F1E3C?style=flat-square)](#accessibility-wcag-22-aa)

---

## Why CrisisProof Exists

During monsoon floods or urban disasters, Emergency Operations Centers (EOCs) are overwhelmed by hundreds of panicked voice notes, forwarded WhatsApp photos stripped of metadata, and conflicting citizen texts. Conventional tools collapse everything into a single summary or confidence score—hiding life-critical contradictions.

**CrisisProof's Core Innovation:** Instead of one incident-level confidence score, every incoming multimodal report is decomposed into **individually testable atomic claims** inside a **Claim-Level Evidence Graph** (`NetworkX MultiDiGraph`), evaluated deterministically outside the LLM, and presented to a human operator with explicit evidence gaps and a cryptographically chained audit trail.

### Three Non-Negotiable Engineering Guardrails
1. **No Single Incident Confidence Score** — Every atomic claim holds its own independent evidence state (`SUPPORTED`, `CONFLICTING`, `UNVERIFIED`, `LOCATION_UNCONFIRMED`, `INSUFFICIENT_EVIDENCE`).
2. **Gemini Never Self-Certifies** — Gemini 2.5 Flash only extracts structured atomic claims; deterministic non-LLM engines (Pillow EXIF, Open-Meteo rainfall, Jaccard duplicate exclusion, NetworkX rules) determine verification states. Missing proof stays missing (explicit abstention).
3. **Zero Auto-Dispatch** — Citizen receipts always display `Received · Pending Verification` (never fake verified). Every operational action requires explicit human operator identity, rationale, and an immutable SHA-256 + HMAC-signed audit record.

---

## System Architecture

```mermaid
flowchart LR
    A["Citizen & Field Intake<br/>(Voice · Photo · Text · GPS · Tamil/Hindi/EN)"] --> B["FastAPI Ingestion & Security<br/>(Magic-Byte MIME · Rate Limit · Gibberish Guard)"]
    B --> C["Gemini 2.5 Flash<br/>(Structured Atomic Claims + Bounded Retries)"]
    B --> D["Deterministic Verification<br/>(Pillow EXIF · Open-Meteo 5m Cache · Jaccard Duplicates)"]
    C --> E["Claim-Level Evidence Graph<br/>(NetworkX MultiDiGraph + SHA-256 Graph Seal)"]
    D --> E
    E --> F["Operator Co-Pilot & Action Engine<br/>(Deduplicated Prompts · Grounded Recommendations)"]
    F --> G["Human Decision & Audit Trail<br/>(RBAC · Serialized SHA-256 + HMAC Chain)"]
    G --> H["SQLite WAL / Cloud SQL + GCS Media"]
```

---

## Signature 3-Report Demonstration (`INC-DEMO-01`)

| Source Report | Modality | Raw Citizen / Volunteer Input |
| :--- | :--- | :--- |
| **`RPT-01`** | Voice Note | *"Water is chest-deep near Railway Road, 10 houses are submerged, road is completely blocked!"* |
| **`RPT-02`** | Photo Upload | Knee-deep water on asphalt road; **EXIF timestamp 10m ago**, **no GPS EXIF**, no street sign |
| **`RPT-03`** | Text Message | *"Just drove past Railway Road north end, traffic is moving slowly, road is passable."* |

### Resulting Independent Claim-Level Evidence States

| Claim ID | Atomic Claim | Evidence State | Deterministic Rationale |
| :--- | :--- | :--- | :--- |
| **`CLM-01`** | Road has visible standing water accumulation | **`SUPPORTED`** | Corroborated by `RPT-01` (voice) + `RPT-02` (direct visual) + EXIF timestamp `PASS` |
| **`CLM-02`** | Water depth is chest-deep & road is completely blocked | **`CONFLICTING`** | Direct contradiction: `RPT-01` (`SUPPORTS`) vs. `RPT-03` (`CONTRADICTS`) |
| **`CLM-03`** | 10 nearby homes are submerged / flooded | **`UNVERIFIED`** | Asserted in `RPT-01` only; zero visual or secondary proof → **System Abstains** |
| **`CLM-04`** | Incident is located at Railway Road | **`LOCATION_UNCONFIRMED`** | Photo lacks GPS EXIF & readable street sign → **Location Unconfirmed** |

---

## 9-Page Application Blueprint (Mobile + Laptop Responsive)

| Page | Persona | Key Interactive Capabilities |
| :--- | :--- | :--- |
| **01 · Public Emergency Reporting** | Citizen | Full-width Citizen Portal (no operator sidebar); real **English / தமிழ் / Tamil+English / हिन्दी** translations; Web Audio API 24-bar `MediaRecorder` visualizer; Photo EXIF scanline; **live Address Autocomplete** + **Google Maps**; gibberish input blocker |
| **02 · Confirmation Receipt** | Citizen | Honest `Received · Pending Verification` badge, immutable Report Reference ID, IST timestamp, verbatim preservation, `EXTRACT → PARSE → INDEX` claim rail |
| **03 · Operations Overview** | Operator | Clickable KPI cards, independent claim-state breakdown bars, live `/api/metrics` telemetry strip, Google Maps corridor preview, IST Command Event Log |
| **04 · Live Situation Map** | Operator | Full-bleed interactive **Google Maps**, Confirmed GPS vs. Unconfirmed Zone toggles, modality filters, Open-Meteo rainfall telemetry card, spring slide-over pin drawer |
| **05 · Triage Inbox** | Operator | Modality filter counters, sortable/searchable **TanStack Table**, `DUPLICATE_OF` badges (Jaccard ≥ 0.80 excluded from corroboration), verbatim preview pane |
| **06 · Incident Workspace** | Operator | 3-column investigation view linking Atomic Claims ↔ Timeline/Map ↔ Claim Evidence Brief (*What Is Proven* vs. *What Cannot Be Inferred*) |
| **07 · Claim-Level Evidence Graph** | Operator | Interactive pan/zoom dot-grid NetworkX graph, relation filter pills (`SUPPORTS`, `CONTRADICTS`, `MENTIONS`, `VERIFIED_BY`), subgraph focus dimming, Provenance Inspector, WCAG screen-reader table |
| **08 · Evidence Inspector** | Operator | Evidence Source Tree (`RPT-01`..), forensic photo viewer with optical `[ ]` reticles, Pillow EXIF metadata table, extraction engine indicator, scoped verification conclusion |
| **09 · Decision Review & Audit Trail** | Operator | Deduplicated 1-click Verification Prompts, grounded Action Recommendations, Human Action Console (Duty Operator + Rationale required), cryptographic `AUD-XXXXXX` timeline |

---

## Security, RBAC & Cryptographic Audit Integrity

- **Role-Based Access Control (`backend/app/security.py`):**
  - HMAC-SHA256 signed JWT session tokens (`jti` + `ver`) separating **`citizen`**, **`operator`**, and **`admin`** roles.
  - Citizens are blocked (`403 Forbidden`) from operator decisions, prompt dispatches, and incident creation; operators are blocked (`403`) from admin-only `/api/auth/revoke-all`.
  - **Restart-Persistent Security State:** Token revocations (`POST /api/auth/logout`), global version bumps (`POST /api/auth/revoke-all`), and brute-force login lockouts (5 failures / 5 min → `429`) persist in SQLite (`revoked_tokens`, `security_state`, `login_failures`).
  - **Zero-Downtime Secret Rotation:** Supports `OPERATOR_JWT_SECRET_PREVIOUS` dual-key rollover and instant cutover invalidation.
- **File & API Hardening:**
  - Binary **magic-byte inspection** (`JPEG`, `PNG`, `WEBP`, `WAV`, `MP3`, `OGG`, `WEBM`) blocks MIME-spoofed `.exe`, `ELF`, HTML/XSS, and PHP uploads (`415`).
  - 15 MB upload cap (`413`), per-IP write rate limiting (`429`), gibberish/coordinate/length validation (`422`), parameterized SQLite queries, and HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Request-ID`).
- **Tamper-Evident Audit Chain (`backend/app/database.py`):**
  - Serialized (`threading.Lock` + `BEGIN IMMEDIATE`) monotonic `seq_no` + SHA-256 `prev_entry_hash → entry_hash` chain + full-payload server-secret `chain_hmac` (`AUDIT_HMAC_SECRET`).
  - `GET /api/incidents/{id}/audit/verify` detects field edits, deleted rows, reordered rows, and full-table DBA rewrites.

---

## REST API Reference

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health, model, version, and storage backend status |
| `GET` | `/api/metrics` | Public | Real-time verification metrics (reports, duplicates, supported %, `p95_api_ms`) |
| `POST` | `/api/auth/login` | Public | Issue signed JWT for `citizen`, `operator`, or `admin` (brute-force protected) |
| `POST` | `/api/auth/logout` | Authenticated | Persist token `jti` revocation immediately |
| `POST` | `/api/auth/revoke-all` | **Admin Only** | Globally invalidate all previously issued session tokens |
| `GET` | `/api/incidents` | Public | Fast single-query incident listing with report & claim counts |
| `POST` | `/api/incidents` | **Operator / Admin** | Create a new incident workspace |
| `GET` | `/api/incidents/{id}` | Public | Full hydrated incident (reports, claims, NetworkX graph, Co-Pilot, audit trail) |
| `POST` | `/api/incidents/{id}/reports` | Public / Citizen | Submit multimodal Voice/Photo/Text report (EXIF + Weather + Gemini pipeline) |
| `POST` | `/api/incidents/{id}/prompts/send` | **Operator / Admin** | Dispatch deduplicated verification prompt and record audit entry |
| `POST` | `/api/incidents/{id}/decisions` | **Operator / Admin** | Record human operator decision bound to frozen graph `SHA-256` hash |
| `GET` | `/api/incidents/{id}/audit/verify` | **Operator / Admin** | Recompute and verify full SHA-256 + HMAC audit chain integrity |
| `POST` | `/api/demo/reset` | **Operator / Admin** | Reset signature 3-report Railway Road demo scenario |

---

## Google Cloud & Services Integration

- **Gemini 2.5 Flash (`google-genai` SDK):** Multimodal structured claim extraction (`response_schema=GeminiExtractionResult`), offloaded via `asyncio.to_thread` with explicit timeouts (`GEMINI_TIMEOUT_SEC=15`), bounded retries (`GEMINI_MAX_RETRIES=2`), and transparent deterministic fallback.
- **Google Maps:** Real interactive Google Maps embed (`maps.google.com`) with clickable report pins and live address autocomplete geocoding.
- **Google Cloud Run + Cloud Build:** Multi-stage non-root [Dockerfile](Dockerfile) + automated [cloudbuild.yaml](cloudbuild.yaml) (runs `pytest`, builds container, deploys to `asia-south1`, scales to zero with `--min-instances 0`).
- **Google Secret Manager:** Mounts `GEMINI_API_KEY`, `OPERATOR_JWT_SECRET`, and `AUDIT_HMAC_SECRET` via `--set-secrets`.
- **Google Cloud Storage & Cloud Logging:** Private GCS media upload adapter (`backend/app/storage.py`) and native Cloud Logging JSON formatter (`backend/app/logging_config.py`).

---

## Automated Testing (92 Tests)

| Suite | File | Tests | Coverage Focus |
| :--- | :--- | :---: | :--- |
| Core E2E | `backend/tests/test_crisisproof.py` | **9** | 3-report demo states, graph hash determinism, prompt & decision audit trail, EXIF/GPS |
| Bug-Finder Inputs | `backend/tests/test_bugfinder_inputs.py` | **7** | Whitespace/empty, Tamil/Tanglish/emoji, XSS/SQLi, corrupted JPEG, 15 MB cap, bad GPS |
| Gemini & Verification | `backend/tests/test_gemini_and_verification.py` | **23** | Structured JSON, malformed output, timeout/429/503 retries, EXIF, Open-Meteo cache, graph rules |
| Security & RBAC | `backend/tests/test_security_rbac.py` | **31** | Login/logout/revoke-all, role escalation `403`, secret rotation, lockout `429`, magic-byte `415`, concurrent HMAC audit chain & DBA rewrite detection, restart persistence |
| 10 Disaster Scenarios | `backend/tests/test_scenarios_e2e.py` | **12** | 10 realistic E2E scenarios + SQLite `EXPLAIN QUERY PLAN` index checks + concurrent intake |
| Frontend + WCAG | `frontend/src/tests/crisisproof.test.tsx` | **10** | Claim badges, IST formatting, Google Maps pins, screen-reader tables/lists, Tamil/Hindi i18n, honest receipts |

---

## Accessibility (WCAG 2.2 AA)

- **Contrast Verified ($\ge 4.5:1$):** High-contrast Deep Navy (`#0F1E3C`) on Glacial Ice (`#EEF4F8`, `14.3:1`), Crimson CTA (`#C93B32`, `4.95:1` with white), Contradicted text (`#B91C1C`, `6.1:1`).
- **Keyboard & Focus:** `Skip to main content` link (`#main-content`), `3px` dual-surface `:focus-visible` outlines (Deep Navy on light cards, White on dark rail), focus reset on route switch.
- **Screen-Reader Equivalents:** Semantic `<table>` for the Evidence Graph, location provenance `<ul>` for Live Map, dynamic `<html lang="ta|hi|en">`, `role="status" aria-live="polite"` announcements, and `prefers-reduced-motion` support.

---

## Local Quick Start

```bash
# 1. Backend setup
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

# 2. Frontend build
cd frontend && npm ci && npm run build && cd ..

# 3. Run server (serves API + SPA on one port)
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

### Run All Tests & Benchmarks
```bash
python -m pytest backend/tests/ -v
cd frontend && npm run typecheck && npm test && npm run build
python scripts/benchmark_api.py --base-url http://127.0.0.1:8000 --requests 30 --concurrency 4
```

### Deploy to Google Cloud Run (Cloud Shell)
```bash
export PROJECT_ID=$(gcloud config get-value project)
export GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
bash scripts/deploy_cloud_run.sh
```

See [docs/ADR.md](docs/ADR.md) for Architecture Decision Records and [SECURITY.md](SECURITY.md) for the security disclosure policy.
