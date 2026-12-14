import type { AIState } from '../types';

export const CORE_PHASES = [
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
] as const;

export type CorePhase = (typeof CORE_PHASES)[number];

// The nucleus four-point flare is retired for the phases where the core reads
// as one luminous body: standby, activation and listening. Every other phase
// keeps the flare exactly as it was.
const FLARE_SUPPRESSED_PHASES: ReadonlySet<CorePhase> = new Set<CorePhase>([
  'idle',
  'activating',
  'listening',
]);

export function nucleusFlareVisible(phase: CorePhase): boolean {
  return !FLARE_SUPPRESSED_PHASES.has(phase);
}

// The retained inner rings (reactor coil, gear, iris, check and their detail
// layers) belong to the standby mechanism. While the core disperses into the
// particle globe they dissolve with the rest of the rings, so the final
// Listening state shows only the nucleus and the globe of independent dots.
// Nothing replaces them — no substitute circles, arcs or halos.
export const RETAINED_INNER_RINGS_FADE = 0.4;

/**
 * Visibility of the retained inner rings for a dispersion value.
 * 1 = fully present (standby), 0 = fully dissolved (assembled globe).
 */
export function retainedInnerRingsPresence(dispersion: number): number {
  const t = Math.min(1, Math.max(0, dispersion / RETAINED_INNER_RINGS_FADE));
  return 1 - t * t * (3 - 2 * t);
}

export const TASK_CATEGORIES = ['search-files', 'web', 'system', 'application'] as const;

export type TaskCategory = (typeof TASK_CATEGORIES)[number];

export type PhaseOverlay = 'analysis' | 'gaming';

export const PHASE_DURATIONS = {
  activating: 2.8,
  success: 1.6,
  error: 1.4,
} as const;

export interface LegacyPhaseMapping {
  phase: CorePhase;
  category?: TaskCategory;
  overlay?: PhaseOverlay;
}

const LEGACY_TO_PHASE: Record<AIState, LegacyPhaseMapping> = {
  idle: { phase: 'idle' },
  listening: { phase: 'listening' },
  processing: { phase: 'processing' },
  screenAnalysis: { phase: 'executing', category: 'system', overlay: 'analysis' },
  fileSearch: { phase: 'executing', category: 'search-files' },
  webResearch: { phase: 'executing', category: 'web' },
  speaking: { phase: 'responding' },
  automation: { phase: 'executing', category: 'system' },
  gaming: { phase: 'executing', category: 'system', overlay: 'gaming' },
  success: { phase: 'success' },
  error: { phase: 'error' },
};

export function legacyStateToPhase(state: AIState): LegacyPhaseMapping {
  return LEGACY_TO_PHASE[state];
}

export function phaseToLegacyState(
  phase: CorePhase,
  category?: TaskCategory | null,
  overlay?: PhaseOverlay | null,
): AIState | null {
  switch (phase) {
    case 'idle':
    case 'activating':
    case 'gesture_ready':
      return 'idle';
    case 'listening':
      return 'listening';
    case 'processing':
      return 'processing';
    case 'responding':
      return 'speaking';
    case 'executing':
      if (category === 'system' && overlay === 'analysis') return 'screenAnalysis';
      if (category === 'system' && overlay === 'gaming') return 'gaming';
      if (category === 'search-files') return 'fileSearch';
      if (category === 'web') return 'webResearch';
      return 'automation';
    case 'success':
      return 'success';
    case 'error':
      return 'error';
    case 'paused':
      return null;
  }
}
