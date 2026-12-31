import {
  Activity,
  DollarSign,
  Flame,
  LayoutDashboard,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Logo } from './Logo';
import type { NavView } from '../types';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  chaosActive: boolean;
  wsConnected: boolean;
}

const NAV_ITEMS: Array<{ id: NavView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Command Center', icon: LayoutDashboard },
  { id: 'finops', label: 'FinOps & Cost', icon: DollarSign },
  { id: 'security', label: 'DevSecOps & Drift', icon: ShieldCheck },
  { id: 'chaos', label: 'Chaos & ASG Lab', icon: Flame },
  { id: 'logs', label: 'Vault & Live Logs', icon: Terminal },
];

export function Sidebar({ activeView, onSelectView, chaosActive, wsConnected }: SidebarProps) {
  return (
    <aside className="w-64 shrink-0 border-r border-slate-800/80 bg-[#070b15]/90 backdrop-blur-xl flex flex-col">
      <div className="px-5 py-5 border-b border-slate-800/70">
        <Logo />
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              onClick={() => onSelectView(id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
                active
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shadow-[inset_0_0_12px_rgba(6,182,212,0.12)]'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4" />
                {label}
              </span>
              {id === 'chaos' && chaosActive && (
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800/70">
        <div className="glass-card p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400 flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-cyan-400" />
              WebSocket Stream
            </span>
            <span className={wsConnected ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
              {wsConnected ? 'LIVE' : 'SIM'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            2s telemetry tick &middot; FastAPI + boto3
          </div>
        </div>
      </div>
    </aside>
  );
}
