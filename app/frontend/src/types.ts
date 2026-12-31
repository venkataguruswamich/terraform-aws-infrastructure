export type CloudFilter = 'all' | 'aws' | 'gcp' | 'azure';
export type EnvFilter = 'prod' | 'staging' | 'dev';
export type RangeFilter = '15m' | '1h' | '6h' | '24h';

export interface TelemetryPoint {
  time: string;
  cpu: number;
  memory: number;
  network_mbps: number;
  http_2xx: number;
  http_4xx: number;
  http_5xx: number;
}

export interface TopologyNode {
  id: string;
  title: string;
  subtitle: string;
  cloud: string;
  az: string;
  status: 'healthy' | 'warning' | 'critical';
  cidr: string;
  ports: string;
  latency_ms: number;
  rules: string[];
}

export interface OverviewResponse {
  mode: string;
  cloud: CloudFilter;
  env: EnvFilter;
  range: RangeFilter;
  region: string;
  kpis: {
    healthy_nodes: number;
    active_nodes: number;
    max_nodes: number;
    alb_rps: number;
    alb_p95_ms: number;
    rds_cpu: number;
    rds_conns: number;
    cpu_percent: number;
    memory_percent: number;
    daily_burn_usd: number;
    projected_monthly_usd: number;
    open_alerts: number;
    devsecops_score: number;
  };
  telemetry: TelemetryPoint[];
  topology: TopologyNode[];
}

export interface IncidentItem {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO';
  source: string;
  cloud: string;
  title: string;
  resource: string;
  acknowledged: boolean;
  ack_by: string | null;
  ts: string;
}

export interface DeepProbe {
  component: string;
  status: string;
  latency_ms: number;
  detail: string;
}

export interface AuditEntry {
  id: string;
  ts: string;
  actor: string;
  action: string;
  target: string;
  result: string;
}

export interface WsTick extends TelemetryPoint {
  alb_rps: number;
  alb_p95_ms: number;
  rds_cpu: number;
  rds_conns: number;
  active_nodes: number;
  min_nodes: number;
  max_nodes: number;
  open_alerts: number;
  chaos_active: boolean;
  cooldown_sec: number;
  target_cloud: string;
}
