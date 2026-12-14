import { describe, it, expect, vi } from 'vitest';
import { CoreStateController } from '../CoreStateController';
import { AI_STATE_CONFIGS } from '../types';

describe('CoreStateController', () => {
  it('starts idle with a settled transition', () => {
    const c = new CoreStateController();
    expect(c.state).toBe('idle');
    expect(c.prevState).toBe('idle');
    expect(c._transitionT).toBe(1);
  });

  it('setState records previous state and restarts the transition', () => {
    const c = new CoreStateController();
    c.setState('gaming');
    expect(c.state).toBe('gaming');
    expect(c.prevState).toBe('idle');
    expect(c._transitionT).toBe(0);
  });

  it('setState to the same state is a no-op (no listener churn)', () => {
    const c = new CoreStateController();
    c.setState('processing');
    const spy = vi.fn();
    c.subscribe(spy);
    c.setState('processing');
    expect(spy).not.toHaveBeenCalled();
    expect(c.prevState).toBe('idle');
  });

  it('notifies subscribers on state change and can unsubscribe', () => {
    const c = new CoreStateController();
    const spy = vi.fn();
    const off = c.subscribe(spy);
    c.setState('listening');
    expect(spy).toHaveBeenCalledTimes(1);
    off();
    c.setState('speaking');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('tick eases intensity between previous and current configs', () => {
    const c = new CoreStateController();
    c.setState('gaming');
    expect(c._transitionT).toBe(0);
    c.tick(1 / 60);
    expect(c._transitionT).toBeGreaterThan(0);
    expect(c._transitionT).toBeLessThan(1);
    expect(c._intensity).toBeCloseTo(AI_STATE_CONFIGS.idle.intensity, 1);

    for (let i = 0; i < 200; i++) c.tick(1 / 60);
    expect(c._transitionT).toBe(1);
    expect(c._intensity).toBeCloseTo(AI_STATE_CONFIGS.gaming.intensity, 5);
  });

  it('cfg/prevCfg resolve to the typed config map', () => {
    const c = new CoreStateController();
    c.setState('error');
    expect(c.cfg()).toBe(AI_STATE_CONFIGS.error);
    expect(c.prevCfg()).toBe(AI_STATE_CONFIGS.idle);
  });

  it('audio and progress setters mutate in place', () => {
    const c = new CoreStateController();
    c.setAudio(0.7, true);
    expect(c._audio).toBe(0.7);
    expect(c._beat).toBe(true);
    c.setProgress(0.42);
    expect(c._progress).toBe(0.42);
  });

  it('routes input only to listening/gaming and output only to responding', () => {
    const c = new CoreStateController();
    c.setAudio(0.8, true, true);
    c.setOutputAudio(0.3, false, true);

    expect(c.activeAudio).toBe(0);
    c.setState('listening');
    expect(c.activeAudio).toBe(0.8);
    expect(c.activeBeat).toBe(true);

    c.setState('processing');
    expect(c.activeAudio).toBe(0);
    expect(c.activeBeat).toBe(false);

    c.setState('speaking');
    expect(c.activeAudio).toBe(0.3);
    expect(c.activeBeat).toBe(false);

    c.setAudio(0.9, true, true);
    expect(c.activeAudio).toBe(0.3);

    c.setOutputAudio(0, false, false);
    expect(c.activeAudio).toBe(0);

    c.setState('gaming');
    expect(c.activeAudio).toBe(0.9);
    expect(c.activeBeat).toBe(true);

    c.dispatch({ type: 'PAUSE' });
    expect(c.activeAudio).toBe(0);
    expect(c.activeBeat).toBe(false);
  });
});
