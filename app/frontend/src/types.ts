export type CloudFilter = 'all' | 'aws' | 'gcp' | 'azure';
export type EnvFilter = 'prod' | 'staging' | 'dev';
export type RegionFilter = 'ap-south-1' | 'us-east-1' | 'europe-west1';
export type NavView = 'overview' | 'finops' | 'security' | 'chaos' | 'logs';

export interface TelemetryPoint {
  time: string;
  cpu: number;
  memory: number;
  network_mbps: number;
}

export interface TopologyNode {
  id: string;
  title: string;
  subtitle: string;
  cloud: string;
  status: 'healthy' | 'warning' | 'critical';
  cidr: string;
  ports: string;
  latency_ms: number;
  rules: string[];
}

export interface ChaosEvent {
  timestamp: string;
  severity: string;
  cloud: string;
  message: string;
}

export interface OverviewResponse {
  mode: string;
  cloud: CloudFilter;
  env: EnvFilter;
  region: string;
  kpis: {
    active_nodes: number;
    max_nodes: number;
    fleet_type: string;
    cpu_percent: number;
    memory_percent: number;
    daily_burn_usd: number;
    projected_monthly_usd: number;
    burn_delta_pct: number;
    devsecops_score: number;
    compliance_grade: string;
  };
  telemetry: TelemetryPoint[];
  topology: TopologyNode[];
  chaos: {
    active: boolean;
    cooldown_sec: number;
    events: ChaosEvent[];
  };
}

export interface FinOpsResponse {
  cloud: CloudFilter;
  monthly_budget_usd: number;
  current_month_usd: number;
  spend_series: Array<{
    month: string;
    aws: number;
    gcp: number;
    azure: number;
    compute: number;
    network: number;
    storage: number;
    monitoring: number;
  }>;
  free_tier: Array<{
    cloud: string;
    metric: string;
    used: number;
    limit: number;
    unit: string;
  }>;
  recommendations: Array<{
    id: string;
    cloud: string;
    resource: string;
    issue: string;
    action: string;
    monthly_savings_usd: number;
    impact: string;
  }>;
}

export interface SecurityAuditResponse {
  score: number;
  grade: string;
  remote_state: {
    backend: string;
    bucket: string;
    encryption: string;
    versioning: string;
    last_apply: string;
    drift_status: string;
  };
  findings: Array<{
    id: string;
    tool: string;
    severity: string;
    resource: string;
    status: string;
    summary: string;
    remediation: string;
  }>;
  network_matrix: Array<{
    layer: string;
    port: string;
    protocol: string;
    source: string;
    state: string;
  }>;
}

export interface LogsResponse {
  logs: Array<{ ts: string; level: string; source: string; msg: string }>;
  artifacts: Array<{
    name: string;
    cloud: string;
    size: string;
    checksum: string;
    storage_class: string;
    updated: string;
  }>;
}

export interface WsTick extends TelemetryPoint {
  active_nodes: number;
  min_nodes: number;
  max_nodes: number;
  chaos_active: boolean;
  cooldown_sec: number;
  target_cloud: string;
  events: ChaosEvent[];
}
