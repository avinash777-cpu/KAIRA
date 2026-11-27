import { PHASE_DURATIONS, type CorePhase } from './phases';

const TRANSITIONS: Record<CorePhase, readonly CorePhase[]> = {
  idle: ['activating', 'listening', 'processing', 'executing', 'gesture_ready'],
  activating: ['listening', 'idle'],
  listening: ['processing', 'idle'],
  processing: ['responding', 'executing', 'success', 'error', 'idle'],
  responding: ['idle', 'success', 'error', 'listening'],
  executing: ['success', 'error', 'responding', 'processing', 'idle', 'listening'],
  success: ['idle', 'listening'],
  error: ['idle', 'listening'],
  paused: [],
  gesture_ready: ['idle', 'listening', 'processing'],
};

export function canTransition(from: CorePhase, to: CorePhase): boolean {
  if (from === to) return true;
  if (from === 'paused') return to !== 'paused';
  if (to === 'paused') return true;
  return TRANSITIONS[from].includes(to);
}

export interface AutoReturn {
  to: CorePhase;
  seconds: number;
}

const AUTO_RETURN: Partial<Record<CorePhase, AutoReturn>> = {
  activating: { to: 'listening', seconds: PHASE_DURATIONS.activating },
  success: { to: 'idle', seconds: PHASE_DURATIONS.success },
  error: { to: 'idle', seconds: PHASE_DURATIONS.error },
};

export function autoReturnFor(phase: CorePhase): AutoReturn | null {
  return AUTO_RETURN[phase] ?? null;
}
