/**
 * Real system metrics available to a web app.
 * Anything the browser cannot expose is reported as `null` and rendered as
 * "unavailable" — never as a fabricated percentage.
 */

export interface SystemMetrics {
  /** Logical CPU threads (hardwareConcurrency). */
  cpuThreads: number | null;
  /** Approximate device memory in GB (deviceMemory). */
  memoryGB: number | null;
  /** JS heap usage in MB, Chromium-only (performance.memory). */
  jsHeapMB: number | null;
  jsHeapLimitMB: number | null;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  networkType: string | null;
  networkDownlinkMbps: number | null;
  online: boolean;
}

type BatteryManagerLike = {
  level: number;
  charging: boolean;
  addEventListener(type: 'levelchange' | 'chargingchange', fn: () => void): void;
};

export function readSystemMetrics(): SystemMetrics {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; downlink?: number };
  };
  const perfMem = (performance as Performance & {
    memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
  }).memory;

  return {
    cpuThreads: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    memoryGB: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    jsHeapMB: perfMem ? Math.round(perfMem.usedJSHeapSize / 1048576) : null,
    jsHeapLimitMB: perfMem ? Math.round(perfMem.jsHeapSizeLimit / 1048576) : null,
    batteryLevel: null,
    batteryCharging: null,
    networkType: nav.connection?.effectiveType ?? null,
    networkDownlinkMbps: typeof nav.connection?.downlink === 'number' ? nav.connection.downlink : null,
    online: navigator.onLine,
  };
}

export async function readBattery(): Promise<{ level: number; charging: boolean } | null> {
  try {
    const getBattery = (navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> }).getBattery;
    if (typeof getBattery !== 'function') return null;
    const b = await getBattery.call(navigator);
    return { level: b.level, charging: b.charging };
  } catch {
    return null;
  }
}

export function subscribeOnline(fn: () => void): () => void {
  window.addEventListener('online', fn);
  window.addEventListener('offline', fn);
  return () => {
    window.removeEventListener('online', fn);
    window.removeEventListener('offline', fn);
  };
}

export function subscribeBattery(fn: () => void): () => void {
  let cleanup = () => {};
  (async () => {
    try {
      const getBattery = (navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> }).getBattery;
      if (typeof getBattery !== 'function') return;
      const b = await getBattery.call(navigator);
      const onChange = () => fn();
      b.addEventListener('levelchange', onChange);
      b.addEventListener('chargingchange', onChange);
      cleanup = () => {
        // BatteryManager has no removeEventListener in all engines; noop-safe
      };
    } catch { /* battery unavailable */ }
  })();
  return () => cleanup();
}
