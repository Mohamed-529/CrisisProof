from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ReportModality(str, Enum):
    VOICE = "voice"
    PHOTO = "photo"
    TEXT = "text"


class EvidenceState(str, Enum):
    SUPPORTED = "SUPPORTED"
    CONFLICTING = "CONFLICTING"
    UNVERIFIED = "UNVERIFIED"
    LOCATION_UNCONFIRMED = "LOCATION_UNCONFIRMED"
    INSUFFICIENT_EVIDENCE = "INSUFFICIENT_EVIDENCE"


class EdgeRelation(str, Enum):
    SUPPORTS = "SUPPORTS"
    CONTRADICTS = "CONTRADICTS"
    MENTIONS = "MENTIONS"
    DUPLICATE_OF = "DUPLICATE_OF"
    VERIFIED_BY = "VERIFIED_BY"


class ClaimCategory(str, Enum):
    HAZARD = "hazard"
    SEVERITY = "severity"
    IMPACT = "impact"
    LOCATION = "location"
    ACCESSIBILITY = "accessibility"
    OTHER = "other"


class ExifMetadata(BaseModel):
    has_exif: bool = False
    timestamp: Optional[str] = None
    timestamp_age_minutes: Optional[int] = None
    has_gps: bool = False
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    camera_model: Optional[str] = None
    image_width: Optional[int] = None
    image_height: Optional[int] = None
    notes: List[str] = Field(default_factory=list)


class DeterministicCheck(BaseModel):
    id: str
    check_type: str  # "exif_metadata", "weather_cross_check", "geocoding_check", "visual_scope_limit"
    status: str  # "PASS", "WARN", "MISSING", "UNAVAILABLE"
    summary: str
    limitation: str
    details: Dict[str, Any] = Field(default_factory=dict)
    checked_at: str


class ReportRecord(BaseModel):
    id: str
    incident_id: str
    modality: ReportModality
    reporter_role: str = "Citizen"
    reporter_name: str = "Anonymous"
    language: str = "en"
    raw_text: str = ""
    transcript: Optional[str] = None
    visual_observations: Optional[str] = None
    location_hint: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    media_filename: Optional[str] = None
    media_url: Optional[str] = None
    exif: Optional[ExifMetadata] = None
    extraction_engine: str = "gemini-2.5-flash"
    submitted_at: str


class ClaimRecord(BaseModel):
    id: str
    incident_id: str
    canonical_key: str
    text: str
    category: ClaimCategory
    evidence_state: EvidenceState
    state_rationale: str
    abstention_reason: Optional[str] = None
    supporting_report_ids: List[str] = Field(default_factory=list)
    contradicting_report_ids: List[str] = Field(default_factory=list)
    mentioning_report_ids: List[str] = Field(default_factory=list)
    deterministic_checks: List[DeterministicCheck] = Field(default_factory=list)
    what_is_proven: str = ""
    what_is_missing: str = ""
    updated_at: str


class GraphNode(BaseModel):
    id: str
    node_type: str  # "claim", "report", "verification"
    label: str
    subtitle: str = ""
    status: str = ""
    modality: Optional[str] = None
    category: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    relation: EdgeRelation
    rationale: str = ""


class EvidenceGraphPayload(BaseModel):
    nodes: List[GraphNode]
    edges: List[GraphEdge]
    graph_hash: str
    stats: Dict[str, int]


class VerificationPrompt(BaseModel):
    id: str
    title: str
    target_reports: List[str]
    prompt_text: str
    reason: str
    priority: str  # "HIGH", "MEDIUM", "LOW"
    sent: bool = False


class CopilotAlert(BaseModel):
    id: str
    severity: str  # "CRITICAL", "WARNING", "INFO"
    title: str
    detail: str
    related_claim_ids: List[str] = Field(default_factory=list)


class RecommendedAction(BaseModel):
    id: str
    title: str
    priority: str  # "HIGH", "MEDIUM", "LOW"
    action_type: str
    rationale: str
    grounded_in_claim_ids: List[str] = Field(default_factory=list)
    uncertainty_caveat: str
    requires_human_approval: bool = True


class CopilotSummary(BaseModel):
    headline: str
    safety_notice: str = (
        "Human-in-the-Loop Advisory Only: CrisisProof never auto-dispatches "
        "emergency services and does not certify unverified claims."
    )
    alerts: List[CopilotAlert] = Field(default_factory=list)
    evidence_gaps: List[str] = Field(default_factory=list)
    verification_prompts: List[VerificationPrompt] = Field(default_factory=list)
    recommended_actions: List[str] = Field(default_factory=list)
    structured_actions: List[RecommendedAction] = Field(default_factory=list)


class AuditRecord(BaseModel):
    id: str
    incident_id: str
    operator_name: str
    action_type: str
    action_label: str
    operator_notes: str
    graph_hash: str
    claim_states_snapshot: Dict[str, str]
    evidence_gaps_at_decision: List[str]
    prev_entry_hash: str = "GENESIS"
    entry_hash: str = ""
    created_at: str


class AuthLoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=80)
    access_code: str = Field(..., min_length=3, max_length=120)
    role: str = Field(default="operator")  # "citizen" | "operator" | "admin"


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    role: str
    expires_in: int


class AuditIntegrityResponse(BaseModel):
    incident_id: str
    entries_checked: int
    intact: bool
    tampered_entry_ids: List[str] = Field(default_factory=list)
    head_hash: str


class SystemMetricsResponse(BaseModel):
    incidents_total: int
    reports_processed: int
    duplicates_detected: int
    claims_total: int
    claims_supported_pct: float
    claims_requiring_review_pct: float
    gemini_live_extractions: int
    fallback_extractions: int
    gemini_fallback_rate_pct: float
    deterministic_checks_run: int
    audit_decisions_recorded: int
    avg_verification_ms: float
    p95_api_ms: float


class IncidentSummary(BaseModel):
    id: str
    title: str
    region: str
    created_at: str
    report_count: int = 0
    claim_count: int = 0
    conflict_count: int = 0
    unverified_count: int = 0


class IncidentDetailResponse(BaseModel):
    incident: IncidentSummary
    reports: List[ReportRecord]
    claims: List[ClaimRecord]
    graph: EvidenceGraphPayload
    copilot: CopilotSummary
    audit_trail: List[AuditRecord]
    gemini_configured: bool


class CreateIncidentRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=160)
    region: str = Field(default="Chennai, Tamil Nadu", max_length=120)


class OperatorDecisionRequest(BaseModel):
    operator_name: str = Field(default="EOC Duty Officer", min_length=2, max_length=80)
    action_type: str = Field(..., min_length=2, max_length=80)
    action_label: str = Field(..., min_length=3, max_length=200)
    operator_notes: str = Field(default="", max_length=1000)


class SendPromptRequest(BaseModel):
    prompt_id: str
    operator_name: str = Field(default="EOC Duty Officer")


# Structured output schema for Gemini extraction
class ExtractedAtomicClaim(BaseModel):
    canonical_key: str = Field(
        description="Short snake_case key representing the atomic proposition, e.g., road_water_accumulation, road_blocked_chest_deep, homes_submerged_10, location_railway_road"
    )
    claim_text: str = Field(
        description="Single atomic, testable statement extracted strictly from the input."
    )
    category: ClaimCategory
    stance: str = Field(
        description="One of: SUPPORTS, CONTRADICTS, MENTIONS. Use SUPPORTS only if directly observed or explicitly asserted as true by this source; CONTRADICTS if this source explicitly negates an existing claim; MENTIONS for secondary/unobserved assertions."
    )
    evidence_scope: str = Field(
        description="Exactly what this report demonstrates (and does not demonstrate) for this claim."
    )


class GeminiExtractionResult(BaseModel):
    transcript: Optional[str] = Field(
        default=None,
        description="Verbatim or translated English transcript if input is audio/voice.",
    )
    visual_observations: Optional[str] = Field(
        default=None,
        description="Objective visual facts visible in the image ONLY (no guessing location or unseen areas).",
    )
    detected_location_text: Optional[str] = Field(
        default=None,
        description="Any street or area name explicitly spoken, written, or visible on a sign.",
    )
    visible_street_sign: bool = Field(
        default=False,
        description="True ONLY if a readable street sign or unmistakable landmark is visibly present in an image.",
    )
    claims: List[ExtractedAtomicClaim] = Field(default_factory=list)
