export type ReportModality = 'voice' | 'photo' | 'text';

export type EvidenceState =
  | 'SUPPORTED'
  | 'CONFLICTING'
  | 'UNVERIFIED'
  | 'LOCATION_UNCONFIRMED'
  | 'INSUFFICIENT_EVIDENCE';

export type EdgeRelation =
  | 'SUPPORTS'
  | 'CONTRADICTS'
  | 'MENTIONS'
  | 'DUPLICATE_OF'
  | 'VERIFIED_BY';

export type ClaimCategory =
  | 'hazard'
  | 'severity'
  | 'impact'
  | 'location'
  | 'accessibility'
  | 'other';

export interface ExifMetadata {
  has_exif: boolean;
  timestamp: string | null;
  timestamp_age_minutes: number | null;
  has_gps: boolean;
  latitude: number | null;
  longitude: number | null;
  camera_model: string | null;
  image_width: number | null;
  image_height: number | null;
  notes: string[];
}

export interface DeterministicCheck {
  id: string;
  check_type: string;
  status: 'PASS' | 'WARN' | 'MISSING' | 'UNAVAILABLE' | string;
  summary: string;
  limitation: string;
  details: Record<string, string | number | boolean | null>;
  checked_at: string;
}

export interface ReportRecord {
  id: string;
  incident_id: string;
  modality: ReportModality;
  reporter_role: string;
  reporter_name: string;
  language: string;
  raw_text: string;
  transcript: string | null;
  visual_observations: string | null;
  location_hint: string | null;
  latitude: number | null;
  longitude: number | null;
  media_filename: string | null;
  media_url: string | null;
  exif: ExifMetadata | null;
  extraction_engine: string;
  submitted_at: string;
}

export interface ClaimRecord {
  id: string;
  incident_id: string;
  canonical_key: string;
  text: string;
  category: ClaimCategory;
  evidence_state: EvidenceState;
  state_rationale: string;
  abstention_reason: string | null;
  supporting_report_ids: string[];
  contradicting_report_ids: string[];
  mentioning_report_ids: string[];
  deterministic_checks: DeterministicCheck[];
  what_is_proven: string;
  what_is_missing: string;
  updated_at: string;
}

export interface GraphNode {
  id: string;
  node_type: 'claim' | 'report' | 'verification' | string;
  label: string;
  subtitle: string;
  status: string;
  modality: string | null;
  category: string | null;
  metadata: Record<string, string | number | boolean | null>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  relation: EdgeRelation;
  rationale: string;
}

export interface EvidenceGraphPayload {
  nodes: GraphNode[];
  edges: GraphEdge[];
  graph_hash: string;
  stats: Record<string, number>;
}

export interface VerificationPrompt {
  id: string;
  title: string;
  target_reports: string[];
  prompt_text: string;
  reason: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW' | string;
  sent: boolean;
}

export interface CopilotAlert {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO' | string;
  title: string;
  detail: string;
  related_claim_ids: string[];
}

export interface RecommendedAction {
  id: string;
  title: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW' | string;
  action_type: string;
  rationale: string;
  grounded_in_claim_ids: string[];
  uncertainty_caveat: string;
  requires_human_approval: boolean;
}

export interface CopilotSummary {
  headline: string;
  safety_notice: string;
  alerts: CopilotAlert[];
  evidence_gaps: string[];
  verification_prompts: VerificationPrompt[];
  recommended_actions: string[];
  structured_actions?: RecommendedAction[];
}

export interface AuditRecord {
  id: string;
  incident_id: string;
  operator_name: string;
  action_type: string;
  action_label: string;
  operator_notes: string;
  graph_hash: string;
  claim_states_snapshot: Record<string, string>;
  evidence_gaps_at_decision: string[];
  prev_entry_hash?: string;
  entry_hash?: string;
  created_at: string;
}

export interface SystemMetricsResponse {
  incidents_total: number;
  reports_processed: number;
  duplicates_detected: number;
  claims_total: number;
  claims_supported_pct: number;
  claims_requiring_review_pct: number;
  gemini_live_extractions: number;
  fallback_extractions: number;
  gemini_fallback_rate_pct: number;
  deterministic_checks_run: number;
  audit_decisions_recorded: number;
  avg_verification_ms: number;
  p95_api_ms: number;
}

export interface AuditIntegrityResponse {
  incident_id: string;
  entries_checked: number;
  intact: boolean;
  tampered_entry_ids: string[];
  head_hash: string;
}

export interface IncidentSummary {
  id: string;
  title: string;
  region: string;
  created_at: string;
  report_count: number;
  claim_count: number;
  conflict_count: number;
  unverified_count: number;
}

export interface IncidentDetailResponse {
  incident: IncidentSummary;
  reports: ReportRecord[];
  claims: ClaimRecord[];
  graph: EvidenceGraphPayload;
  copilot: CopilotSummary;
  audit_trail: AuditRecord[];
  gemini_configured: boolean;
}
