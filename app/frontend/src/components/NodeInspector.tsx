import { AnimatePresence, motion } from 'framer-motion';
import { Lock, Network, Shield, X } from 'lucide-react';
import type { TopologyNode } from '../types';

interface NodeInspectorProps {
  node: TopologyNode | null;
  onClose: () => void;
}

export function NodeInspector({ node, onClose }: NodeInspectorProps) {
  return (
    <AnimatePresence>
      {node && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: 400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 400, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md bg-[#0b1020] border-l border-slate-800 p-6 overflow-y-auto shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-slate-800 pb-4">
              <div>
                <span className="inline-block text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {node.cloud} node inspector
                </span>
                <h3 className="text-xl font-bold text-slate-100 mt-2">{node.title}</h3>
                <p className="text-sm text-slate-400">{node.subtitle}</p>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-6 space-y-5">
              <div className="glass-card p-4 flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  Health Status
                </span>
                <span
                  className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                    node.status === 'healthy'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {node.status.toUpperCase()}
                </span>
              </div>

              <div className="glass-card p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  <Network className="h-4 w-4 text-cyan-400" />
                  Network & Routing
                </div>
                <div className="text-sm flex justify-between">
                  <span className="text-slate-400">CIDR / Scope</span>
                  <span className="font-mono text-slate-200">{node.cidr}</span>
                </div>
                <div className="text-sm flex justify-between gap-4">
                  <span className="text-slate-400">Ingress / Ports</span>
                  <span className="font-mono text-cyan-300 text-right">{node.ports}</span>
                </div>
                <div className="text-sm flex justify-between">
                  <span className="text-slate-400">Live Latency</span>
                  <span className="font-mono text-emerald-300">{node.latency_ms} ms</span>
                </div>
              </div>

              <div className="glass-card p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-slate-400 font-semibold">
                  <Shield className="h-4 w-4 text-emerald-400" />
                  Security Group & Guardrails
                </div>
                <ul className="space-y-2">
                  {node.rules.map((rule) => (
                    <li
                      key={rule}
                      className="flex items-center gap-2 text-sm text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg px-3 py-2"
                    >
                      <Lock className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                      <span className="font-mono text-xs">{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
