import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendHistory, useSystemCoreData } from '../useSystemCoreData';
import type { SystemCoreProvider, SystemCoreSnapshot } from '../types';

function snapshot(up: number, down: number): SystemCoreSnapshot {
  return {
    host: 'HOST://LOCAL',
    cpuPercent: 42,
    cpuThreads: 8,
    perCore: Array(8).fill(50),
    memoryUsedGB: 11.2,
    memoryTotalGB: 16,
    memoryAppGB: 0.5,
    memoryWiredGB: 2.4,
    memoryFreeGB: 4.8,
    diskPercent: 63,
    diskLabel: 'SSD',
    netUpMBps: up,
    netDownMBps: down,
    uptimeSeconds: 100,
    batteryLevel: 0.78,
    batteryCharging: false,
    processes: [],
    source: 'mock',
  };
}

describe('appendHistory', () => {
  it('keeps only the newest samples', () => {
    expect(appendHistory({ up: [1, 2, 3], down: [4, 5, 6] }, 7, 8, 3)).toEqual({
      up: [2, 3, 7],
      down: [5, 6, 8],
    });
  });
});

describe('useSystemCoreData', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads once immediately and then on the interval, stopping on unmount', async () => {
    vi.useFakeTimers();
    const read = vi.fn(async () => snapshot(2, 20));
    const provider: SystemCoreProvider = {
      readSync: () => snapshot(1, 10),
      read,
    };

    const { result, unmount } = renderHook(() =>
      useSystemCoreData(provider, { intervalMs: 1000, history: 4 }),
    );

    expect(result.current.snapshot.netUpMBps).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(read).toHaveBeenCalledTimes(1);
    expect(result.current.snapshot.netUpMBps).toBe(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(result.current.netHistory.up).toEqual([2, 2]);

    unmount();
    await vi.advanceTimersByTimeAsync(5000);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
