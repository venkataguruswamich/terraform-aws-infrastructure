import type {
  CloudFilter,
  EnvFilter,
  FinOpsResponse,
  LogsResponse,
  OverviewResponse,
  SecurityAuditResponse,
} from './types';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export async function fetchOverview(cloud: CloudFilter, env: EnvFilter): Promise<OverviewResponse> {
  const res = await fetch(`${API_BASE}/api/overview?cloud=${cloud}&env=${env}`);
  if (!res.ok) throw new Error('Failed to fetch overview');
  return res.json();
}

export async function fetchFinOps(cloud: CloudFilter): Promise<FinOpsResponse> {
  const res = await fetch(`${API_BASE}/api/finops?cloud=${cloud}`);
  if (!res.ok) throw new Error('Failed to fetch FinOps data');
  return res.json();
}

export async function fetchSecurityAudit(): Promise<SecurityAuditResponse> {
  const res = await fetch(`${API_BASE}/api/security/audit`);
  if (!res.ok) throw new Error('Failed to fetch security audit');
  return res.json();
}

export async function fetchLogs(): Promise<LogsResponse> {
  const res = await fetch(`${API_BASE}/api/logs`);
  if (!res.ok) throw new Error('Failed to fetch logs');
  return res.json();
}

export async function triggerChaos(
  target_cloud: 'aws' | 'gcp' | 'azure',
  cpu_target_percent: number,
  duration_sec: number
): Promise<{ accepted: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/api/chaos/simulate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target_cloud, cpu_target_percent, duration_sec }),
  });
  if (!res.ok) throw new Error('Failed to trigger chaos simulation');
  return res.json();
}

export function getTelemetryWsUrl(): string {
  if (import.meta.env.VITE_WS_URL) return import.meta.env.VITE_WS_URL;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/telemetry`;
}
