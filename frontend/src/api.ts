import type {
  AuditIntegrityResponse,
  IncidentDetailResponse,
  IncidentSummary,
  ReportModality,
  SystemMetricsResponse,
} from './types';

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token =
    typeof window !== 'undefined'
      ? window.sessionStorage?.getItem('crisisproof_operator_token')
      : null;
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed with status ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchIncidents(): Promise<IncidentSummary[]> {
  const res = await fetch('/api/incidents');
  return handleResponse<IncidentSummary[]>(res);
}

export async function fetchIncidentDetail(
  incidentId: string
): Promise<IncidentDetailResponse> {
  const res = await fetch(`/api/incidents/${encodeURIComponent(incidentId)}`);
  return handleResponse<IncidentDetailResponse>(res);
}

export async function createIncident(
  title: string,
  region: string
): Promise<IncidentDetailResponse> {
  const res = await fetch('/api/incidents', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ title, region }),
  });
  return handleResponse<IncidentDetailResponse>(res);
}

export async function resetSignatureDemo(): Promise<IncidentDetailResponse> {
  const res = await fetch('/api/demo/reset', {
    method: 'POST',
    headers: authHeaders(),
  });
  return handleResponse<IncidentDetailResponse>(res);
}

export interface SubmitReportParams {
  incidentId: string;
  modality: ReportModality;
  rawText: string;
  reporterRole: string;
  reporterName: string;
  language: string;
  locationHint?: string;
  latitude?: number | null;
  longitude?: number | null;
  file?: File | null;
}

export async function submitReport(
  params: SubmitReportParams
): Promise<IncidentDetailResponse> {
  const form = new FormData();
  form.append('modality', params.modality);
  form.append('raw_text', params.rawText);
  form.append('reporter_role', params.reporterRole);
  form.append('reporter_name', params.reporterName);
  form.append('language', params.language);
  if (params.locationHint) {
    form.append('location_hint', params.locationHint);
  }
  if (params.latitude !== undefined && params.latitude !== null) {
    form.append('latitude', String(params.latitude));
  }
  if (params.longitude !== undefined && params.longitude !== null) {
    form.append('longitude', String(params.longitude));
  }
  if (params.file) {
    form.append('file', params.file);
  }

  const res = await fetch(
    `/api/incidents/${encodeURIComponent(params.incidentId)}/reports`,
    {
      method: 'POST',
      body: form,
    }
  );
  return handleResponse<IncidentDetailResponse>(res);
}

export async function sendVerificationPrompt(
  incidentId: string,
  promptId: string,
  operatorName: string
): Promise<IncidentDetailResponse> {
  const res = await fetch(
    `/api/incidents/${encodeURIComponent(incidentId)}/prompts/send`,
    {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ prompt_id: promptId, operator_name: operatorName }),
    }
  );
  return handleResponse<IncidentDetailResponse>(res);
}

export async function recordOperatorDecision(
  incidentId: string,
  payload: {
    operator_name: string;
    action_type: string;
    action_label: string;
    operator_notes: string;
  }
): Promise<IncidentDetailResponse> {
  const res = await fetch(
    `/api/incidents/${encodeURIComponent(incidentId)}/decisions`,
    {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    }
  );
  return handleResponse<IncidentDetailResponse>(res);
}

export async function fetchSystemMetrics(): Promise<SystemMetricsResponse> {
  const res = await fetch('/api/metrics');
  return handleResponse<SystemMetricsResponse>(res);
}

export async function verifyAuditIntegrity(
  incidentId: string
): Promise<AuditIntegrityResponse> {
  const res = await fetch(
    `/api/incidents/${encodeURIComponent(incidentId)}/audit/verify`,
    { headers: authHeaders() }
  );
  return handleResponse<AuditIntegrityResponse>(res);
}
