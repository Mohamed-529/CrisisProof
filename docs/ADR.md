# CrisisProof — Architecture Decision Records (ADRs)

## ADR-001: Claim-Level Evidence Graph over Single Incident Confidence Score
- **Status:** Accepted
- **Context:** Traditional disaster dashboards collapse conflicting citizen reports into one summary or single confidence score, hiding critical contradictions (e.g., road blocked vs. road passable).
- **Decision:** Decompose every multimodal report into atomic claims stored in a NetworkX `MultiDiGraph` linking Reports, Atomic Claims, and Deterministic Checks (`SUPPORTS`, `CONTRADICTS`, `MENTIONS`, `DUPLICATE_OF`, `VERIFIED_BY`). Every claim computes an independent state (`SUPPORTED`, `CONFLICTING`, `UNVERIFIED`, `LOCATION_UNCONFIRMED`, `INSUFFICIENT_EVIDENCE`).
- **Consequences:** Operators immediately see what is proven vs. missing; Gemini never self-certifies.

## ADR-002: Deterministic Verification + Bounded Gemini Resilience
- **Status:** Accepted
- **Context:** LLM calls can hallucinate, time out, or hit rate limits during crisis spikes.
- **Decision:** Restrict Gemini 2.5 Flash strictly to structured claim decomposition (`response_schema=GeminiExtractionResult`) executed via non-blocking worker threads with explicit timeouts (`GEMINI_TIMEOUT_SEC`) and bounded exponential retries. All verification checks (Pillow EXIF timestamp/GPS inspection, Open-Meteo rainfall cross-check, Jaccard duplicate exclusion) run deterministically outside the LLM.
- **Consequences:** Reliable degradation to a clearly labeled deterministic fallback when Gemini is unavailable.

## ADR-003: Append-Only Cryptographic Audit Chain & Zero Auto-Dispatch
- **Status:** Accepted
- **Context:** Emergency resource dispatch is life-critical and requires human accountability.
- **Decision:** Every operator action requires explicit Duty Operator identity + rationale and writes an audit record containing the frozen 16-char `graph_hash`, `claim_states_snapshot`, and a full 64-char SHA-256 `prev_entry_hash` -> `entry_hash` chain verifiable via `GET /api/incidents/{id}/audit/verify`.
- **Consequences:** Silent tampering with historical decisions is cryptographically detectable.

## ADR-004: Role-Based Access Control (RBAC) & Magic-Byte File Validation
- **Status:** Accepted
- **Context:** Citizens submit untrusted media while only verified operators may record decisions or send verification prompts.
- **Decision:** Implement HMAC-SHA256 signed session tokens with `citizen`, `operator`, and `admin` roles (`backend/app/security.py`), enforce magic-byte binary header inspection on all uploaded media, and configure Google Secret Manager + Cloud Storage in `cloudbuild.yaml`.
- **Consequences:** Prevents citizen privilege escalation, MIME spoofing, and hardcoded credentials.
