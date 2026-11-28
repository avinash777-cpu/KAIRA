import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { SystemCoreProvider } from './types';
import { createSystemCore } from './system-core.js';
import { createSystemCoreProvider } from './provider';

const defaultProvider = createSystemCoreProvider();

export interface SystemCoreProps {
  provider?: SystemCoreProvider;
}

const SLOT_STYLE: React.CSSProperties = {
  position: 'fixed',
  left: 0,
  top: 264,
  width: 330,
  height: 198,
  zIndex: 1000,
};

function apiBase(): string {
  if (
    typeof import.meta !== 'undefined' &&
    (import.meta as any).env?.VITE_ASSISTANT_API_BASE
  ) {
    return String((import.meta as any).env.VITE_ASSISTANT_API_BASE);
  }
  return 'http://127.0.0.1:8787';
}

export function SystemCore({ provider = defaultProvider }: SystemCoreProps) {
  const slotRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<ReturnType<typeof createSystemCore> | null>(null);
  let batteryLevel: number | null = null;

  // Initialise the browser Battery API once (real macOS battery level).
  useEffect(() => {
    (async () => {
      try {
        const nav = navigator as Navigator & {
          getBattery?: () => Promise<{ level: number }>;
        };
        const getBattery = nav.getBattery;
        if (typeof getBattery === 'function') {
          const b = await getBattery.call(nav);
          batteryLevel = Math.round(b.level * 100);
          b.addEventListener?.('levelchange', () => {
            batteryLevel = Math.round(b.level * 100);
          });
        }
      } catch {
        batteryLevel = null;
      }
    })();
  }, []);

  // Mount the widget once into the fixed slot element.
  useEffect(() => {
    const el = slotRef.current;
    if (!el) return undefined;
    const widget = createSystemCore(el);
    widgetRef.current = widget;
    return () => {
      widget.destroy();
      widgetRef.current = null;
    };
  }, []);

  // Fetch real backend metrics every 1.5s and push to the widget.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      let metrics: any = {};
      try {
        const resp = await fetch(`${apiBase()}/v1/system-metrics`);
        if (resp.ok) metrics = await resp.json();
      } catch { metrics = {}; }
      if (batteryLevel != null) metrics.batteryPercent = batteryLevel;
      const widget = widgetRef.current;
      if (widget) widget.update(metrics);
      timer = setTimeout(tick, 1500);
    };
    void tick();
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, []);

  return createPortal(
    <div
      ref={slotRef}
      id="system-core-slot"
      style={SLOT_STYLE}
    />,
    document.body,
  );
}

export default SystemCore;
