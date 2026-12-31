import { motion } from 'framer-motion';
import {
  ArrowRight,
  Cpu,
  Database,
  DollarSign,
  Globe,
  Network,
  Server,
  ShieldCheck,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { OverviewResponse, TelemetryPoint, TopologyNode } from '../types';

interface OverviewViewProps {
  data: OverviewResponse;
  telemetry: TelemetryPoint[];
  onSelectNode: (node: TopologyNode) => void;
}

const NODE_ICONS: Record<string, typeof Server> = {
  dns: Globe,
  alb: Network,
  nat: Network,
  compute: Server,
  vault: Database,
};

export function OverviewView({ data, telemetry, onSelectNode }: OverviewViewProps) {
  const { kpis } = data;
  const sparkData = telemetry.slice(-10).map((p, i) => ({ i, v: p.cpu }));

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-card p-5"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span>Compute Fleet</span>
            <Server className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <div className="text-2xl font-bold text-slate-100">
                {kpis.active_nodes} / {kpis.max_nodes}{' '}
                <span className="text-xs font-medium text-emerald-400">Active</span>
              </div>
              <div className="text-xs text-slate-400 mt-1">{kpis.fleet_type}</div>
            </div>
            <div className="w-20 h-10">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sparkData}>
                  <Line type="monotone" dataKey="v" stroke="#06b6d4" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="glass-card p-5"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span>Cluster CPU &amp; Memory</span>
            <Cpu className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-3 flex items-center justify-between">
            <div>
              <div className="text-2xl font-bold text-slate-100">{kpis.cpu_percent}%</div>
              <div className="text-xs text-slate-400 mt-1">Memory: {kpis.memory_percent}%</div>
            </div>
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                kpis.cpu_percent >= 70
                  ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              }`}
            >
              {kpis.cpu_percent >= 70 ? 'SCALING' : 'OPTIMAL'}
            </span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="glass-card p-5"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span>Multi-Cloud Daily Burn</span>
            <DollarSign className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-slate-100">
              ${kpis.daily_burn_usd.toFixed(2)}
              <span className="text-xs font-medium text-slate-400"> / day</span>
            </div>
            <div className="text-xs mt-1 flex items-center justify-between">
              <span className="text-slate-400">Proj: ${kpis.projected_monthly_usd.toFixed(2)}/mo</span>
              <span className={kpis.burn_delta_pct <= 0 ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {kpis.burn_delta_pct > 0 ? `+${kpis.burn_delta_pct}%` : `${kpis.burn_delta_pct}%`}
              </span>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="glass-card p-5"
        >
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span>DevSecOps &amp; IaC Score</span>
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
          </div>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <div className="text-2xl font-bold text-slate-100">
                {kpis.devsecops_score}/100
              </div>
              <div className="text-xs text-slate-400 mt-1">Checkov &middot; TFLint &middot; Trivy</div>
            </div>
            <span className="text-sm font-extrabold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 rounded-lg">
              {kpis.compliance_grade}
            </span>
          </div>
        </motion.div>
      </div>

      {/* Interactive Infrastructure Topology Map */}
      <div className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Interactive Multi-Cloud Infrastructure Topology
            </h2>
            <p className="text-xs text-slate-400">
              Click any node to open the Node Inspector drawer (CIDRs, Security Groups &amp; live latency)
            </p>
          </div>
          <span className="text-[11px] font-mono text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-1 rounded-full">
            VPC: 10.20.0.0/16 &middot; 2 AZs
          </span>
        </div>

        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 overflow-x-auto pb-2">
          {data.topology.map((node, idx) => {
            const Icon = NODE_ICONS[node.id] ?? Server;
            return (
              <div key={node.id} className="flex items-center gap-3 flex-1 min-w-[165px]">
                <button
                  onClick={() => onSelectNode(node)}
                  className="w-full text-left p-4 rounded-xl bg-slate-950/70 border border-slate-800 hover:border-cyan-500/60 hover:bg-slate-900/90 transition-all group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500/20">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        node.status === 'healthy' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                      }`}
                    />
                  </div>
                  <div className="text-sm font-bold text-slate-100">{node.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{node.subtitle}</div>
                  <div className="mt-2 font-mono text-[10px] text-cyan-300/90">
                    {node.latency_ms} ms
                  </div>
                </button>
                {idx < data.topology.length - 1 && (
                  <ArrowRight className="hidden lg:block h-4 w-4 text-slate-600 shrink-0" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Real-Time Telemetry Stream Chart */}
      <div className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-100">Real-Time Telemetry Stream</h2>
            <p className="text-xs text-slate-400">
              CPU %, Memory %, and Network I/O (Mbps) over the last 60 minutes
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" /> CPU %
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> Memory %
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Network (Mbps)
            </span>
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={telemetry}>
              <defs>
                <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="memGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
              />
              <Area type="monotone" dataKey="cpu" stroke="#06b6d4" strokeWidth={2} fill="url(#cpuGrad)" name="CPU %" />
              <Area type="monotone" dataKey="memory" stroke="#10b981" strokeWidth={2} fill="url(#memGrad)" name="Memory %" />
              <Line type="monotone" dataKey="network_mbps" stroke="#f59e0b" strokeWidth={1.8} dot={false} name="Network Mbps" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
