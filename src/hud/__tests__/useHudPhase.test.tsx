import { StrictMode } from 'react';
import { renderHook, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useHudPhase } from '../useHudPhase';
import { ENTER_MS, EXIT_MS, REDUCED_MS } from '../hudConstants';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useHudPhase', () => {
  it('runs closed -> entering -> open -> exiting -> closed', () => {
    const { result, rerender } = renderHook(
      ({ show }: { show: boolean }) => useHudPhase(show, false),
      { initialProps: { show: false } },
    );

    expect(result.current).toEqual({ phase: 'closed', mounted: false });

    rerender({ show: true });
    expect(result.current).toEqual({ phase: 'entering', mounted: true });

    act(() => {
      vi.advanceTimersByTime(ENTER_MS);
    });
    expect(result.current).toEqual({ phase: 'open', mounted: true });

    rerender({ show: false });
    expect(result.current.phase).toBe('exiting');
    expect(result.current.mounted).toBe(true);

    act(() => {
      vi.advanceTimersByTime(EXIT_MS);
    });
    expect(result.current).toEqual({ phase: 'closed', mounted: false });
  });

  it('returns to open in place when shown again during exit, and the stale exit timer is ignored', () => {
    const { result, rerender } = renderHook(
      ({ show }: { show: boolean }) => useHudPhase(show, false),
      { initialProps: { show: true } },
    );

    act(() => {
      vi.advanceTimersByTime(ENTER_MS);
    });
    expect(result.current.phase).toBe('open');

    rerender({ show: false });
    expect(result.current.phase).toBe('exiting');

    rerender({ show: true });
    expect(result.current).toEqual({ phase: 'open', mounted: true });

    act(() => {
      vi.advanceTimersByTime(EXIT_MS * 4);
    });
    expect(result.current).toEqual({ phase: 'open', mounted: true });
  });

  it('does not remount or restart the entry when shown again while entering', () => {
    const { result, rerender } = renderHook(
      ({ show }: { show: boolean }) => useHudPhase(show, false),
      { initialProps: { show: true } },
    );

    expect(result.current.phase).toBe('entering');

    rerender({ show: true });
    expect(result.current.phase).toBe('entering');

    act(() => {
      vi.advanceTimersByTime(ENTER_MS);
    });
    expect(result.current).toEqual({ phase: 'open', mounted: true });
  });

  it('uses the reduced-motion durations', () => {
    const { result } = renderHook(() => useHudPhase(true, true));

    act(() => {
      vi.advanceTimersByTime(REDUCED_MS - 1);
    });
    expect(result.current.phase).toBe('entering');

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.phase).toBe('open');
  });

  it('is StrictMode-safe', () => {
    const { result, rerender } = renderHook(
      ({ show }: { show: boolean }) => useHudPhase(show, false),
      {
        initialProps: { show: true },
        wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
      },
    );

    expect(result.current).toEqual({ phase: 'entering', mounted: true });

    act(() => {
      vi.advanceTimersByTime(ENTER_MS);
    });
    expect(result.current.phase).toBe('open');

    rerender({ show: false });
    act(() => {
      vi.advanceTimersByTime(EXIT_MS);
    });
    expect(result.current).toEqual({ phase: 'closed', mounted: false });
  });
});
