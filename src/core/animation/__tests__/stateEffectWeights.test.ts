import { describe, it, expect } from 'vitest';
import {
  EMPTY_EFFECT_WEIGHTS,
  stepEffectWeights,
  stepWeight,
  targetEffectWeights,
} from '../stateEffectWeights';

describe('state effect weights', () => {
  it('targets one state layer at a time', () => {
    const base = { activating: 0, success: 0, error: 0, paused: 0, gestureReady: 0 };
    expect(targetEffectWeights('listening')).toEqual({ listening: 1, processing: 0, responding: 0, ...base });
    expect(targetEffectWeights('processing')).toEqual({ listening: 0, processing: 1, responding: 0, ...base });
    expect(targetEffectWeights('responding')).toEqual({ listening: 0, processing: 0, responding: 1, ...base });
    expect(targetEffectWeights('idle')).toEqual({ listening: 0, processing: 0, responding: 0, ...base });
    expect(targetEffectWeights('activating')).toEqual({ listening: 0, processing: 0, responding: 0, activating: 1, success: 0, error: 0, paused: 0, gestureReady: 0 });
    expect(targetEffectWeights('success')).toEqual({ listening: 0, processing: 0, responding: 0, activating: 0, success: 1, error: 0, paused: 0, gestureReady: 0 });
    expect(targetEffectWeights('error')).toEqual({ listening: 0, processing: 0, responding: 0, activating: 0, success: 0, error: 1, paused: 0, gestureReady: 0 });
    expect(targetEffectWeights('paused')).toEqual({ listening: 0, processing: 0, responding: 0, activating: 0, success: 0, error: 0, paused: 1, gestureReady: 0 });
    expect(targetEffectWeights('gesture_ready')).toEqual({ listening: 0, processing: 0, responding: 0, activating: 0, success: 0, error: 0, paused: 0, gestureReady: 1 });
  });

  it('damps toward the target and clamps long frames', () => {
    const weights = { ...EMPTY_EFFECT_WEIGHTS };
    stepEffectWeights(weights, targetEffectWeights('processing'), 0.1, 8);
    expect(weights.processing).toBeCloseTo(1 - Math.exp(-0.8), 5);
    expect(weights.listening).toBe(0);

    const longFrame = { ...EMPTY_EFFECT_WEIGHTS };
    stepEffectWeights(longFrame, targetEffectWeights('responding'), 10, 8);
    expect(longFrame.responding).toBeCloseTo(1 - Math.exp(-0.8), 5);

    const cross = { ...EMPTY_EFFECT_WEIGHTS, activating: 1 };
    stepEffectWeights(cross, targetEffectWeights('listening'), 0.1, 8);
    expect(cross.activating).toBeLessThan(1);
    expect(cross.listening).toBeGreaterThan(0);
  });

  it('steps a scalar weight and snaps once settled', () => {
    expect(stepWeight(0, 1, 0.1, 8)).toBeCloseTo(1 - Math.exp(-0.8), 5);
    expect(stepWeight(0.5, 0, 10, 8)).toBeCloseTo(0.5 * Math.exp(-0.8), 5);
    expect(stepWeight(0.9995, 1, 0.016, 8)).toBe(1);
  });
});
