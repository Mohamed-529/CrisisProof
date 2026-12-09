<div align="center">

<img src="frontend/public/images/crisisproof-logo.png" alt="CrisisProof Logo" width="88" />

# CrisisProof

### Claim-Level Evidence Graph & Operator Co-Pilot

**From chaotic multimodal emergency reports to verifiable, evidence-backed human decisions.**

[![Live Frontend — Vercel](https://img.shields.io/badge/Live_App-Vercel-0F1E3C?style=for-the-badge&logo=vercel&logoColor=white)](https://crisis-proof-ashen.vercel.app/)
[![Live API — Render](https://img.shields.io/badge/Live_API-Render-0F1E3C?style=for-the-badge&logo=render&logoColor=white)](https://crisisproof-q73l.onrender.com/api/health)
[![AI — Gemini 2.5 Flash](https://img.shields.io/badge/AI-Gemini_2.5_Flash-C93B32?style=for-the-badge&logo=googlegemini&logoColor=white)](#google-ai--cloud-architecture)

[![Automated Tests](https://img.shields.io/badge/Tests-114_Passing-15803D?style=flat-square)](#automated-testing-114-tests)
[![Ruff Lint](https://img.shields.io/badge/Ruff-0_Errors-0F1E3C?style=flat-square)](#code-quality--static-analysis)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict_0_Errors-0F1E3C?style=flat-square)](#code-quality--static-analysis)
[![Prod CVEs](https://img.shields.io/badge/Prod_Vulnerabilities-0-15803D?style=flat-square)](#security-llm-hardening--audit-integrity)
[![Accessibility](https://img.shields.io/badge/Accessibility-WCAG_2.2_AA-0F1E3C?style=flat-square)](#accessibility-wcag-22-aa)

[Live Demo](#live-deployments--60-second-judge-walkthrough) • [Core Innovation](#why-crisisproof-exists) • [Architecture](#system-architecture) • [3-Report Demo](#signature-3-report-demonstration-inc-demo-01) • [Security](#security-llm-hardening--audit-integrity) • [API](#rest-api-reference) • [Tests](#automated-testing-114-tests) • [Quick Start](#local-quick-start)

</div>

---

## Live Deployments & 60-Second Judge Walkthrough

| Service | Live URL | Stack & Hosting |
| :--- | :--- | :--- |
| **Web Application (Citizen + EOC)** | **[https://crisis-proof-ashen.vercel.app/](https://crisis-proof-ashen.vercel.app/)** | React 19 + TypeScript + Vite + Tailwind CSS v4 on **Vercel Edge** (API proxy via `vercel.json`) |
| **Backend API & Verification Engine** | **[https://crisisproof-q73l.onrender.com](https://crisisproof-q73l.onrender.com/api/health)** | FastAPI + NetworkX + Pillow + Gemini 2.5 Flash in non-root **Docker** on **Render** |
| **Google Cloud Run Ready** | [Dockerfile](Dockerfile) · [cloudbuild.yaml](cloudbuild.yaml) | One-command CI/CD to Cloud Run (`asia-south1`) + Secret Manager + GCS + Cloud Logging |

### 60-Second Guided Evaluation
1. Open **[https://crisis-proof-ashen.vercel.app/](https://crisis-proof-ashen.vercel.app/)** and click **`How to Use`** in the top navigation bar to launch the interactive **7-step plain-language walkthrough** (navigates automatically across Citizen and Operator screens).
2. Click **`Report Incident`** to submit a live voice note, photo (with Pillow EXIF inspection), or multilingual text (`English`, `தமிழ்`, `Tamil + English`, `हिन्दी`) with real **Google Maps** + live address autocomplete.
3. Observe the honest **`Received · Pending Verification`** receipt—CrisisProof never displays a fake "Verified" badge.
4. Switch to **`Operator Workspace` → `Evidence Graph`** to inspect the live `NetworkX MultiDiGraph`, click any claim to trace `SUPPORTS` / `CONTRADICTS` / `VERIFIED_BY` edges, and open **`Decision Review`** to record a human-approved action sealed with a cryptographic `SHA-256 + HMAC` audit entry.

---

## Why CrisisProof Exists

During monsoon floods or urban disasters, Emergency Operations Centers (EOCs) are inundated with hundreds of panicked voice notes, forwarded WhatsApp photos stripped of EXIF metadata, and conflicting citizen messages. Conventional reporting tools collapse everything into a single summary or confidence score—**hiding life-critical contradictions**.

**CrisisProof's Core Technical Innovation:** Instead of generating one incident-level confidence score, every incoming multimodal report is decomposed into **individually testable atomic claims** inside a **Claim-Level Evidence Graph** (`NetworkX MultiDiGraph`), evaluated deterministically *outside* the LLM, and surfaced to a human operator with explicit evidence gaps and a tamper-evident audit chain.

| Dimension | Conventional AI Disaster Dashboards | CrisisProof |
| :--- | :--- | :--- |
| **Granularity** | Single opaque incident confidence score | Independent evidence state per atomic claim |
| **Role of LLM** | Summarizes and self-certifies truth | **Extraction only** — deterministic non-LLM engines verify |
| **Missing Proof** | Hallucinated or silently filled in | Explicit **abstention** (`UNVERIFIED` / `LOCATION_UNCONFIRMED`) |
| **Duplicates** | Inflates fake confidence via forwarded messages | Jaccard (`≥ 0.80`) `DUPLICATE_OF` detection excluded from corroboration |
| **Dispatch Safety** | Automated alerts or "Verified" citizen badges | **Zero auto-dispatch** — human operator approval + HMAC audit chain |

### Three Non-Negotiable Engineering Guardrails
1. **No Single Incident Confidence Score** — Every atomic claim independently holds one of five explicit states: `SUPPORTED`, `CONFLICTING`, `UNVERIFIED`, `LOCATION_UNCONFIRMED`, or `INSUFFICIENT_EVIDENCE`.
2. **Gemini Never Self-Certifies** — Gemini 2.5 Flash only extracts structured atomic claims inside prompt-injection fences; deterministic non-LLM engines (Pillow EXIF, Open-Meteo rainfall, Jaccard deduplication, NetworkX graph rules) determine verification states.
3. **Zero Auto-Dispatch** — Citizen receipts always show `Received · Pending Verification`. Every operational action requires explicit human operator identity, rationale, and an immutable `SHA-256 + HMAC-SHA256` audit record.

---

## System Architecture

```mermaid
flowchart LR
    A["Citizen & Field Intake<br/>Voice · Photo · Text · GPS<br/>EN · தமிழ் · Tanglish · हिन्दी"] --> B["FastAPI Security Gate<br/>Magic-Byte MIME · Rate Limit<br/>Gibberish Guard · RBAC"]
    B --> C["Gemini 2.5 Flash<br/>XML Injection Fence<br/>Schema Output + Bounded Retries<br/>Post-LLM Sanitizer"]
    B --> D["Deterministic Verification<br/>Pillow EXIF Metadata<br/>Open-Meteo 5m TTL Cache<br/>Jaccard Duplicate Filter"]
    C --> E["Claim-Level Evidence Graph<br/>NetworkX MultiDiGraph<br/>Deterministic SHA-256 Seal"]
    D --> E
    E --> F["Operator Co-Pilot<br/>Contradiction Alerts<br/>Deduplicated 1-Click Prompts<br/>Grounded Recommendations"]
    F --> G["Human Decision Console<br/>Operator Identity + Rationale<br/>Zero Auto-Dispatch"]
    G --> H["Tamper-Evident Audit Chain<br/>SQLite WAL / Cloud SQL<br/>Serialized SHA-256 + HMAC<br/>GCS Media Storage"]
```

---

## Signature 3-Report Demonstration (`INC-DEMO-01`)

Three chaotic reports arrive for the *Railway Road Monsoon Flooding* corridor:

| Report ID | Modality | Raw Citizen / Volunteer Input |
| :--- | :--- | :--- |
| **`RPT-01`** | Voice Note | *"Water is chest-deep near Railway Road, 10 houses are submerged, road is completely blocked!"* |
| **`RPT-02`** | Photo Upload | Knee-deep standing water on asphalt road; **EXIF timestamp 10m ago**, **no GPS EXIF**, no visible street sign |
| **`RPT-03`** | Text Message | *"Just drove past Railway Road north end, traffic is moving slowly, road is passable."* |

### Resulting Independent Claim-Level Evidence States

| Claim ID | Atomic Claim | Evidence State | Deterministic Rationale |
| :--- | :--- | :--- | :--- |
| **`CLM-01`** | Road has visible standing water accumulation | **`SUPPORTED`** | Corroborated by `RPT-01` (voice) + `RPT-02` (direct visual) + EXIF timestamp `PASS` |
| **`CLM-02`** | Water depth is chest-deep & road is completely blocked | **`CONFLICTING`** | Direct contradiction: `RPT-01` (`SUPPORTS`) vs. `RPT-03` (`CONTRADICTS`) |
| **`CLM-03`** | 10 nearby homes are submerged / flooded | **`UNVERIFIED`** | Mentioned in `RPT-01` only; zero visual or secondary proof → **System Abstains** |
| **`CLM-04`** | Incident is located at Railway Road | **`LOCATION_UNCONFIRMED`** | Photo lacks GPS EXIF and readable street sign → **Location Unconfirmed** |

Instead of blindly dispatching an ambulance or boat, the Operator Co-Pilot flags the passability contradiction and missing GPS provenance, generates a deduplicated 1-click verification prompt, and recommends dispatching a local visual scout pending explicit human approval.

---

## Complete Application Blueprint (Mobile + Desktop Responsive)

| Screen | Persona | Key Interactive Capabilities |
| :--- | :--- | :--- |
| **00 · Editorial Home** | Public / Judges | Split-hero civic intelligence overview, live multilingual switcher, real aerial flood imagery, instant **0ms** load, and **`How to Use`** 7-step interactive guided tour |
| **01 · Public Emergency Reporting** | Citizen | Full-width distraction-free intake (no operator sidebar); real **EN / தமிழ் / Tamil+EN / हिन्दी** UI translations; Web Audio API 24-bar `MediaRecorder` visualizer; Photo EXIF scanline; **Google Maps** + live address autocomplete; gibberish input blocker |
| **02 · Confirmation Receipt** | Citizen | Honest `Received · Pending Verification` status, immutable Report ID, IST timestamp, verbatim evidence preservation, `EXTRACT → PARSE → INDEX` claim rail |
| **03 · Operations Overview** | Operator | Clickable KPI cards (zero single incident confidence score), claim-state breakdown bars, live `/api/metrics` telemetry strip, Google Maps preview, IST Command Event Log |
| **04 · Live Situation Map** | Operator | Full-bleed interactive **Google Maps** with clickable `RPT-01..N` pins, Confirmed GPS vs. Unconfirmed Zone toggles, modality filters, Open-Meteo rainfall telemetry, slide-over drawer |
| **05 · Triage Inbox** | Operator | Clickable modality counters, sortable/searchable **TanStack Table**, `DUPLICATE_OF` badges (Jaccard ≥ 0.80), right-side verbatim preview pane |
| **06 · Incident Workspace** | Operator | 3-column investigation workspace linking Atomic Claims ↔ Event Timeline ↔ Claim Evidence Brief (*What Is Proven* vs. *What Cannot Be Inferred*) |
| **07 · Claim-Level Evidence Graph** | Operator | Interactive pan/zoom dot-grid `NetworkX` graph, relation filter pills (`SUPPORTS`, `CONTRADICTS`, `MENTIONS`, `VERIFIED_BY`), subgraph dimming, Provenance Inspector, WCAG screen-reader table |
| **08 · Evidence Inspector** | Operator | Evidence Source Tree (`RPT-01..N`), forensic photo viewer, Pillow EXIF metadata table, extraction engine indicator (`Gemini 2.5 Flash` vs. `Offline Fallback`), scoped verification conclusion |
| **09 · Decision Review & Audit Trail** | Operator | Deduplicated 1-click Verification Prompts, grounded Action Recommendations, Human Action Console (Duty Operator + Rationale required), cryptographic `AUD-XXXXXX` timeline |

---

## Security, LLM Hardening & Audit Integrity

- **Role-Based Access Control (`backend/app/security.py`):**
  - HMAC-SHA256 signed JWT tokens (`jti` + `ver`) separating **`citizen`**, **`operator`**, and **`admin`** roles.
  - Citizens are blocked (`403`) from operator decisions, prompt dispatches, and incident creation; operators are blocked (`403`) from admin-only `POST /api/auth/revoke-all`.
  - **Restart-Persistent State:** Revoked tokens (`revoked_tokens`), global version cutoffs (`security_state`), and brute-force lockouts (`login_failures`, 5 attempts / 5 min → `429`) persist in SQLite across restarts.
  - **Zero-Downtime Secret Rotation:** Supports `OPERATOR_JWT_SECRET_PREVIOUS` dual-key rollover and immediate cutover invalidation.
- **LLM & Prompt-Injection Hardening (`backend/app/gemini_extractor.py`):**
  - Untrusted citizen text is fenced inside `<untrusted_citizen_report>` XML tags with explicit system instructions to ignore override payloads.
  - Deterministic post-LLM `sanitize_extraction_result()` strips unsafe `canonical_key` characters, clamps `stance` enums, caps claims at 12 (LLM flood DoS prevention), and forces `visible_street_sign=False` on non-photo inputs.
- **File & API Hardening (`backend/app/validators.py`, `backend/app/main.py`):**
  - Binary **magic-byte inspection** (`JPEG`, `PNG`, `WEBP`, `WAV`, `MP3`, `OGG`, `WEBM`) blocks MIME-spoofed `.exe`, `ELF`, HTML/XSS, and PHP payloads (`415`).
  - 15 MB upload cap (`413`), per-IP write rate limiting (`429`), multilingual-safe gibberish filter (`422`), path-traversal protection, parameterized SQL queries, and strict HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Request-ID`).
- **Tamper-Evident Audit Chain (`backend/app/database.py`):**
  - Serialized (`threading.Lock` + `BEGIN IMMEDIATE`) monotonic `seq_no` + SHA-256 `prev_entry_hash → entry_hash` chain + full-payload `HMAC-SHA256` (`AUDIT_HMAC_SECRET`).
  - `GET /api/incidents/{id}/audit/verify` detects field edits, deleted rows, reordered rows, and full-table DBA rewrites.

---

## Project Structure

```text
CrisisProof/
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI routes, RBAC dependencies, security headers, SPA serving
│   │   ├── config.py                # Typed @lru_cache Settings (CORS, secrets, timeouts, storage)
│   │   ├── models.py                # Pydantic v2 schemas (claims, graph, co-pilot, auth, metrics)
│   │   ├── database.py              # SQLite WAL + indexes + serialized SHA-256/HMAC audit chain
│   │   ├── security.py              # JWT RBAC, persistent revocation/lockout, magic-byte MIME check
│   │   ├── gemini_extractor.py      # Gemini 2.5 Flash + XML injection fence + sanitizer + fallback
│   │   ├── verification_engine.py   # Pillow EXIF parser + Open-Meteo rainfall cross-check (5m cache)
│   │   ├── evidence_graph.py        # NetworkX MultiDiGraph + Jaccard dedup + SHA-256 graph seal
│   │   ├── copilot.py               # Contradiction alerts, deduplicated prompts, grounded actions
│   │   ├── validators.py            # Multilingual-safe gibberish, coordinate & length validators
│   │   ├── storage.py               # Google Cloud Storage (GCS) adapter with local fallback
│   │   └── logging_config.py        # Google Cloud Logging–compatible structured JSON logs
│   └── tests/                       # 100 automated pytest tests across 6 specialized suites
├── frontend/
│   ├── public/images/               # Custom CrisisProof logo + web-optimized hero flood visuals
│   ├── src/
│   │   ├── App.tsx                  # Instant 0ms tab switching, skeleton loader, hash routing
│   │   ├── pages/                   # HomePage + 9 Citizen & EOC Operator screens
│   │   ├── components/              # GeoMapCanvas (Google Maps), GuidedTour, CitizenReceiptView, UI
│   │   ├── data/                    # Multilingual i18n dictionary (EN, தமிழ், Tanglish, हिन्दी)
│   │   ├── api/client.ts            # Typed REST API client
│   │   └── tests/                   # 14 Vitest + Testing Library unit & WCAG tests
│   └── vercel.json                  # Vercel Edge API/upload rewrites + SPA fallback
├── docs/ADR.md                      # Architecture Decision Records
├── scripts/                         # Cloud Run deploy script & concurrent p95 benchmark tool
├── Dockerfile                       # Multi-stage Node 22 + Python 3.12 non-root production container
├── cloudbuild.yaml                  # Automated Cloud Build CI/CD pipeline
├── SECURITY.md                      # Threat model & responsible disclosure policy
└── pyproject.toml                   # Ruff & pytest configuration
```

---

## REST API Reference

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Service health, Gemini readiness, version, and storage backend status |
| `GET` | `/api/metrics` | Public | Real-time verification telemetry (reports, duplicates, supported %, `p95_api_ms`) |
| `POST` | `/api/auth/login` | Public | Issue signed JWT for `citizen`, `operator`, or `admin` (brute-force protected) |
| `POST` | `/api/auth/logout` | Authenticated | Persist token `jti` revocation immediately |
| `POST` | `/api/auth/revoke-all` | **Admin Only** | Globally invalidate all previously issued session tokens |
| `GET` | `/api/incidents` | Public | Single-query indexed incident listing with report & claim aggregates |
| `POST` | `/api/incidents` | **Operator / Admin** | Create a new incident workspace |
| `GET` | `/api/incidents/{id}` | Public | Hydrated incident: reports, claims, NetworkX graph, Co-Pilot, and audit trail |
| `POST` | `/api/incidents/{id}/reports` | Public / Citizen | Submit multimodal Voice/Photo/Text report (EXIF + Weather + Gemini pipeline) |
| `POST` | `/api/incidents/{id}/prompts/send` | **Operator / Admin** | Dispatch deduplicated verification prompt and append signed audit entry |
| `POST` | `/api/incidents/{id}/decisions` | **Operator / Admin** | Record human operator decision bound to frozen `graph_hash` |
| `GET` | `/api/incidents/{id}/audit/verify` | **Operator / Admin** | Recompute and verify full SHA-256 + HMAC audit chain integrity |
| `POST` | `/api/demo/reset` | **Operator / Admin** | Reset signature 3-report Railway Road demo scenario |

---

## Google AI & Cloud Architecture

- **Gemini 2.5 Flash (`google-genai` SDK):** Native multimodal claim extraction (`response_schema=GeminiExtractionResult`) offloaded via `asyncio.to_thread` with explicit timeouts (`GEMINI_TIMEOUT_SEC=15`), bounded retries (`GEMINI_MAX_RETRIES=2`), and deterministic offline fallback.
- **Google Maps:** Real interactive Google Maps embed (`maps.google.com`) with clickable report pins and live address autocomplete geocoding.
- **Google Cloud Run + Cloud Build:** Multi-stage non-root [Dockerfile](Dockerfile) + [cloudbuild.yaml](cloudbuild.yaml) executing `pytest`, container build, and zero-scale deployment (`--min-instances 0`, `asia-south1`).
- **Google Secret Manager, GCS & Cloud Logging:** Ready for `GEMINI_API_KEY`, `OPERATOR_JWT_SECRET`, and `AUDIT_HMAC_SECRET` secret mounts, private GCS media storage (`backend/app/storage.py`), and structured JSON Cloud Logging (`backend/app/logging_config.py`).

---

## Automated Testing (114 Tests)

| Suite | File | Tests | Verification Focus |
| :--- | :--- | :---: | :--- |
| **Core E2E** | `backend/tests/test_crisisproof.py` | **9** | 3-report demo states, graph hash determinism, prompt/decision audit trail, EXIF/GPS |
| **Bug-Finder Inputs** | `backend/tests/test_bugfinder_inputs.py` | **7** | Empty/whitespace, Tamil/Tanglish/emoji, XSS/SQLi, corrupted JPEG, 15 MB cap, invalid GPS |
| **Gemini & Verification** | `backend/tests/test_gemini_and_verification.py` | **23** | Structured JSON, malformed output, timeout/429/503 retries, EXIF, Open-Meteo TTL cache, graph rules |
| **Security & RBAC** | `backend/tests/test_security_rbac.py` | **31** | Login/logout/revoke-all, role escalation `403`, secret rotation, lockout `429`, magic-byte `415`, concurrent HMAC audit chain, restart persistence |
| **10 Disaster Scenarios** | `backend/tests/test_scenarios_e2e.py` | **12** | 10 realistic field scenarios + SQLite `EXPLAIN QUERY PLAN` index checks + concurrent intake |
| **LLM & OWASP Audit** | `backend/tests/test_llm_and_owasp_audit.py` | **18** | Prompt-injection fencing, post-LLM sanitizer & claim-flood DoS cap, secret/sink scan, path traversal, gibberish accuracy |
| **Frontend & WCAG** | `frontend/src/tests/crisisproof.test.tsx` | **14** | Claim badges, IST formatting, Google Maps pins, screen-reader tables/lists, Tamil/Hindi i18n, honest receipts, guided tour |

---

## Code Quality & Static Analysis

- **Python Linting (`Ruff`):** `ruff check backend/` → **`0` errors** (`E`, `F`, `W`, `I`, `B`, `UP`, `S` rules in [pyproject.toml](pyproject.toml)).
- **TypeScript Strict Mode:** `tsc --noEmit` → **`0` errors**.
- **Production Bundle & Dependency Hygiene:** Vite production build (`391 kB` JS / `112 kB` gzipped, zero warnings); `npm audit --omit=dev` → **`0` vulnerabilities**.
- **Continuous Integration:** [.github/workflows/ci.yml](.github/workflows/ci.yml) runs `ruff`, `pytest`, `tsc`, `vitest`, and `vite build` on every push and pull request.

---

## Accessibility (WCAG 2.2 AA)

- **Verified Contrast ($\ge 4.5:1$):** Deep Navy (`#0F1E3C`) on Glacial Ice (`#EEF4F8`, `14.3:1`), Crimson CTA (`#C93B32`, `4.95:1` with white), Contradicted text (`#B91C1C`, `6.1:1`).
- **Keyboard & Focus Navigation:** `Skip to main content` link (`#main-content`), `3px` dual-surface `:focus-visible` outlines, full keyboard traversal across the Guided Tour (`Esc`, arrows) and Evidence Graph.
- **Screen-Reader Parity:** Semantic `<table>` equivalent for the interactive Evidence Graph, location provenance `<ul>` for Google Maps, dynamic `<html lang="ta|hi|en">`, `aria-live="polite"` status announcements, and `prefers-reduced-motion` support.

---

## Local Quick Start

```bash
# 1. Clone & configure Python backend
git clone https://github.com/Mohamed-529/CrisisProof.git
cd CrisisProof
python -m venv .venv
source .venv/bin/activate              # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt

# 2. Build frontend (React + Vite + Tailwind)
cd frontend && npm ci && npm run build && cd ..

# 3. Optional: enable live Gemini 2.5 Flash (works cleanly with offline fallback if omitted)
export GEMINI_API_KEY="YOUR_GEMINI_API_KEY"

# 4. Run full-stack app (API + SPA on one port)
uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

### Run Verification Suite & Benchmarks
```bash
ruff check backend/
python -m pytest backend/tests/ -v
cd frontend && npm run typecheck && npm test && npm run build
python scripts/benchmark_api.py --base-url http://127.0.0.1:8000 --requests 30 --concurrency 4
```

### Deploy to Google Cloud Run
```bash
export PROJECT_ID=$(gcloud config get-value project)
export GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
bash scripts/deploy_cloud_run.sh
```

---

## Documentation

- **Architecture Decision Records:** [docs/ADR.md](docs/ADR.md)
- **Security Policy & Threat Model:** [SECURITY.md](SECURITY.md)
