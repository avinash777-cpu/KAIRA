import { useCallback, useEffect, useRef, useState } from 'react';
import type { MapDataset, MapMode } from './types';
import { loadDataset } from './WorldMapDataService';
import { EMPTY_DATASET } from './types';

export interface WorldMapDataState {
  dataset: MapDataset;
  loading: boolean;
  error: string | null;
  lastUpdate: string | null;
  refresh: () => void;
  setMode: (m: MapMode) => void;
  mode: MapMode;
}

/**
 * Loads demo or live data for the map, with abortable fetches and
 * a manual refresh. Live data is polled slowly (5 min); demo loads once.
 */
export function useWorldMapData(initialMode: MapMode = 'demo'): WorldMapDataState {
  const [mode, setModeState] = useState<MapMode>(initialMode);
  const [dataset, setDataset] = useState<MapDataset>(EMPTY_DATASET);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  const setMode = useCallback((m: MapMode) => setModeState(m), []);

  useEffect(() => {
    if (mode === 'disconnected') {
      setDataset(EMPTY_DATASET);
      setLoading(false);
      setError(null);
      return;
    }
    const ac = new AbortController();
    abortRef.current?.abort();
    abortRef.current = ac;
    let alive = true;

    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const ds = await loadDataset(mode, ac.signal);
        if (!alive || ac.signal.aborted) return;
        if (mode === 'live' && ds.allFailed) {
          setDataset(ds);
          setError('All live sources unreachable');
        } else {
          setDataset(ds);
          setError(null);
        }
        setLastUpdate(new Date().toISOString());
      } catch (e) {
        if (!alive || ac.signal.aborted) return;
        setError(e instanceof Error ? e.message : 'load failed');
        if (mode === 'live') setDataset((d) => ({ ...d, allFailed: true }));
      } finally {
        if (alive && !ac.signal.aborted) setLoading(false);
      }
    };
    void load();

    const poll = mode === 'live' ? window.setInterval(load, 5 * 60_000) : undefined;
    return () => {
      alive = false;
      ac.abort();
      if (poll) window.clearInterval(poll);
    };
  }, [mode, nonce]);

  return { dataset, loading, error, lastUpdate, refresh, setMode, mode };
}
