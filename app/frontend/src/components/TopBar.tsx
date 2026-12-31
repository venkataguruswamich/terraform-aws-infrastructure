import { useEffect, useState } from 'react';
import { Globe, Radio, RefreshCw } from 'lucide-react';
import type { CloudFilter, EnvFilter, RegionFilter } from '../types';

interface TopBarProps {
  cloud: CloudFilter;
  onCloudChange: (c: CloudFilter) => void;
  env: EnvFilter;
  onEnvChange: (e: EnvFilter) => void;
  region: RegionFilter;
  onRegionChange: (r: RegionFilter) => void;
  liveMode: boolean;
  onLiveModeToggle: () => void;
  onRefresh: () => void;
}

const CLOUDS: Array<{ id: CloudFilter; label: string }> = [
  { id: 'all', label: 'All Clouds (Global)' },
  { id: 'aws', label: 'AWS' },
  { id: 'gcp', label: 'GCP' },
  { id: 'azure', label: 'Azure' },
];

export function TopBar({
  cloud,
  onCloudChange,
  env,
  onEnvChange,
  region,
  onRegionChange,
  liveMode,
  onLiveModeToggle,
  onRefresh,
}: TopBarProps) {
  const [clock, setClock] = useState(() => new Date().toUTCString().slice(17, 25));

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(new Date().toUTCString().slice(17, 25));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#060913]/85 backdrop-blur-xl px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
      {/* Provider Switcher */}
      <div className="inline-flex items-center bg-slate-900/90 border border-slate-800 rounded-lg p-1 gap-1">
        {CLOUDS.map((item) => {
          const active = cloud === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onCloudChange(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${
                active
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {item.id === 'all' && <Globe className="h-3.5 w-3.5" />}
              {item.label}
            </button>
          );
        })}
      </div>

      {/* Right Controls */}
      <div className="flex flex-wrap items-center gap-2.5">
        <select
          value={env}
          onChange={(e) => onEnvChange(e.target.value as EnvFilter)}
          className="bg-slate-900 border border-slate-700/80 text-slate-200 text-xs font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
        >
          <option value="prod">env: prod</option>
          <option value="staging">env: staging</option>
          <option value="dev">env: dev</option>
        </select>

        <select
          value={region}
          onChange={(e) => onRegionChange(e.target.value as RegionFilter)}
          className="bg-slate-900 border border-slate-700/80 text-slate-200 text-xs font-medium rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
        >
          <option value="ap-south-1">ap-south-1 (Mumbai)</option>
          <option value="us-east-1">us-east-1 (N. Virginia)</option>
          <option value="europe-west1">europe-west1 (Belgium)</option>
        </select>

        <button
          onClick={onLiveModeToggle}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
            liveMode
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
          }`}
        >
          <Radio className="h-3.5 w-3.5" />
          {liveMode ? 'Live Telemetry' : 'Simulation Mode'}
        </button>

        <button
          onClick={onRefresh}
          title="Refresh metrics"
          className="p-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/50 transition-colors"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>

        <span className="font-mono text-xs text-slate-400 bg-slate-900/90 border border-slate-800 px-2.5 py-1.5 rounded-lg">
          {clock} UTC
        </span>
      </div>
    </header>
  );
}
