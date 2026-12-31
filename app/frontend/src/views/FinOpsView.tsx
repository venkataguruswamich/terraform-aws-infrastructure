import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FinOpsResponse } from '../types';

export function FinOpsView({ data }: { data: FinOpsResponse }) {
  const [simulated, setSimulated] = useState<Record<string, boolean>>({});

  const totalSavings = data.recommendations.reduce(
    (sum, rec) => sum + (simulated[rec.id] ? rec.monthly_savings_usd : 0),
    0
  );
  const adjustedSpend = Math.max(0, data.current_month_usd - totalSavings);
  const budgetPct = Math.min(100, (adjustedSpend / data.monthly_budget_usd) * 100);

  return (
    <div className="space-y-6">
      {/* Budget Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
            Current Month Spend
          </div>
          <div className="text-2xl font-bold text-slate-100 mt-2">
            ${adjustedSpend.toFixed(2)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Monthly budget: ${data.monthly_budget_usd.toFixed(2)}
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
            Simulated Savings
          </div>
          <div className="text-2xl font-bold text-emerald-400 mt-2">
            -${totalSavings.toFixed(2)}/mo
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Toggle recommendations below to preview
          </div>
        </div>
        <div className="glass-card p-5">
          <div className="flex items-center justify-between text-xs uppercase tracking-wider text-slate-400 font-semibold">
            <span>Budget Guardrail</span>
            <span className={budgetPct > 85 ? 'text-amber-400' : 'text-emerald-400'}>
              {budgetPct.toFixed(1)}%
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-800 rounded-full mt-4 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                budgetPct > 85 ? 'bg-amber-400' : 'bg-cyan-400'
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
          <div className="text-xs text-slate-400 mt-2">
            Alert threshold configured at 85%
          </div>
        </div>
      </div>

      {/* Stacked Bar Chart */}
      <div className="glass-card p-5">
        <h2 className="text-base font-bold text-slate-100 mb-1">
          Cross-Cloud Monthly Spend Comparison
        </h2>
        <p className="text-xs text-slate-400 mb-4">
          AWS, GCP &amp; Azure spend breakdown across the last 6 months (USD)
        </p>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.spend_series}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="month" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  borderColor: '#334155',
                  borderRadius: '10px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="aws" stackId="a" fill="#06b6d4" name="AWS" radius={[0, 0, 0, 0]} />
              <Bar dataKey="azure" stackId="a" fill="#3b82f6" name="Azure" />
              <Bar dataKey="gcp" stackId="a" fill="#10b981" name="GCP" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Free Tier Progress Meters */}
      <div className="glass-card p-5">
        <h2 className="text-base font-bold text-slate-100 mb-4">
          Free Tier &amp; Budget Guardrails
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {data.free_tier.map((item) => {
            const pct = Math.min(100, (item.used / item.limit) * 100);
            return (
              <div key={`${item.cloud}-${item.metric}`} className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800">
                <div className="flex items-center justify-between text-xs mb-2">
                  <span className="font-semibold text-slate-200">
                    <span className="text-cyan-400 mr-1.5">{item.cloud}</span>
                    {item.metric}
                  </span>
                  <span className="font-mono text-slate-400">{pct.toFixed(0)}%</span>
                </div>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      pct >= 80 ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="text-[11px] text-slate-500 mt-1.5 font-mono">
                  {item.used} / {item.limit} {item.unit}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* AI Cost Optimization Recommendations */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Sparkles className="h-4 w-4 text-amber-400" />
          <h2 className="text-base font-bold text-slate-100">
            AI Cost Optimization Recommendations
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <th className="py-2.5 px-3">Cloud</th>
                <th className="py-2.5 px-3">Resource</th>
                <th className="py-2.5 px-3">Issue &amp; Recommendation</th>
                <th className="py-2.5 px-3">Est. Savings</th>
                <th className="py-2.5 px-3 text-right">Simulate</th>
              </tr>
            </thead>
            <tbody>
              {data.recommendations.map((rec) => {
                const on = !!simulated[rec.id];
                return (
                  <tr key={rec.id} className="border-b border-slate-800/60 last:border-none">
                    <td className="py-3 px-3">
                      <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                        {rec.cloud}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono text-xs text-slate-200">{rec.resource}</td>
                    <td className="py-3 px-3">
                      <div className="text-slate-200 font-medium">{rec.issue}</div>
                      <div className="text-xs text-slate-400">{rec.action}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-emerald-400">
                      ${rec.monthly_savings_usd.toFixed(2)}/mo
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() => setSimulated((s) => ({ ...s, [rec.id]: !s[rec.id] }))}
                        className={`px-3 py-1 rounded-md text-xs font-semibold border transition-all ${
                          on
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-cyan-500/50'
                        }`}
                      >
                        {on ? 'Applied' : 'Simulate Savings'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
