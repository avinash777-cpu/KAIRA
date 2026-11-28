import { readBattery, readSystemMetrics } from '../../services/systemMetrics';
import type { SystemCoreProvider, SystemCoreSnapshot } from './types';

const HOST = 'HOST://LOCAL';

const DESIGN = {
  cpuPercent: 42,
  cpuThreads: 8,
  perCore: [52, 61, 33, 54, 29, 51, 22, 44],
  memoryUsedGB: 11.2,
  memoryTotalGB: 16,
  memoryAppGB: 7.6,
  memoryWiredGB: 2.4,
  memoryFreeGB: 4.8,
  diskPercent: 63,
  netUpMBps: 1.4,
  netDownMBps: 18.6,
  uptimeSeconds: 3 * 86400 + 7 * 3600 + 42 * 60,
  batteryLevel: 0.78,
  batteryCharging: false,
  processes: [
    { name: 'python3', cpu: 64, bar: 3 },
    { name: 'chrome', cpu: 38, bar: 2 },
    { name: 'node', cpu: 17, bar: 1 },
  ],
} as const;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

export interface SystemCoreProviderOptions {
  now?: () => number;
  startTime?: number;
}

function mockSnapshot(): SystemCoreSnapshot {
  return {
    host: HOST,
    cpuPercent: DESIGN.cpuPercent,
    cpuThreads: DESIGN.cpuThreads,
    perCore: [...DESIGN.perCore],
    memoryUsedGB: DESIGN.memoryUsedGB,
    memoryTotalGB: DESIGN.memoryTotalGB,
    memoryAppGB: DESIGN.memoryAppGB,
    memoryWiredGB: DESIGN.memoryWiredGB,
    memoryFreeGB: DESIGN.memoryFreeGB,
    diskPercent: DESIGN.diskPercent,
    diskLabel: 'SSD',
    netUpMBps: DESIGN.netUpMBps,
    netDownMBps: DESIGN.netDownMBps,
    uptimeSeconds: DESIGN.uptimeSeconds,
    batteryLevel: DESIGN.batteryLevel,
    batteryCharging: DESIGN.batteryCharging,
    processes: DESIGN.processes.map((process) => ({ ...process })),
    source: 'mock',
  };
}

/** Pure, deterministic provider used by tests and offline previews. */
export function createMockSystemCoreProvider(): SystemCoreProvider {
  return {
    readSync: mockSnapshot,
    read: async () => mockSnapshot(),
  };
}

/**
 * Real browser metrics where they exist (thread count, device memory, JS heap,
 * battery, connection), deterministic mock values for what the browser cannot
 * read (CPU load, disk, network throughput, uptime, processes). No backend edit.
 */
export function createSystemCoreProvider(
  options: SystemCoreProviderOptions = {},
): SystemCoreProvider {
  const now = options.now ?? (() => Date.now());
  const start = options.startTime ?? now();
  let battery: { level: number; charging: boolean } | null = null;
  let batteryPromise: Promise<{ level: number; charging: boolean } | null> | null = null;

  const ensureBattery = () => {
    if (!batteryPromise) {
      batteryPromise = readBattery().then((next) => {
        battery = next;
        return next;
      });
    }
    return batteryPromise;
  };

  const compose = (): SystemCoreSnapshot => {
    const metrics = readSystemMetrics();
    const threads = metrics.cpuThreads ?? DESIGN.cpuThreads;
    const total = metrics.memoryGB ?? DESIGN.memoryTotalGB;
    const used = round1(Math.min(total, total * 0.7));
    const app = metrics.jsHeapMB != null ? round1(metrics.jsHeapMB / 1024) : DESIGN.memoryAppGB;
    const elapsed = Math.max(0, Math.floor((now() - start) / 1000));
    const phase = (now() / 1000) * 0.35;
    const cpu = clamp(DESIGN.cpuPercent + Math.sin(phase) * 9, 3, 97);
    const perCore = Array.from({ length: threads }, (_, i) =>
      clamp(Math.round(cpu + Math.sin(phase + i * 0.9) * 22), 1, 99),
    );
    const downlink =
      metrics.networkDownlinkMbps != null ? metrics.networkDownlinkMbps / 8 : DESIGN.netDownMBps;

    return {
      host: HOST,
      cpuPercent: Math.round(cpu),
      cpuThreads: threads,
      perCore,
      memoryUsedGB: used,
      memoryTotalGB: total,
      memoryAppGB: app,
      memoryWiredGB: round1(used * 0.21),
      memoryFreeGB: round1(Math.max(0, total - used)),
      diskPercent: DESIGN.diskPercent,
      diskLabel: 'SSD',
      netUpMBps: round1(DESIGN.netUpMBps + Math.sin(phase * 1.7) * 0.3),
      netDownMBps: round1(downlink),
      uptimeSeconds: DESIGN.uptimeSeconds + elapsed,
      batteryLevel: battery ? battery.level : null,
      batteryCharging: battery ? battery.charging : null,
      processes: DESIGN.processes.map((process) => ({ ...process })),
      source: 'mixed',
    };
  };

  return {
    readSync: compose,
    read: async () => {
      await ensureBattery();
      return compose();
    },
  };
}
