import { describe, it, expect, vi } from 'vitest';
import { CoreStateController } from '../../CoreStateController';
import { AI_STATE_CONFIGS } from '../../types';
import {
  CORE_PHASES,
  PHASE_DURATIONS,
  legacyStateToPhase,
  nucleusFlareVisible,
  phaseToLegacyState,
  retainedInnerRingsPresence,
} from '../phases';
import { autoReturnFor, canTransition } from '../transitionTable';

describe('core phases', () => {
  it('defines the ten approved phases', () => {
    expect(CORE_PHASES).toEqual([
      'idle',
      'activating',
      'listening',
      'processing',
      'responding',
      'executing',
      'success',
      'error',
      'paused',
      'gesture_ready',
    ]);
    expect(new Set(CORE_PHASES).size).toBe(10);
  });

  it('uses the approved transient durations', () => {
    expect(PHASE_DURATIONS).toEqual({ activating: 2.8, success: 1.6, error: 1.4 });
  });

  it('maps legacy states to core phases', () => {
    expect(legacyStateToPhase('idle')).toEqual({ phase: 'idle' });
    expect(legacyStateToPhase('listening')).toEqual({ phase: 'listening' });
    expect(legacyStateToPhase('processing')).toEqual({ phase: 'processing' });
    expect(legacyStateToPhase('speaking')).toEqual({ phase: 'responding' });
    expect(legacyStateToPhase('fileSearch')).toEqual({
      phase: 'executing',
      category: 'search-files',
    });
    expect(legacyStateToPhase('webResearch')).toEqual({
      phase: 'executing',
      category: 'web',
    });
    expect(legacyStateToPhase('automation')).toEqual({
      phase: 'executing',
      category: 'system',
    });
    expect(legacyStateToPhase('screenAnalysis')).toEqual({
      phase: 'executing',
      category: 'system',
      overlay: 'analysis',
    });
    expect(legacyStateToPhase('gaming')).toEqual({
      phase: 'executing',
      category: 'system',
      overlay: 'gaming',
    });
    expect(legacyStateToPhase('success')).toEqual({ phase: 'success' });
    expect(legacyStateToPhase('error')).toEqual({ phase: 'error' });
  });

  it('maps phases back to legacy visual states', () => {
    expect(phaseToLegacyState('idle')).toBe('idle');
    expect(phaseToLegacyState('activating')).toBe('idle');
    expect(phaseToLegacyState('listening')).toBe('listening');
    expect(phaseToLegacyState('processing')).toBe('processing');
    expect(phaseToLegacyState('responding')).toBe('speaking');
    expect(phaseToLegacyState('executing', 'search-files')).toBe('fileSearch');
    expect(phaseToLegacyState('executing', 'web')).toBe('webResearch');
    expect(phaseToLegacyState('executing', 'system')).toBe('automation');
    expect(phaseToLegacyState('executing', 'system', 'analysis')).toBe('screenAnalysis');
    expect(phaseToLegacyState('executing', 'system', 'gaming')).toBe('gaming');
    expect(phaseToLegacyState('success')).toBe('success');
    expect(phaseToLegacyState('error')).toBe('error');
    expect(phaseToLegacyState('paused')).toBeNull();
    expect(phaseToLegacyState('gesture_ready')).toBe('idle');
  });

  it('suppresses the nucleus four-point flare in standby, activation and listening', () => {
    expect(nucleusFlareVisible('idle')).toBe(false);
    expect(nucleusFlareVisible('activating')).toBe(false);
    expect(nucleusFlareVisible('listening')).toBe(false);
  });

  it('keeps the nucleus flare available in every other phase', () => {
    for (const phase of [
      'processing',
      'responding',
      'executing',
      'success',
      'error',
      'paused',
      'gesture_ready',
    ] as const) {
      expect(nucleusFlareVisible(phase)).toBe(true);
    }
  });

  it('removes the retained inner rings once the particle globe is assembled', () => {
    // Standby: the mechanism is intact.
    expect(retainedInnerRingsPresence(0)).toBe(1);
    // The final Listening state (dispersion fully assembled): nothing of the
    // retained rings survives.
    expect(retainedInnerRingsPresence(1)).toBe(0);
    expect(retainedInnerRingsPresence(0.5)).toBe(0);
    // The dissolve is monotonic and smooth, so it never pops.
    let prev = retainedInnerRingsPresence(0);
    for (let d = 0.02; d <= 1; d += 0.02) {
      const v = retainedInnerRingsPresence(d);
      expect(v).toBeLessThanOrEqual(prev);
      expect(v).toBeGreaterThanOrEqual(0);
      prev = v;
    }
  });
});

describe('transition table', () => {
  it('allows the approved forward transitions', () => {
    expect(canTransition('idle', 'activating')).toBe(true);
    expect(canTransition('idle', 'listening')).toBe(true);
    expect(canTransition('activating', 'listening')).toBe(true);
    expect(canTransition('listening', 'processing')).toBe(true);
    expect(canTransition('processing', 'responding')).toBe(true);
    expect(canTransition('processing', 'executing')).toBe(true);
    expect(canTransition('executing', 'responding')).toBe(true);
    expect(canTransition('responding', 'listening')).toBe(true);
    expect(canTransition('idle', 'gesture_ready')).toBe(true);
  });

  it('rejects transitions outside the table', () => {
    expect(canTransition('idle', 'responding')).toBe(false);
    expect(canTransition('listening', 'success')).toBe(false);
    expect(canTransition('success', 'processing')).toBe(false);
    expect(canTransition('gesture_ready', 'executing')).toBe(false);
  });

  it('allows pausing from any active phase and resuming to any non-paused phase', () => {
    expect(canTransition('idle', 'paused')).toBe(true);
    expect(canTransition('executing', 'paused')).toBe(true);
    expect(canTransition('paused', 'executing')).toBe(true);
    expect(canTransition('paused', 'idle')).toBe(true);
    expect(canTransition('paused', 'paused')).toBe(true);
  });

  it('defines auto-return only for transient phases', () => {
    expect(autoReturnFor('activating')).toEqual({ to: 'listening', seconds: 2.8 });
    expect(autoReturnFor('success')).toEqual({ to: 'idle', seconds: 1.6 });
    expect(autoReturnFor('error')).toEqual({ to: 'idle', seconds: 1.4 });
    for (const phase of [
      'idle',
      'listening',
      'processing',
      'responding',
      'executing',
      'paused',
      'gesture_ready',
    ] as const) {
      expect(autoReturnFor(phase)).toBeNull();
    }
  });
});

describe('CoreStateController phases', () => {
  it('starts in the idle phase with neutral phase fields', () => {
    const c = new CoreStateController();
    expect(c.phase).toBe('idle');
    expect(c.prevPhase).toBe('idle');
    expect(c.taskCategory).toBeNull();
    expect(c.overlay).toBeNull();
    expect(c.phaseElapsed).toBe(0);
    expect(c.pausedPhase).toBe('idle');
    expect(c.resultKey).toBe(0);
    expect(c.errorMessage).toBeNull();
  });

  it('maps legacy setState calls onto the phase model', () => {
    const c = new CoreStateController();
    c.setState('fileSearch');
    expect(c.state).toBe('fileSearch');
    expect(c.phase).toBe('executing');
    expect(c.taskCategory).toBe('search-files');

    c.setState('screenAnalysis');
    expect(c.state).toBe('screenAnalysis');
    expect(c.phase).toBe('executing');
    expect(c.taskCategory).toBe('system');
    expect(c.overlay).toBe('analysis');
  });

  it('keeps legacy success timing owned by the caller', () => {
    const c = new CoreStateController();
    c.setState('success');
    for (let i = 0; i < 200; i++) c.tick(1 / 60);
    expect(c.phase).toBe('success');
    expect(c.state).toBe('success');

    c.setState('error');
    for (let i = 0; i < 200; i++) c.tick(1 / 60);
    expect(c.phase).toBe('error');
    expect(c.state).toBe('error');
  });

  it('reconciles a dispatched phase when legacy setState repeats the legacy state', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'ACTIVATE', source: 'command' });
    expect(c.phase).toBe('activating');
    expect(c.state).toBe('idle');

    c.setState('idle');
    expect(c.phase).toBe('idle');
    expect(c.state).toBe('idle');
  });

  it('activates explicitly and auto-advances to listening after 2.8s', () => {
    const c = new CoreStateController();
    expect(c.dispatch({ type: 'ACTIVATE', source: 'command' })).toBe(true);
    expect(c.phase).toBe('activating');
    expect(c.state).toBe('idle');

    c.tick(2.79);
    expect(c.phase).toBe('activating');
    c.tick(0.02);
    expect(c.phase).toBe('listening');
    expect(c.state).toBe('listening');
  });

  it('cancels activation back to idle and rejects cancel elsewhere', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'ACTIVATE', source: 'mic' });
    expect(c.dispatch({ type: 'CANCEL_ACTIVATION' })).toBe(true);
    expect(c.phase).toBe('idle');
    expect(c.dispatch({ type: 'CANCEL_ACTIVATION' })).toBe(false);
  });

  it('rejects events outside the transition table', () => {
    const c = new CoreStateController();
    expect(c.dispatch({ type: 'RESPOND_START' })).toBe(false);
    expect(c.phase).toBe('idle');
  });

  it('runs the success flow, stores the result key, and auto-returns', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'LISTEN_START' });
    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    expect(c.phase).toBe('responding');

    expect(c.dispatch({ type: 'SUCCESS', resultKey: 7 })).toBe(true);
    expect(c.phase).toBe('success');
    expect(c.state).toBe('success');
    expect(c.resultKey).toBe(7);

    c.tick(1.59);
    expect(c.phase).toBe('success');
    c.tick(0.02);
    expect(c.phase).toBe('idle');
    expect(c.state).toBe('idle');
    expect(c.taskCategory).toBeNull();
  });

  it('runs the error flow, stores the message, and auto-returns', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'LISTEN_START' });
    c.dispatch({ type: 'PROCESS_START' });
    expect(c.dispatch({ type: 'ERROR', message: 'boom' })).toBe(true);
    expect(c.phase).toBe('error');
    expect(c.state).toBe('error');
    expect(c.errorMessage).toBe('boom');

    c.tick(1.39);
    expect(c.phase).toBe('error');
    c.tick(0.02);
    expect(c.phase).toBe('idle');
    expect(c.errorMessage).toBeNull();
  });

  it('starts execution with a category and clamps real progress', () => {
    const c = new CoreStateController();
    expect(c.dispatch({ type: 'EXECUTE_START', category: 'web' })).toBe(true);
    expect(c.phase).toBe('executing');
    expect(c.taskCategory).toBe('web');
    expect(c.state).toBe('webResearch');

    expect(c.dispatch({ type: 'TASK_PROGRESS', progress: 0.42 })).toBe(true);
    expect(c.progress).toBeCloseTo(0.42);
    expect(c.dispatch({ type: 'TASK_PROGRESS', progress: 2 })).toBe(true);
    expect(c.progress).toBe(1);
    expect(c.dispatch({ type: 'TASK_PROGRESS', progress: -1 })).toBe(true);
    expect(c.progress).toBe(0);
  });

  it('ignores progress outside executing', () => {
    const c = new CoreStateController();
    expect(c.dispatch({ type: 'TASK_PROGRESS', progress: 0.5 })).toBe(false);
    expect(c.progress).toBe(0);
  });

  it('applies system overlays and ignores overlays for other categories', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'EXECUTE_START', category: 'system', overlay: 'gaming' });
    expect(c.overlay).toBe('gaming');
    expect(c.state).toBe('gaming');

    c.dispatch({ type: 'EXECUTE_START', category: 'web', overlay: 'gaming' });
    expect(c.overlay).toBeNull();
    expect(c.state).toBe('webResearch');
  });

  it('pauses without changing the legacy pose and resumes the prior phase', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'EXECUTE_START', category: 'search-files' });
    c.dispatch({ type: 'TASK_PROGRESS', progress: 0.6 });

    expect(c.dispatch({ type: 'PAUSE' })).toBe(true);
    expect(c.phase).toBe('paused');
    expect(c.pausedPhase).toBe('executing');
    expect(c.state).toBe('fileSearch');

    c.tick(10);
    expect(c.phase).toBe('paused');

    expect(c.dispatch({ type: 'RESUME' })).toBe(true);
    expect(c.phase).toBe('executing');
    expect(c.taskCategory).toBe('search-files');
    expect(c.progress).toBeCloseTo(0.6);
    expect(c.dispatch({ type: 'RESUME' })).toBe(false);
  });

  it('supports the explicit gesture-ready placeholder', () => {
    const c = new CoreStateController();
    expect(c.dispatch({ type: 'GESTURE_READY' })).toBe(true);
    expect(c.phase).toBe('gesture_ready');
    expect(c.state).toBe('idle');
    expect(c.dispatch({ type: 'DISMISS_GESTURE' })).toBe(true);
    expect(c.phase).toBe('idle');
  });

  it('exposes a stable preallocated params object', () => {
    const c = new CoreStateController();
    const p1 = c.params();
    const p2 = c.params();
    expect(p1).toBe(p2);
    expect(p1.phase).toBe('idle');

    c.dispatch({ type: 'LISTEN_START' });
    expect(c.params().phase).toBe('listening');
    expect(c.params().prevPhase).toBe('idle');
    expect(c.params().legacy).toBe('listening');
  });

  it('notifies subscribers on phase and category changes but not progress', () => {
    const c = new CoreStateController();
    const spy = vi.fn();
    c.subscribe(spy);

    c.dispatch({ type: 'LISTEN_START' });
    expect(spy).toHaveBeenCalledTimes(1);

    c.dispatch({ type: 'PROCESS_START' });
    expect(spy).toHaveBeenCalledTimes(2);

    c.dispatch({ type: 'EXECUTE_START', category: 'web' });
    expect(spy).toHaveBeenCalledTimes(3);

    c.dispatch({ type: 'TASK_PROGRESS', progress: 0.5 });
    expect(spy).toHaveBeenCalledTimes(3);

    c.dispatch({ type: 'EXECUTE_START', category: 'system' });
    expect(spy).toHaveBeenCalledTimes(4);
  });

  it('keeps cfg/prevCfg aligned with dispatched phases', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'LISTEN_START' });
    expect(c.cfg()).toBe(AI_STATE_CONFIGS.listening);
    expect(c.prevCfg()).toBe(AI_STATE_CONFIGS.idle);
  });
});
