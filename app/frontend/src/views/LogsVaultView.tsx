import { useState } from 'react';
import { Archive, Download, Search, Terminal } from 'lucide-react';
import type { LogsResponse } from '../types';

export function LogsVaultView({ data }: { data: LogsResponse }) {
  const [level, setLevel] = useState<'ALL' | 'INFO' | 'WARN' | 'ERROR'>('ALL');
  const [search, setSearch] = useState('');

  const filteredLogs = data.logs.filter((l) => {
    const matchLevel = level === 'ALL' || l.level === level;
    const matchQuery =
      l.msg.toLowerCase().includes(search.toLowerCase()) ||
      l.source.toLowerCase().includes(search.toLowerCase());
    return matchLevel && matchQuery;
  });

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filteredLogs, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cloude-ops-logs.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Artifact Vault Browser */}
      <div className="glass-card p-5">
        <div className="flex items-center gap-2 mb-4">
          <Archive className="h-5 w-5 text-cyan-400" />
          <h2 className="text-base font-bold text-slate-100">
            S3 Build &amp; State Artifact Vault
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-400 border-b border-slate-800">
                <th className="py-2.5 px-3">Artifact</th>
                <th className="py-2.5 px-3">Cloud</th>
                <th className="py-2.5 px-3">Size</th>
                <th className="py-2.5 px-3">Checksum</th>
                <th className="py-2.5 px-3">Storage Class</th>
                <th className="py-2.5 px-3">Updated</th>
              </tr>
            </thead>
            <tbody>
              {data.artifacts.map((art) => (
                <tr key={art.name} className="border-b border-slate-800/60 last:border-none">
                  <td className="py-3 px-3 font-mono text-xs text-cyan-300">{art.name}</td>
                  <td className="py-3 px-3 text-xs text-slate-300">{art.cloud}</td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-300">{art.size}</td>
                  <td className="py-3 px-3 font-mono text-xs text-slate-500">{art.checksum}</td>
                  <td className="py-3 px-3 text-xs text-emerald-300">{art.storage_class}</td>
                  <td className="py-3 px-3 text-xs text-slate-400">{art.updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Tail Log Stream */}
      <div className="glass-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5 text-emerald-400" />
            <h2 className="text-base font-bold text-slate-100">Live Tail Log Stream</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-950 border border-slate-800 rounded-lg p-0.5">
              {(['ALL', 'INFO', 'WARN', 'ERROR'] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setLevel(lvl)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                    level === lvl
                      ? 'bg-cyan-500/20 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search logs..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button
              onClick={handleExportJson}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
          </div>
        </div>

        <div className="bg-[#090d16] border border-slate-800 rounded-xl p-4 font-mono text-xs space-y-2 max-h-96 overflow-y-auto">
          {filteredLogs.map((log, i) => (
            <div key={`${log.ts}-${i}`} className="flex flex-wrap gap-2 leading-relaxed">
              <span className="text-slate-500">{log.ts.slice(11, 19)}</span>
              <span
                className={
                  log.level === 'ERROR'
                    ? 'text-rose-400 font-bold'
                    : log.level === 'WARN'
                    ? 'text-amber-400 font-bold'
                    : 'text-emerald-400 font-bold'
                }
              >
                [{log.level}]
              </span>
              <span className="text-cyan-400">{log.source}</span>
              <span className="text-slate-200">{log.msg}</span>
            </div>
          ))}
          {filteredLogs.length === 0 && (
            <div className="text-slate-500">No logs match your filter.</div>
          )}
        </div>
      </div>
    </div>
  );
}
