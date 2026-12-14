import type { PhaseOverlay, TaskCategory } from './phases';

export const TASK_KINDS = [
  'file-search',
  'web-research',
  'study-analysis',
  'system-operation',
  'application-launch',
  'application-close',
  'gaming-session',
] as const;

export type TaskKind = (typeof TASK_KINDS)[number];

export type TaskOutcomeStatus = 'succeeded' | 'failed' | 'cancelled' | 'interrupted';

export interface ActiveTask {
  id: number;
  kind: TaskKind;
  priority: number;
  progress: number | null;
}

export interface TaskOutcome {
  id: number;
  kind: TaskKind;
  status: TaskOutcomeStatus;
  resultKey: number;
  resultCount: number | null;
  message: string | null;
}

export interface TaskLegacyMapping {
  phase: 'executing';
  category: TaskCategory;
  overlay: PhaseOverlay | null;
}

export const TASK_PRIORITY: Record<TaskKind, number> = {
  'application-close': 60,
  'application-launch': 50,
  'system-operation': 40,
  'study-analysis': 30,
  'web-research': 20,
  'file-search': 15,
  'gaming-session': 10,
};

let taskSequence = 0;

export function nextTaskId(): number {
  taskSequence += 1;
  return taskSequence;
}

export function taskPriority(kind: TaskKind, override?: number): number {
  if (override !== undefined && Number.isFinite(override)) return override;
  return TASK_PRIORITY[kind];
}

export function taskKindFromLegacy(
  category: TaskCategory,
  overlay?: PhaseOverlay | null,
): TaskKind {
  if (category === 'search-files') return 'file-search';
  if (category === 'web') return 'web-research';
  if (overlay === 'analysis') return 'study-analysis';
  if (overlay === 'gaming') return 'gaming-session';
  if (category === 'application') return 'application-launch';
  return 'system-operation';
}

export function taskLegacyMapping(kind: TaskKind): TaskLegacyMapping {
  switch (kind) {
    case 'file-search':
      return { phase: 'executing', category: 'search-files', overlay: null };
    case 'web-research':
      return { phase: 'executing', category: 'web', overlay: null };
    case 'study-analysis':
      return { phase: 'executing', category: 'system', overlay: 'analysis' };
    case 'application-launch':
    case 'application-close':
      return { phase: 'executing', category: 'application', overlay: null };
    case 'gaming-session':
      return { phase: 'executing', category: 'system', overlay: 'gaming' };
    case 'system-operation':
      return { phase: 'executing', category: 'system', overlay: null };
  }
}
