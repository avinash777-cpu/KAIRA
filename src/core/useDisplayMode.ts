import { useSyncExternalStore } from 'react';

export type DisplayMode = 'normal' | 'night';

const STORAGE_KEY = 'ui.displayMode';

function readPersisted(): DisplayMode {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'night' ? 'night' : 'normal';
  } catch {
    return 'normal';
  }
}

let current: DisplayMode = readPersisted();
const listeners = new Set<() => void>();

/** Applies the CSS overlay class. Idempotent — safe to call on every boot. */
export function applyDisplayMode(mode: DisplayMode): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('night-shift', mode === 'night');
}

export function getDisplayMode(): DisplayMode {
  return current;
}

export function setDisplayMode(mode: DisplayMode): void {
  current = mode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* storage unavailable — mode stays for this session only */
  }
  applyDisplayMode(mode);
  listeners.forEach((l) => l());
}

export function toggleDisplayMode(): void {
  setDisplayMode(current === 'night' ? 'normal' : 'night');
}

/** Call once on boot so a persisted preference is visible before any interaction. */
export function initDisplayMode(): void {
  applyDisplayMode(current);
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useDisplayMode(): DisplayMode {
  return useSyncExternalStore(subscribe, getDisplayMode, () => 'normal');
}
