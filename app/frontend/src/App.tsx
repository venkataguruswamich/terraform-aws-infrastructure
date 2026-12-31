import { useCallback, useEffect, useState } from 'react';
import {
  fetchFinOps,
  fetchLogs,
  fetchOverview,
  fetchSecurityAudit,
  getTelemetryWsUrl,
} from './api';
import { NodeInspector } from './components/NodeInspector';
import { Sidebar } from './components/Sidebar';
import { Toast } from './components/Toast';
import { TopBar } from './components/TopBar';
import type {
  CloudFilter,
  EnvFilter,
  FinOpsResponse,
  LogsResponse,
  NavView,
  OverviewResponse,
  RegionFilter,
  SecurityAuditResponse,
  TelemetryPoint,
  TopologyNode,
  WsTick,
} from './types';
import { ChaosView } from './views/ChaosView';
import { FinOpsView } from './views/FinOpsView';
import { LogsVaultView } from './views/LogsVaultView';
import { OverviewView } from './views/OverviewView';
import { SecurityView } from './views/SecurityView';

export function App() {
  const [activeView, setActiveView] = useState<NavView>('overview');
  const [cloud, setCloud] = useState<CloudFilter>('all');
  const [env, setEnv] = useState<EnvFilter>('prod');
  const [region, setRegion] = useState<RegionFilter>('ap-south-1');
  const [liveMode, setLiveMode] = useState(true);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [finops, setFinops] = useState<FinOpsResponse | null>(null);
  const [security, setSecurity] = useState<SecurityAuditResponse | null>(null);
  const [logs, setLogs] = useState<LogsResponse | null>(null);

  const [telemetry, setTelemetry] = useState<TelemetryPoint[]>([]);
  const [liveTick, setLiveTick] = useState<WsTick | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [selectedNode, setSelectedNode] = useState<TopologyNode | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      setError(null);
      const [ov, fo, sec, lg] = await Promise.all([
        fetchOverview(cloud, env),
        fetchFinOps(cloud),
        fetchSecurityAudit(),
        fetchLogs(),
      ]);
      setOverview(ov);
      setFinops(fo);
      setSecurity(sec);
      setLogs(lg);
      setTelemetry(ov.telemetry);
    } catch {
      setError('Unable to reach FastAPI backend at :8000. Run ./start.sh or docker compose up.');
    }
  }, [cloud, env]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!liveMode) {
      setWsConnected(false);
      return;
    }
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(getTelemetryWsUrl());
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onerror = () => setWsConnected(false);
      ws.onmessage = (event) => {
        const tick = JSON.parse(event.data) as WsTick;
        setLiveTick(tick);
        setTelemetry((prev) => [
          ...prev.slice(-29),
          { time: tick.time.slice(0, 5), cpu: tick.cpu, memory: tick.memory, network_mbps: tick.network_mbps },
        ]);
        setOverview((prev) =>
          prev
            ? {
                ...prev,
                kpis: {
                  ...prev.kpis,
                  cpu_percent: tick.cpu,
                  memory_percent: tick.memory,
                  active_nodes: tick.active_nodes,
                },
              }
            : prev
        );
      };
    } catch {
      setWsConnected(false);
    }
    return () => {
      ws?.close();
    };
  }, [liveMode]);

  return (
    <div className="min-h-screen flex bg-[#060913] text-slate-100">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        chaosActive={liveTick?.chaos_active ?? false}
        wsConnected={wsConnected}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          cloud={cloud}
          onCloudChange={setCloud}
          env={env}
          onEnvChange={setEnv}
          region={region}
          onRegionChange={setRegion}
          liveMode={liveMode}
          onLiveModeToggle={() => setLiveMode((v) => !v)}
          onRefresh={loadAll}
        />

        <main className="flex-1 p-6 overflow-y-auto">
          {error && (
            <div className="mb-5 p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
              {error}
            </div>
          )}

          {activeView === 'overview' && overview && (
            <OverviewView
              data={overview}
              telemetry={telemetry}
              onSelectNode={setSelectedNode}
            />
          )}
          {activeView === 'finops' && finops && <FinOpsView data={finops} />}
          {activeView === 'security' && security && <SecurityView data={security} />}
          {activeView === 'chaos' && (
            <ChaosView
              liveTick={liveTick}
              fallbackEvents={overview?.chaos.events ?? []}
              onNotify={notify}
            />
          )}
          {activeView === 'logs' && logs && <LogsVaultView data={logs} />}
        </main>
      </div>

      <NodeInspector node={selectedNode} onClose={() => setSelectedNode(null)} />
      <Toast message={toast} />
    </div>
  );
}

export default App;
