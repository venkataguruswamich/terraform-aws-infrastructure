import { useState } from 'react';
import { Database, Lock, Search, ShieldCheck } from 'lucide-react';
import type { SecurityAuditResponse } from '../types';

export function SecurityView({ data }: { data: SecurityAuditResponse }) {
  const [query, setQuery] = useState('');

  const filtered = data.findings.filter(
    (f) =>
      f.id.toLowerCase().includes(query.toLowerCase()) ||
      f.resource.toLowerCase().includes(query.toLowerCase()) ||
      f.tool.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Remote State & Drift Monitor */}
      <div className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-cyan-400" />
            <h2 className="text-base font-bold text-slate-100">
              Terraform Remote State &amp; Drift Monitor
            </h2>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            {data.remote_state.drift_status}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <div className="text-slate-400 mb-1">Backend</div>
            <div className="font-mono text-slate-200">{data.remote_state.backend}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <div className="text-slate-400 mb-1">State Bucket</div>
            <div className="font-mono text-cyan-300">{data.remote_state.bucket}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <div className="text-slate-400 mb-1">Encryption</div>
            <div className="font-mono text-slate-200">{data.remote_state.encryption}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
            <div className="text-slate-400 mb-1">Last Apply</div>
            <div className="font-mono text-slate-200">{data.remote_state.last_apply}</div>
          </div>
        </div>
      </div>

      {/* Policy-as-Code Audit Table */}
      <div className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold text-slate-100">
              Policy-as-Code Audit (Checkov, TFLint &amp; Trivy)
            </h2>
          </div>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter rule ID or resource..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <th className="py-2.5 px-3">Tool</th>
                <th className="py-2.5 px-3">Rule ID</th>
                <th className="py-2.5 px-3">Severity</th>
                <th className="py-2.5 px-3">Resource</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Remediation</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f) => (
                <tr key={f.id} className="border-b border-slate-800/60 last:border-none">
                  <td className="py-3 px-3 text-xs font-semibold text-slate-300">{f.tool}</td>
                  <td className="py-3 px-3 font-mono text-xs text-cyan-300">{f.id}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        f.severity === 'MEDIUM'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {f.severity}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-300">{f.resource}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        f.status === 'PASSED'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {f.status}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-400">{f.remediation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Network & IAM Exposure Matrix */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Lock className="h-5 w-5 text-cyan-400" />
          <h2 className="text-base font-bold text-slate-100">
            Network &amp; IAM Exposure Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <th className="py-2.5 px-3">Traffic Layer</th>
                <th className="py-2.5 px-3">Port</th>
                <th className="py-2.5 px-3">Protocol</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3">Posture</th>
              </tr>
            </thead>
            <tbody>
              {data.network_matrix.map((row) => (
                <tr key={row.layer} className="border-b border-slate-800/60 last:border-none">
                  <td className="py-2.5 px-3 font-medium text-slate-200">{row.layer}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-cyan-300">{row.port}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-400">{row.protocol}</td>
                  <td className="py-2.5 px-3 font-mono text-xs text-slate-300">{row.source}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        row.state === 'BLOCKED' || row.state === 'HARDENED' || row.state === 'PRIVATE'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-cyan-500/15 text-cyan-300'
                      }`}
                    >
                      {row.state}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
