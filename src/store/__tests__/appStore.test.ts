import { describe, it, expect, beforeEach } from 'vitest';
import {
  getState, setView, setMode, setAiState, setCoreContext,
  setCommandStatus, subscribe, VIEW_STATE, MODE_STATE, isKnownState,
} from '../appStore';
import { AIState } from '../../core/types';

beforeEach(() => {
  // reset to defaults
  setView('home');
  setMode('study');
  setAiState('idle');
  setCoreContext({});
  setCommandStatus(null);
});

describe('appStore navigation', () => {
  it('every nav view maps to a valid AI state', () => {
    for (const [view, state] of Object.entries(VIEW_STATE)) {
      expect(isKnownState(state), `${view} → ${state}`).toBe(true);
    }
  });

  it('setView switches the view and drives the core to the view state', () => {
    setView('files');
    expect(getState().view).toBe('files');
    expect(getState().aiState).toBe(VIEW_STATE.files);
    expect(getState().aiState).toBe('fileSearch');
  });

  it('setView clears any stale core context', () => {
    setCoreContext({ stage: 'old', resultCount: 3 });
    setView('research');
    expect(getState().coreContext).toEqual({});
  });

  it('navigation is never inert: every destination changes state or view', () => {
    const views = Object.keys(VIEW_STATE) as (keyof typeof VIEW_STATE)[];
    for (const v of views) {
      setView(v === 'home' ? 'files' : 'home');
      setView(v);
      expect(getState().view).toBe(v);
    }
  });
});

describe('appStore modes', () => {
  it('every mode maps to a valid AI state', () => {
    for (const [mode, state] of Object.entries(MODE_STATE)) {
      expect(isKnownState(state), `${mode} → ${state}`).toBe(true);
    }
  });

  it('setMode switches mode and core state', () => {
    setMode('gaming');
    expect(getState().mode).toBe('gaming');
    expect(getState().aiState).toBe('gaming');
    setMode('focus');
    expect(getState().mode).toBe('focus');
    expect(getState().aiState).toBe('idle');
  });
});

describe('appStore subscriptions', () => {
  it('notifies on change and stops after unsubscribe', () => {
    let calls = 0;
    const off = subscribe(() => { calls += 1; });
    setAiState('processing');
    expect(calls).toBeGreaterThan(0);
    const seen = calls;
    off();
    setAiState('idle');
    expect(calls).toBe(seen);
  });

  it('isKnownState rejects unknown strings', () => {
    expect(isKnownState('idle')).toBe(true);
    expect(isKnownState('teleporting')).toBe(false);
    expect(isKnownState('__proto__')).toBe(false);
  });

  it('core context carries stage/counts to the HUD', () => {
    setAiState('fileSearch');
    setCoreContext({ stage: 'indexing', resultCount: 42 });
    expect(getState().coreContext.resultCount).toBe(42);
    setAiState('webResearch');
    expect(getState().coreContext).toEqual({});
  });
});

describe('view/mode state coherence', () => {
  it('VIEW_STATE and MODE_STATE agree on overlapping concepts', () => {
    const pairs: [keyof typeof VIEW_STATE, keyof typeof MODE_STATE][] = [
      ['gaming', 'gaming'], ['automation', 'automation'],
    ];
    for (const [v, m] of pairs) {
      expect(VIEW_STATE[v]).toBe(MODE_STATE[m]);
    }
    const valid = (s: AIState) => isKnownState(s);
    expect(valid(VIEW_STATE.developer)).toBe(true);
    expect(valid(MODE_STATE.research)).toBe(true);
  });
});