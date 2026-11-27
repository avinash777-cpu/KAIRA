import type { PhaseOverlay, TaskCategory } from './phases';
import type { TaskKind } from './tasks';

export type CoreEvent =
  | { type: 'ACTIVATE'; source: 'mic' | 'command' }
  | { type: 'DEACTIVATE' }
  | { type: 'CANCEL_ACTIVATION' }
  | { type: 'LISTEN_START' }
  | { type: 'PROCESS_START' }
  | { type: 'RESPOND_START' }
  | { type: 'EXECUTE_START'; category: TaskCategory; overlay?: PhaseOverlay }
  | { type: 'TASK_START'; kind: TaskKind; taskId?: number; priority?: number }
  | { type: 'TASK_PROGRESS'; progress: number; taskId?: number }
  | { type: 'TASK_SUCCEED'; taskId?: number; resultKey?: number; resultCount?: number | null; message?: string }
  | { type: 'TASK_FAIL'; taskId?: number; message?: string }
  | { type: 'TASK_CANCEL'; taskId?: number }
  | { type: 'TASK_INTERRUPT'; taskId?: number }
  | { type: 'SUCCESS'; resultKey?: number }
  | { type: 'RESPONSE_TEXT'; text: string; kind?: 'answer' | 'completion' }
  | { type: 'ERROR'; message?: string }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'GESTURE_READY' }
  | { type: 'DISMISS_GESTURE' };
