import { useState } from 'react';
import { Flame, Server, Zap } from 'lucide-react';
import { triggerChaos } from '../api';
import type { ChaosEvent, WsTick } from '../types';

interface ChaosViewProps {
  liveTick: WsTick | null;
  fallbackEvents: ChaosEvent[];
  onNotify: (msg: string) => void;
}

export function ChaosView({ liveTick, fallbackEvents, onNotify }: ChaosViewProps) {
  const [targetCloud, setTargetCloud] = useState<'aws' | 'gcp' | 'azure'>('aws');
  const [cpuTarget, setCpuTarget] = useState(88);
  const [duration, setDuration] = useState(45);
  const [busy, setBusy] = useState(false);

  const activeNodes = liveTick?.active_nodes ?? 2;
  const maxNodes = liveTick?.max_nodes ?? 6;
  const currentCpu = liveTick?.cpu ?? 38.4;
  const chaosActive = liveTick?.chaos_active ?? false;
  const cooldown = liveTick?.cooldown_sec ?? 0;
  const events = liveTick?.events ?? fallbackEvents;

  const handleInject = async () => {
    setBusy(true);
    try {
      const res = await triggerChaos(targetCloud, cpuTarget, duration);
      onNotify(res.message);
    } catch {
      onNotify('Backend unavailable — start FastAPI server for live chaos simulation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Simulator Control Panel */}
        <div className="glass-card p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-rose-400" />
              <h2 className="text-base font-bold text-slate-100">
                Interactive Load &amp; Stress Simulator
              </h2>
            </div>
            {chaosActive && (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse">
                INJECTING
              </span>
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5 font-semibold">
                Target Cloud Cluster
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['aws', 'gcp', 'azure'] as const).map((c) => (
                  <button
                    key={c}
                    onClick={() => setTargetCloud(c)}
                    className={`py-2 rounded-lg text-xs font-bold uppercase border transition-all ${
                      targetCloud === c
                        ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400 font-semibold">Synthetic CPU Target</span>
                <span className="font-mono font-bold text-rose-300">{cpuTarget}%</span>
              </div>
              <input
                type="range"
                min={30}
                max={99}
                value={cpuTarget}
                onChange={(e) => setCpuTarget(Number(e.target.value))}
                className="w-full accent-rose-500"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-400 font-semibold">Duration (seconds)</span>
                <span className="font-mono font-bold text-cyan-300">{duration}s</span>
              </div>
              <input
                type="range"
                min={15}
                max={120}
                step={15}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full accent-cyan-500"
              />
            </div>

            <button
              onClick={handleInject}
              disabled={busy}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:brightness-110 text-white text-sm font-bold transition-all disabled:opacity-60"
            >
              <Zap className="h-4 w-4" />
              {busy ? 'Injecting Load...' : 'Inject CPU Stress Spike'}
            </button>
          </div>
        </div>

        {/* Live ASG Scaling Visualizer */}
        <div className="glass-card p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-100">Live ASG Scaling Visualizer</h2>
            <span className="font-mono text-xs text-slate-400">
              min: 2 &middot; active: <strong className="text-cyan-300">{activeNodes}</strong> &middot; max: {maxNodes}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400 uppercase tracking-wider font-semibold">
                Current Simulated CPU
              </div>
              <div className={`text-3xl font-extrabold font-mono mt-1 ${currentCpu >= 70 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {currentCpu.toFixed(1)}%
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Cooldown Timer</div>
              <div className="font-mono text-lg font-bold text-amber-300 mt-1">{cooldown}s</div>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
            {Array.from({ length: maxNodes }).map((_, i) => {
              const online = i < activeNodes;
              return (
                <div
                  key={i}
                  className={`p-3 rounded-lg border flex flex-col items-center gap-1.5 transition-all duration-300 ${
                    online
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.18)]'
                      : 'bg-slate-950/40 border-slate-800 text-slate-600'
                  }`}
                >
                  <Server className="h-5 w-5" />
                  <span className="text-[10px] font-mono font-bold">
                    node-{i + 1}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-slate-400">
            Scale-out triggers automatically when simulated CPU crosses <strong>70%</strong> (2 &rarr; 4 &rarr; 6 nodes).
          </p>
        </div>
      </div>

      {/* Event Timeline Log */}
      <div className="glass-card p-5">
        <h2 className="text-base font-bold text-slate-100 mb-3">
          Auto-Scaling &amp; CloudWatch Alarm Event Timeline
        </h2>
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {events.map((ev, idx) => (
            <div
              key={`${ev.timestamp}-${idx}`}
              className="flex items-start gap-3 p-3 rounded-lg bg-slate-950/60 border border-slate-800 text-xs"
            >
              <span className="font-mono text-slate-500 shrink-0">{ev.timestamp}</span>
              <span
                className={`font-bold px-2 py-0.5 rounded text-[10px] shrink-0 ${
                  ev.severity === 'ERROR'
                    ? 'bg-rose-500/20 text-rose-300'
                    : ev.severity === 'WARN'
                    ? 'bg-amber-500/20 text-amber-300'
                    : 'bg-cyan-500/15 text-cyan-300'
                }`}
              >
                {ev.severity}
              </span>
              <span className="text-slate-400 font-semibold shrink-0">[{ev.cloud}]</span>
              <span className="text-slate-200">{ev.message}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
