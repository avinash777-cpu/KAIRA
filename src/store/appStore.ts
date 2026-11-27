import { useSyncExternalStore } from 'react';
import { AIState, AI_STATE_CONFIGS } from '../core/types';

export type ViewId =
  | 'home' | 'files' | 'applications' | 'browser' | 'research'
  | 'study' | 'developer' | 'automation' | 'focus' | 'gaming' | 'settings' | 'notes';

export type ModeId = 'study' | 'research' | 'developer' | 'focus' | 'gaming' | 'automation';

export interface CoreContextState {
  stage?: string;
  detail?: string;
  resultCount?: number;
  sourceCount?: number;
  error?: string;
  progress?: number;
}

export interface AppState {
  view: ViewId;
  mode: ModeId;
  aiState: AIState;
  coreContext: CoreContextState;
  commandStatus: string | null;
}

/** Nav destination → default AI state (navigation must actually drive the core). */
export const VIEW_STATE: Record<ViewId, AIState> = {
  home: 'idle',
  files: 'fileSearch',
  applications: 'idle',
  browser: 'webResearch',
  research: 'webResearch',
  study: 'processing',
  developer: 'processing',
  automation: 'automation',
  focus: 'idle',
  gaming: 'gaming',
  settings: 'idle',
  notes: 'idle',
};

/** Mode → default AI state (modes change behavior, not just color). */
export const MODE_STATE: Record<ModeId, AIState> = {
  study: 'processing',
  research: 'webResearch',
  developer: 'processing',
  focus: 'idle',
  gaming: 'gaming',
  automation: 'automation',
};

let state: AppState = {
  view: 'home',
  mode: 'study',
  aiState: 'idle',
  coreContext: {},
  commandStatus: null,
};

const listeners = new Set<() => void>();

function emit() { listeners.forEach((l) => l()); }

export function getState(): AppState { return state; }

function set(partial: Partial<AppState>) {
  state = { ...state, ...partial };
  emit();
}

export function setView(view: ViewId) {
  set({ view, aiState: VIEW_STATE[view], coreContext: {} });
}

export function setMode(mode: ModeId) {
  set({ mode, aiState: MODE_STATE[mode], coreContext: {} });
}

export function setAiState(aiState: AIState) {
  set({ aiState, coreContext: {} });
}

export function setCoreContext(coreContext: CoreContextState) {
  set({ coreContext });
}

export function setCommandStatus(commandStatus: string | null) {
  set({ commandStatus });
}

export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Validate that every AI state used by the store exists in the typed config map. */
export function isKnownState(s: string): s is AIState {
  return Object.prototype.hasOwnProperty.call(AI_STATE_CONFIGS, s);
}
