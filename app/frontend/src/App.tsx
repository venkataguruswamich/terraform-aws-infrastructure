import { useCallback, useEffect, useState } from 'react';
import {
  ackIncident,
  fetchAuditLogs,
  fetchDeepHealth,
  fetchIncidents,
  fetchOverview,
  runOpsAction,
} from './api';
import { useTelemetryStream } from './hooks/useTelemetryStream';
import type {
  AuditEntry,
  CloudFilter,
  DeepProbe,
  EnvFilter,
  IncidentItem,
  OverviewResponse,
  RangeFilter,
  TelemetryPoint,
  WsTick,
} from './types';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  DollarSign,
  Download,
  Flame,
  Globe,
  KeyRound,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const CLOUDS: Array<{ id: CloudFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'aws', label: 'AWS' },
  { id: 'gcp', label: 'GCP' },
  { id: 'azure', label: 'Azure' },
];
const RANGES: RangeFilter[] = ['15m', '1h', '6h', '24h'];

export function App() {
  const [cloud, setCloud] = useState<CloudFilter>('all');
  const [env, setEnv] = useState<EnvFilter>('prod');
  const [range, setRange] = useState<RangeFilter>('1h');
  const [sevFilter, setSevFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'INFO'>('ALL');
  const [apiKey, setApiKey] = useState('');

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [probes, setProbes] = useState<DeepProbe[]>([]);
  const [audits, setAudits] = useState<AuditEntry[]>([]);
  const [pendingAction, setPendingAction] = useState<'scale-out-test' | 'deep-health-probe' | 'export-snapshot' | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [ov, inc, dh, aud] = await Promise.all([
        fetchOverview(cloud, env, range),
        fetchIncidents(sevFilter, cloud === 'all' ? 'ALL' : cloud.toUpperCase()),
        fetchDeepHealth(),
        fetchAuditLogs(),
      ]);
      setOverview(ov);
      setTelemetry(ov.telemetry);
      setIncidents(inc.incidents);
      setProbes(dh.probes);
      setAudits(aud.audit_logs);
    } catch {
      notify('Backend unavailable — start FastAPI server on :8000 or docker compose.');
    }
  }, [cloud, env, range, sevFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleTick = useCallback((tick: WsTick) => {
    setTelemetry((prev) => [
      ...prev.slice(-29),
      {
        time: tick.time.slice(0, 5),
        cpu: tick.cpu,
        memory: tick.memory,
        network_mbps: tick.network_mbps,
        http_2xx: tick.http_2xx,
        http_4xx: tick.http_4xx,
        http_5xx: tick.http_5xx,
      },
    ]);
    setOverview((prev) =>
      prev
        ? {
            ...prev,
            kpis: {
              ...prev.kpis,
              cpu_percent: tick.cpu,
              memory_percent: tick.memory,
              alb_rps: tick.alb_rps,
              alb_p95_ms: tick.alb_p95_ms,
              rds_cpu: tick.rds_cpu,
              rds_conns: tick.rds_conns,
              active_nodes: tick.active_nodes,
              open_alerts: tick.open_alerts,
            },
          }
        : prev
    );
  }, []);

  const streamStatus = useTelemetryStream(handleTick);

  const handleAck = async (id: string) => {
    try {
      await ackIncident(id, apiKey);
      notify(`Acknowledged ${id}`);
      loadAll();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Ack failed');
    }
  };

  const confirmAction = async () => {
    if (!pendingAction) return;
    const action = pendingAction;
    setPendingAction(null);
    try {
      const target = cloud === 'all' ? 'aws' : cloud;
      const res = await runOpsAction(action, target, apiKey);
      notify(res.message);
      if (res.probe) setProbes(res.probe.probes);
      loadAll();
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Action failed');
    }
  };

  const exportIncidentsJson = () => {
    const blob = new Blob([JSON.stringify(incidents, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cloude-ops-incidents.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const k = overview?.kpis;

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#060913]/90 backdrop-blur-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-slate-900 border border-cyan-500/40 flex items-center justify-center">
            <svg width="22" height="22" viewBox="0 0 28 28" fill="none">
              <path d="M14 2.5L24.5 8.5V19.5L14 25.5L3.5 19.5V8.5L14 2.5Z" stroke="#22d3ee" strokeWidth="1.9" fill="rgba(6,182,212,0.14)" />
              <circle cx="14" cy="14" r="3.4" fill="#10b981" />
            </svg>
          </div>
          <div>
            <div className="font-bold text-[15px] tracking-tight">
              cloude<span className="text-cyan-400">-ops</span> <span className="text-xs font-medium text-slate-400">NOC</span>
            </div>
            <div className="text-[10px] uppercase tracking-widest text-slate-500">Enterprise Multi-Cloud SRE</div>
          </div>
          <span
            className={`ml-2 px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 border ${
              streamStatus === 'RECONNECTING'
                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${streamStatus === 'RECONNECTING' ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400 animate-ping'}`} />
            {streamStatus}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-900 border border-slate-800 rounded-lg p-0.5">
            {CLOUDS.map((c) => (
              <button
                key={c.id}
                onClick={() => setCloud(c.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold ${cloud === c.id ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <select
            value={env}
            onChange={(e) => setEnv(e.target.value as EnvFilter)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
          >
            <option value="prod">env: prod</option>
            <option value="dev">env: dev</option>
          </select>
          <button onClick={loadAll} className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 hover:border-cyan-500 text-slate-300">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto p-5 space-y-5">
        {/* Top KPI Ribbon */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="glass-card p-4">
            <div className="text-[11px] uppercase text-slate-400 flex justify-between">EC2 ASG Nodes <Server className="h-3.5 w-3.5 text-cyan-400" /></div>
            <div className="text-xl font-bold mt-2">{k ? `${k.healthy_nodes}/${k.active_nodes}` : '—'} <span className="text-xs font-normal text-slate-400">max {k?.max_nodes ?? 6}</span></div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] uppercase text-slate-400 flex justify-between">ALB RPS &amp; P95 <Activity className="h-3.5 w-3.5 text-emerald-400" /></div>
            <div className="text-xl font-bold mt-2">{k ? `${k.alb_rps} rps` : '—'} <span className="text-xs font-normal text-cyan-300">{k ? `${k.alb_p95_ms}ms` : ''}</span></div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] uppercase text-slate-400 flex justify-between">RDS CPU &amp; Conns <Database className="h-3.5 w-3.5 text-blue-400" /></div>
            <div className="text-xl font-bold mt-2">{k ? `${k.rds_cpu}%` : '—'} <span className="text-xs font-normal text-slate-400">{k ? `${k.rds_conns} conns` : ''}</span></div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] uppercase text-slate-400 flex justify-between">FinOps Forecast <DollarSign className="h-3.5 w-3.5 text-amber-400" /></div>
            <div className="text-xl font-bold mt-2">{k ? `$${k.daily_burn_usd}` : '—'}<span className="text-xs font-normal text-slate-400">/d · ${k?.projected_monthly_usd ?? '—'}/mo</span></div>
          </div>
          <div className="glass-card p-4">
            <div className="text-[11px] uppercase text-slate-400 flex justify-between">Open Alerts <ShieldAlert className="h-3.5 w-3.5 text-rose-400" /></div>
            <div className="text-xl font-bold mt-2 text-rose-300">{k?.open_alerts ?? 0} <span className="text-xs font-normal text-emerald-400">Score {k?.devsecops_score ?? 96}/100</span></div>
          </div>
        </section>

        {/* Streaming Telemetry Charts */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="glass-card p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-bold"><Cpu className="h-4 w-4 text-cyan-400" /> CPU, Memory &amp; Network I/O</div>
              <div className="inline-flex bg-slate-950 border border-slate-800 rounded-md p-0.5">
                {RANGES.map((r) => (
                  <button key={r} onClick={() => setRange(r)} className={`px-2 py-0.5 text-[11px] font-bold rounded ${range === r ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400'}`}>{r}</button>
                ))}
              </div>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={telemetry}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="cpu" stroke="#06b6d4" fill="rgba(6,182,212,0.18)" name="CPU %" />
                  <Area type="monotone" dataKey="memory" stroke="#10b981" fill="rgba(16,185,129,0.14)" name="Memory %" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-card p-4">
            <div className="flex items-center gap-2 text-sm font-bold mb-3"><Globe className="h-4 w-4 text-emerald-400" /> HTTP Status Stream (2xx / 4xx / 5xx)</div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={telemetry.slice(-16)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={10} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="http_2xx" stackId="a" fill="#10b981" name="2xx" />
                  <Bar dataKey="http_4xx" stackId="a" fill="#f59e0b" name="4xx" />
                  <Bar dataKey="http_5xx" stackId="a" fill="#f43f5e" name="5xx" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* AZ & Multi-Cloud Topology Grid + Deep Health */}
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="glass-card p-4 xl:col-span-2">
            <div className="flex items-center gap-2 text-sm font-bold mb-3"><ShieldCheck className="h-4 w-4 text-cyan-400" /> AZ &amp; Multi-Cloud Topology Grid</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {(overview?.topology ?? []).map((n) => (
                <div key={n.id} className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 hover:border-cyan-500/50 transition">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-cyan-300">{n.cloud} · {n.az}</span>
                    <span className={`h-2 w-2 rounded-full ${n.status === 'healthy' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`} />
                  </div>
                  <div className="font-bold text-sm mt-1">{n.title}</div>
                  <div className="text-[11px] text-slate-400">{n.subtitle}</div>
                  <div className="font-mono text-[10px] text-emerald-300 mt-1.5">{n.latency_ms} ms · {n.ports}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-4">
            <div className="text-sm font-bold mb-3 flex items-center gap-2"><Activity className="h-4 w-4 text-emerald-400" /> Deep Dependency Probes</div>
            <div className="space-y-2">
              {probes.map((p) => (
                <div key={p.component} className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-200">{p.component}</div>
                    <div className="text-[10px] text-slate-400">{p.detail}</div>
                  </div>
                  <span className={`font-mono font-bold shrink-0 ml-2 ${p.status === 'HEALTHY' ? 'text-emerald-400' : 'text-amber-400'}`}>{p.latency_ms}ms</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Incidents + Controlled Ops Console */}
        <section className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="glass-card p-4 xl:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-sm font-bold"><AlertTriangle className="h-4 w-4 text-amber-400" /> Live Incident Stream</div>
              <div className="flex items-center gap-2">
                {(['ALL', 'CRITICAL', 'WARNING', 'INFO'] as const).map((s) => (
                  <button key={s} onClick={() => setSevFilter(s)} className={`px-2 py-0.5 rounded text-[10px] font-bold border ${sevFilter === s ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' : 'border-slate-700 text-slate-400'}`}>{s}</button>
                ))}
                <button onClick={exportIncidentsJson} className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 text-[11px] font-semibold hover:bg-slate-700">
                  <Download className="h-3 w-3" /> JSON
                </button>
              </div>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {incidents.map((inc) => (
                <div key={inc.id} className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`font-bold px-1.5 py-0.5 rounded text-[10px] ${inc.severity === 'CRITICAL' ? 'bg-rose-500/20 text-rose-300' : inc.severity === 'WARNING' ? 'bg-amber-500/20 text-amber-300' : 'bg-cyan-500/15 text-cyan-300'}`}>{inc.severity}</span>
                      <span className="font-mono text-slate-400">{inc.id}</span>
                      <span className="font-semibold text-slate-100">{inc.title}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">{inc.cloud} · {inc.source} · {inc.resource}</div>
                  </div>
                  {inc.acknowledged ? (
                    <span className="text-emerald-400 font-semibold flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Acked</span>
                  ) : (
                    <button onClick={() => handleAck(inc.id)} className="px-2.5 py-1 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold hover:bg-cyan-500/30">
                      Acknowledge
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold"><Terminal className="h-4 w-4 text-rose-400" /> Controlled Ops Console</div>
            <div className="relative">
              <KeyRound className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="X-API-Key (required if NOC_API_KEY set)"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200"
              />
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button onClick={() => setPendingAction('scale-out-test')} className="py-2 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-xs font-bold flex items-center justify-center gap-2">
                <Flame className="h-3.5 w-3.5" /> Trigger ASG Scale-Out Test (30s)
              </button>
              <button onClick={() => setPendingAction('deep-health-probe')} className="py-2 rounded-lg bg-cyan-600/80 hover:bg-cyan-600 text-xs font-bold">
                Run Deep Health Probe
              </button>
              <button onClick={() => setPendingAction('export-snapshot')} className="py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold">
                Export SRE Snapshot
              </button>
            </div>
            <div className="border-t border-slate-800 pt-2">
              <div className="text-[11px] uppercase text-slate-400 font-semibold mb-1.5">Audit Trail</div>
              <div className="space-y-1 max-h-32 overflow-y-auto font-mono text-[10px]">
                {audits.map((a) => (
                  <div key={a.id} className="text-slate-400">
                    <span className="text-cyan-400">{a.actor}</span> → {a.action} ({a.result})
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Confirmation Modal */}
      {pendingAction && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-card p-6 max-w-sm w-full space-y-4">
            <h3 className="font-bold text-base">Confirm Controlled Action</h3>
            <p className="text-xs text-slate-300">
              Execute <code className="text-cyan-300">{pendingAction}</code> against <strong>{cloud.toUpperCase()}</strong> ({env})? This action is recorded in the audit trail.
            </p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setPendingAction(null)} className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold">Cancel</button>
              <button onClick={confirmAction} className="px-3 py-1.5 rounded-lg bg-rose-600 text-xs font-bold">Confirm</button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 border border-cyan-500/40 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
