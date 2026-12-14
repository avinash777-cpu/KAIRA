import { describe, it, expect } from 'vitest';
import { AIState, AI_STATE_CONFIGS } from '../types';

const ALL_STATES: AIState[] = [
  'idle', 'listening', 'processing', 'screenAnalysis', 'fileSearch',
  'webResearch', 'speaking', 'automation', 'gaming', 'success', 'error',
];

describe('AI_STATE_CONFIGS', () => {
  it('covers every state in the AIState union', () => {
    for (const s of ALL_STATES) {
      expect(AI_STATE_CONFIGS[s], `missing config for ${s}`).toBeDefined();
      expect(AI_STATE_CONFIGS[s].name).toBe(s);
    }
    expect(Object.keys(AI_STATE_CONFIGS).length).toBe(ALL_STATES.length);
  });

  it('transient states have finite durations, persistent states do not', () => {
    expect(AI_STATE_CONFIGS.success.duration).toBeGreaterThan(0);
    expect(AI_STATE_CONFIGS.error.duration).toBeGreaterThan(0);
    for (const s of ALL_STATES.filter((x) => x !== 'success' && x !== 'error')) {
      expect(AI_STATE_CONFIGS[s].duration, s).toBe(0);
    }
  });

  it('audio reactivity is only enabled for voice/realtime states', () => {
    const audioStates = ALL_STATES.filter((s) => AI_STATE_CONFIGS[s].enableAudioReactivity);
    expect(new Set(audioStates)).toEqual(new Set(['listening', 'speaking', 'gaming']));
  });

  it('intensity and speeds are within sane bounds', () => {
    for (const s of ALL_STATES) {
      const c = AI_STATE_CONFIGS[s];
      expect(c.intensity, s).toBeGreaterThan(0);
      expect(c.intensity, s).toBeLessThanOrEqual(1);
      expect(c.ringSpeedMultiplier, s).toBeGreaterThan(0);
      expect(c.pulseFrequency, s).toBeGreaterThan(0);
      expect(c.breathingAmplitude, s).toBeGreaterThanOrEqual(0);
    }
  });

  it('colorShift channels are in [0,1]', () => {
    for (const s of ALL_STATES) {
      for (const v of AI_STATE_CONFIGS[s].colorShift) {
        expect(v, s).toBeGreaterThanOrEqual(0);
        expect(v, s).toBeLessThanOrEqual(1);
      }
    }
  });

  it('ring tint strength is in [0,1] and tint channels are normalized', () => {
    for (const s of ALL_STATES) {
      const c = AI_STATE_CONFIGS[s];
      const strength = c.ringTintStrength ?? 0;
      expect(strength, s).toBeGreaterThanOrEqual(0);
      expect(strength, s).toBeLessThanOrEqual(1);
      if (c.ringTint) {
        for (const v of c.ringTint) {
          expect(v, s).toBeGreaterThanOrEqual(0);
          expect(v, s).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('gaming reads as violet on the mechanism itself', () => {
    const g = AI_STATE_CONFIGS.gaming;
    expect(g.ringTint, 'gaming must define a ring tint').toBeDefined();
    expect(g.ringTintStrength ?? 0).toBeGreaterThanOrEqual(0.4);
    const [r, , b] = g.ringTint!;
    expect(b).toBeGreaterThan(r); // violet/blue-leaning
  });

  it('scan plane only runs during screen analysis', () => {
    const withScan = ALL_STATES.filter((s) => AI_STATE_CONFIGS[s].enableScanPlane);
    expect(withScan).toEqual(['screenAnalysis']);
  });

  it('data trails run only in information-flow states', () => {
    const withTrails = new Set(ALL_STATES.filter((s) => AI_STATE_CONFIGS[s].enableDataTrails));
    expect(withTrails.has('processing')).toBe(false);
    expect(withTrails.has('webResearch')).toBe(true);
    expect(withTrails.has('fileSearch')).toBe(true);
    expect(withTrails.has('idle')).toBe(false);
  });
});
