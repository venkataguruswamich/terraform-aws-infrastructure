import type {
  AuditEntry,
  CloudFilter,
  DeepProbe,
  EnvFilter,
  IncidentItem,
  OverviewResponse,
  RangeFilter,
} from './types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

function authHeaders(apiKey?: string): HeadersInit {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey?.trim()) headers['X-API-Key'] = apiKey.trim();
  return headers;
}

export async function fetchOverview(
  cloud: CloudFilter,
  env: EnvFilter,
  range: RangeFilter
): Promise<OverviewResponse> {
  const res = await fetch(`${API_BASE}/api/overview?cloud=${cloud}&env=${env}&range=${range}`);
  if (!res.ok) throw new Error('Failed to load overview');
  return res.json();
}

export async function fetchIncidents(severity = 'ALL', cloud = 'ALL'): Promise<{ incidents: IncidentItem[]; open_count: number }> {
  const res = await fetch(`${API_BASE}/api/v1/incidents?severity=${severity}&cloud=${cloud}`);
  if (!res.ok) throw new Error('Failed to load incidents');
  return res.json();
}

export async function ackIncident(id: string, apiKey?: string): Promise<{ incident: IncidentItem }> {
  const res = await fetch(`${API_BASE}/api/v1/incidents/${encodeURIComponent(id)}/ack`, {
    method: 'POST',
    headers: authHeaders(apiKey),
  });
  if (!res.ok) throw new Error(`Ack failed (${res.status})`);
  return res.json();
}

export async function fetchAuditLogs(): Promise<{ audit_logs: AuditEntry[] }> {
  const res = await fetch(`${API_BASE}/api/v1/audit-logs`);
  if (!res.ok) throw new Error('Failed to load audit logs');
  return res.json();
}

export async function fetchDeepHealth(): Promise<{ overall_status: string; probes: DeepProbe[] }> {
  const res = await fetch(`${API_BASE}/api/v1/health/deep`);
  if (!res.ok) throw new Error('Failed to run deep health probe');
  return res.json();
}

export async function runOpsAction(
  action: 'scale-out-test' | 'deep-health-probe' | 'export-snapshot',
  target_cloud: 'aws' | 'gcp' | 'azure',
  apiKey?: string
): Promise<{ accepted: boolean; message: string; probe?: { overall_status: string; probes: DeepProbe[] } }> {
  const res = await fetch(`${API_BASE}/api/v1/actions/${action}`, {
    method: 'POST',
    headers: authHeaders(apiKey),
    body: JSON.stringify({ target_cloud, note: 'Executed from cloude-ops NOC Console' }),
  });
  if (!res.ok) throw new Error(`Action failed (${res.status})`);
  return res.json();
}

export function getWsUrl(): string {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/telemetry`;
}
