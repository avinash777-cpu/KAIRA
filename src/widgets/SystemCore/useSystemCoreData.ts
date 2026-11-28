import { useEffect, useRef, useState } from 'react';
import type { SystemCoreProvider, SystemCoreSnapshot } from './types';

export interface SystemCoreHistory {
  up: number[];
  down: number[];
}

export interface SystemCoreDataOptions {
  intervalMs?: number;
  history?: number;
}

export function appendHistory(
  history: SystemCoreHistory,
  up: number,
  down: number,
  limit: number,
): SystemCoreHistory {
  return {
    up: [...history.up, up].slice(-limit),
    down: [...history.down, down].slice(-limit),
  };
}

export function useSystemCoreData(
  provider: SystemCoreProvider,
  options: SystemCoreDataOptions = {},
) {
  const { intervalMs = 1000, history = 60 } = options;
  const [snapshot, setSnapshot] = useState<SystemCoreSnapshot>(() => provider.readSync());
  const [netHistory, setNetHistory] = useState<SystemCoreHistory>({ up: [], down: [] });
  const historyRef = useRef<SystemCoreHistory>({ up: [], down: [] });
  const inFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const tick = async () => {
      if (inFlight.current) return;
      inFlight.current = true;
      try {
        const next = await provider.read().catch(() => null);
        if (!next || cancelled) return;
        setSnapshot(next);
        historyRef.current = appendHistory(
          historyRef.current,
          next.netUpMBps ?? 0,
          next.netDownMBps ?? 0,
          history,
        );
        setNetHistory(historyRef.current);
      } finally {
        inFlight.current = false;
      }
    };

    tick();
    const timer = window.setInterval(tick, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [provider, intervalMs, history]);

  return { snapshot, netHistory };
}
