import { useEffect, useReducer, useRef } from 'react';
import { hudDurations } from './hudConstants';

export type HudPhase = 'closed' | 'entering' | 'open' | 'exiting';

export interface HudPhaseState {
  phase: HudPhase;
  mounted: boolean;
}

interface InternalState extends HudPhaseState {
  epoch: number;
}

type Action =
  | { type: 'sync'; show: boolean }
  | { type: 'timeout'; to: 'open' | 'closed'; epoch: number };

function reducer(state: InternalState, action: Action): InternalState {
  if (action.type === 'sync') {
    if (action.show) {
      if (state.phase === 'closed') {
        return { phase: 'entering', mounted: true, epoch: state.epoch + 1 };
      }
      if (state.phase === 'exiting') {
        return { phase: 'open', mounted: true, epoch: state.epoch + 1 };
      }
      return state;
    }
    if (state.phase === 'entering' || state.phase === 'open') {
      return { phase: 'exiting', mounted: true, epoch: state.epoch + 1 };
    }
    return state;
  }

  if (action.epoch !== state.epoch) return state;
  if (action.to === 'open' && state.phase === 'entering') {
    return { phase: 'open', mounted: true, epoch: state.epoch + 1 };
  }
  if (action.to === 'closed' && state.phase === 'exiting') {
    return { phase: 'closed', mounted: false, epoch: state.epoch + 1 };
  }
  return state;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * One phase source for the HUD. Timers are epoch-guarded, so an exit timer
 * captured before re-entry can never close the HUD afterwards.
 */
export function useHudPhase(
  shouldShow: boolean,
  reduced: boolean = prefersReducedMotion(),
): HudPhaseState {
  const [state, dispatch] = useReducer(reducer, {
    phase: 'closed',
    mounted: false,
    epoch: 0,
  });
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const durations = hudDurations(reduced);

  useEffect(() => {
    dispatch({ type: 'sync', show: shouldShow });
  }, [shouldShow]);

  useEffect(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (state.phase === 'entering') {
      const epoch = state.epoch;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        dispatch({ type: 'timeout', to: 'open', epoch });
      }, durations.enter);
    } else if (state.phase === 'exiting') {
      const epoch = state.epoch;
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        dispatch({ type: 'timeout', to: 'closed', epoch });
      }, durations.exit);
    }

    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [state.phase, state.epoch, durations.enter, durations.exit]);

  const previousPhaseRef = useRef(state.phase);
  useEffect(() => {
    const previous = previousPhaseRef.current;
    if (previous !== state.phase) {
      if (import.meta.env.DEV) console.debug(`[hud] ${previous}->${state.phase}`);
      previousPhaseRef.current = state.phase;
    }
  }, [state.phase]);

  useEffect(() => () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  return { phase: state.phase, mounted: state.mounted };
}
