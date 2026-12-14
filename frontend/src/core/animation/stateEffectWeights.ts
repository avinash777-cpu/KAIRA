import type { CorePhase } from './phases';

export interface StateEffectWeights {
  listening: number;
  processing: number;
  responding: number;
  activating: number;
  success: number;
  error: number;
  paused: number;
  gestureReady: number;
}

const NONE: StateEffectWeights = {
  listening: 0,
  processing: 0,
  responding: 0,
  activating: 0,
  success: 0,
  error: 0,
  paused: 0,
  gestureReady: 0,
};

export const EMPTY_EFFECT_WEIGHTS: Readonly<StateEffectWeights> = Object.freeze({ ...NONE });

const TARGETS: Record<CorePhase, StateEffectWeights> = {
  idle: NONE,
  activating: { listening: 0, processing: 0, responding: 0, activating: 1, success: 0, error: 0, paused: 0, gestureReady: 0 },
  listening: { listening: 1, processing: 0, responding: 0, activating: 0, success: 0, error: 0, paused: 0, gestureReady: 0 },
  processing: { listening: 0, processing: 1, responding: 0, activating: 0, success: 0, error: 0, paused: 0, gestureReady: 0 },
  responding: { listening: 0, processing: 0, responding: 1, activating: 0, success: 0, error: 0, paused: 0, gestureReady: 0 },
  executing: NONE,
  success: { listening: 0, processing: 0, responding: 0, activating: 0, success: 1, error: 0, paused: 0, gestureReady: 0 },
  error: { listening: 0, processing: 0, responding: 0, activating: 0, success: 0, error: 1, paused: 0, gestureReady: 0 },
  paused: { listening: 0, processing: 0, responding: 0, activating: 0, success: 0, error: 0, paused: 1, gestureReady: 0 },
  gesture_ready: { listening: 0, processing: 0, responding: 0, activating: 0, success: 0, error: 0, paused: 0, gestureReady: 1 },
};

export function targetEffectWeights(phase: CorePhase): StateEffectWeights {
  return TARGETS[phase];
}

export function stepWeight(current: number, target: number, dt: number, rate = 8): number {
  const seconds = Math.min(Math.max(dt, 0), 0.1);
  const k = 1 - Math.exp(-Math.max(0, rate) * seconds);
  const next = current + (target - current) * k;
  return Math.abs(next - target) < 0.001 ? target : next;
}

export function stepEffectWeights(
  current: StateEffectWeights,
  target: StateEffectWeights,
  dt: number,
  rate = 8,
): void {
  current.listening = stepWeight(current.listening, target.listening, dt, rate);
  current.processing = stepWeight(current.processing, target.processing, dt, rate);
  current.responding = stepWeight(current.responding, target.responding, dt, rate);
  current.activating = stepWeight(current.activating, target.activating, dt, rate);
  current.success = stepWeight(current.success, target.success, dt, rate);
  current.error = stepWeight(current.error, target.error, dt, rate);
  current.paused = stepWeight(current.paused, target.paused, dt, rate);
  current.gestureReady = stepWeight(current.gestureReady, target.gestureReady, dt, rate);
}
