import { useEffect, useState } from 'react';
import { getWsUrl } from '../api';
import type { WsTick } from '../types';

export type StreamStatus = 'LIVE · 3s' | 'SSE · 3s' | 'RECONNECTING';

export function useTelemetryStream(onTick: (tick: WsTick) => void): StreamStatus {
  const [status, setStatus] = useState<StreamStatus>('RECONNECTING');

  useEffect(() => {
    let closed = false;
    let ws: WebSocket | null = null;
    let es: EventSource | null = null;
    let retryTimer: number | null = null;

    const startSseFallback = () => {
      if (closed) return;
      try {
        es = new EventSource('/api/v1/stream');
        es.onopen = () => !closed && setStatus('SSE · 3s');
        es.onmessage = (evt) => {
          try {
            onTick(JSON.parse(evt.data) as WsTick);
          } catch {
            // ignore malformed frame
          }
        };
        es.onerror = () => {
          es?.close();
          if (!closed) {
            setStatus('RECONNECTING');
            retryTimer = window.setTimeout(connectWs, 4000);
          }
        };
      } catch {
        setStatus('RECONNECTING');
      }
    };

    const connectWs = () => {
      if (closed) return;
      try {
        ws = new WebSocket(getWsUrl());
        ws.onopen = () => !closed && setStatus('LIVE · 3s');
        ws.onmessage = (evt) => {
          try {
            onTick(JSON.parse(evt.data) as WsTick);
          } catch {
            // ignore malformed frame
          }
        };
        ws.onerror = () => {
          ws?.close();
        };
        ws.onclose = () => {
          if (!closed) {
            setStatus('RECONNECTING');
            startSseFallback();
          }
        };
      } catch {
        startSseFallback();
      }
    };

    connectWs();

    return () => {
      closed = true;
      ws?.close();
      es?.close();
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [onTick]);

  return status;
}
