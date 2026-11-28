import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../services/systemMetrics', () => ({
  readSystemMetrics: () => ({
    cpuThreads: 8,
    memoryGB: 16,
    jsHeapMB: 512,
    jsHeapLimitMB: 4096,
    batteryLevel: null,
    batteryCharging: null,
    networkType: '4g',
    networkDownlinkMbps: 120,
    online: true,
  }),
  readBattery: async () => ({ level: 0.78, charging: false }),
}));

import { createMockSystemCoreProvider, createSystemCoreProvider } from '../provider';

describe('SystemCore provider', () => {
  afterEach(() => vi.restoreAllMocks());

  it('composes real browser metrics with deterministic mocks', async () => {
    const provider = createSystemCoreProvider({ now: () => 1_000_000 });
    const snap = provider.readSync();

    expect(snap.host).toBe('HOST://LOCAL');
    expect(snap.cpuThreads).toBe(8);
    expect(snap.perCore).toHaveLength(8);
    expect(snap.memoryTotalGB).toBe(16);
    expect(snap.memoryUsedGB).toBe(11.2);
    expect(snap.memoryAppGB).toBe(0.5);
    expect(snap.source).toBe('mixed');
    expect(snap.processes).toHaveLength(3);
    expect(snap.batteryLevel).toBeNull();

    const live = await provider.read();
    expect(live.batteryLevel).toBeCloseTo(0.78);
    expect(live.batteryCharging).toBe(false);
  });

  it('exposes the design defaults in the pure mock provider', () => {
    const mock = createMockSystemCoreProvider();
    const snap = mock.readSync();

    expect(snap.source).toBe('mock');
    expect(snap.cpuPercent).toBe(42);
    expect(snap.cpuThreads).toBe(8);
    expect(snap.memoryUsedGB).toBe(11.2);
    expect(snap.memoryTotalGB).toBe(16);
    expect(snap.diskPercent).toBe(63);
    expect(snap.netUpMBps).toBe(1.4);
    expect(snap.netDownMBps).toBe(18.6);
    expect(snap.batteryLevel).toBeCloseTo(0.78);
    expect(snap.processes.map((process) => [process.name, process.cpu])).toEqual([
      ['python3', 64],
      ['chrome', 38],
      ['node', 17],
    ]);
  });

  it('formats uptime as 3 days, 07:42', () => {
    const snap = createMockSystemCoreProvider().readSync();
    expect(snap.uptimeSeconds).toBe(3 * 86400 + 7 * 3600 + 42 * 60);
  });
});
