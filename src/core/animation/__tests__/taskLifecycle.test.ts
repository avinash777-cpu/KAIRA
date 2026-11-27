import { describe, it, expect } from 'vitest';
import { CoreStateController } from '../../CoreStateController';
import {
  TASK_KINDS,
  TASK_PRIORITY,
  nextTaskId,
  taskKindFromLegacy,
} from '../tasks';
import { TASK_VISUALS } from '../taskVisuals';

describe('typed task lifecycle', () => {
  it('starts a typed task and accepts progress only for its id', () => {
    const c = new CoreStateController();
    const id = nextTaskId();

    expect(c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: id })).toBe(true);
    expect(c.taskKind).toBe('file-search');
    expect(c.taskId).toBe(id);
    expect(c.phase).toBe('executing');
    expect(c.state).toBe('fileSearch');
    expect(c.taskCategory).toBe('search-files');
    expect(c.taskStartedKey).toBe(1);

    expect(c.dispatch({ type: 'TASK_PROGRESS', taskId: id, progress: 0.5 })).toBe(true);
    expect(c.taskProgress).toBe(0.5);
    expect(c.progress).toBe(0.5);
    expect(c.dispatch({ type: 'TASK_PROGRESS', taskId: id + 1, progress: 0.9 })).toBe(false);
    expect(c.taskProgress).toBe(0.5);
  });

  it('completes with a result count and auto-returns', () => {
    const c = new CoreStateController();
    const id = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: id });

    expect(c.dispatch({
      type: 'TASK_SUCCEED',
      taskId: id,
      resultKey: 9,
      resultCount: 3,
    })).toBe(true);
    expect(c.taskKind).toBeNull();
    expect(c.taskOutcome?.status).toBe('succeeded');
    expect(c.taskOutcome?.resultCount).toBe(3);
    expect(c.resultKey).toBe(9);
    expect(c.phase).toBe('success');
    expect(c.taskOutcomeKey).toBe(1);

    c.tick(1.59);
    expect(c.phase).toBe('success');
    c.tick(0.02);
    expect(c.phase).toBe('idle');
  });

  it('does not invent a result count for legacy completion', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'EXECUTE_START', category: 'search-files' });
    const id = c.taskId as number;

    expect(c.dispatch({ type: 'SUCCESS', resultKey: 2 })).toBe(true);
    expect(c.taskOutcome?.id).toBe(id);
    expect(c.taskOutcome?.status).toBe('succeeded');
    expect(c.taskOutcome?.resultCount).toBeNull();
    expect(c.resultKey).toBe(2);
  });

  it('fails into error and stores the message', () => {
    const c = new CoreStateController();
    const id = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'web-research', taskId: id });

    expect(c.dispatch({ type: 'TASK_FAIL', taskId: id, message: 'offline' })).toBe(true);
    expect(c.taskOutcome?.status).toBe('failed');
    expect(c.taskOutcome?.message).toBe('offline');
    expect(c.phase).toBe('error');
    expect(c.errorMessage).toBe('offline');
  });

  it('cancels back to the captured standby phase', () => {
    const c = new CoreStateController();
    c.setState('processing');
    const id = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'study-analysis', taskId: id });
    c.dispatch({ type: 'TASK_PROGRESS', taskId: id, progress: 0.4 });

    expect(c.dispatch({ type: 'TASK_CANCEL', taskId: id })).toBe(true);
    expect(c.phase).toBe('processing');
    expect(c.taskKind).toBeNull();
    expect(c.taskOutcome?.status).toBe('cancelled');
    expect(c.progress).toBe(0);
  });

  it('interrupts a task when legacy state diverges from its mapping', () => {
    const c = new CoreStateController();
    const id = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'gaming-session', taskId: id });
    expect(c.state).toBe('gaming');

    c.setState('processing');
    expect(c.taskKind).toBeNull();
    expect(c.taskOutcome?.status).toBe('interrupted');
    expect(c.phase).toBe('processing');
  });

  it('does not create a task from legacy setState alone', () => {
    const c = new CoreStateController();
    c.setState('fileSearch');

    expect(c.phase).toBe('executing');
    expect(c.taskKind).toBeNull();
    expect(c.taskStartedKey).toBe(0);
    expect(c.taskOutcome).toBeNull();
  });

  it('clears a finished outcome when legacy state moves to a different phase', () => {
    const c = new CoreStateController();
    const id = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: id });
    c.dispatch({ type: 'TASK_SUCCEED', taskId: id });
    expect(c.taskOutcome).not.toBeNull();

    c.setState('webResearch');
    expect(c.taskOutcome).toBeNull();
    expect(c.phase).toBe('executing');
    expect(c.taskKind).toBeNull();
    expect(c.taskCategory).toBe('web');
  });

  it('preempts lower priority work and resumes it after the higher task', () => {
    const c = new CoreStateController();
    const lowId = nextTaskId();
    const highId = nextTaskId();

    c.dispatch({ type: 'TASK_START', kind: 'web-research', taskId: lowId });
    c.dispatch({ type: 'TASK_PROGRESS', taskId: lowId, progress: 0.35 });
    c.dispatch({ type: 'TASK_START', kind: 'system-operation', taskId: highId });

    expect(c.taskId).toBe(highId);
    expect(c.taskCategory).toBe('system');
    expect(c.queuedTaskCount).toBe(1);

    c.dispatch({ type: 'TASK_SUCCEED', taskId: highId });
    c.tick(1.61);

    expect(c.taskId).toBe(lowId);
    expect(c.taskKind).toBe('web-research');
    expect(c.taskCategory).toBe('web');
    expect(c.taskProgress).toBeCloseTo(0.35);
  });

  it('rejects stale and duplicate task ids', () => {
    const c = new CoreStateController();
    const oldId = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: oldId });
    c.dispatch({ type: 'TASK_CANCEL', taskId: oldId });

    const newId = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'web-research', taskId: newId });

    expect(c.dispatch({ type: 'TASK_SUCCEED', taskId: oldId })).toBe(false);
    expect(c.dispatch({ type: 'TASK_PROGRESS', taskId: oldId, progress: 0.9 })).toBe(false);
    expect(c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: newId })).toBe(false);
    expect(c.taskId).toBe(newId);
    expect(c.taskKind).toBe('web-research');
    expect(c.taskOutcome).toBeNull();
  });

  it('removes a queued task without touching the active one', () => {
    const c = new CoreStateController();
    const activeId = nextTaskId();
    const queuedId = nextTaskId();

    c.dispatch({ type: 'TASK_START', kind: 'system-operation', taskId: activeId });
    c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: queuedId });
    expect(c.queuedTaskCount).toBe(1);

    expect(c.dispatch({ type: 'TASK_CANCEL', taskId: queuedId })).toBe(true);
    expect(c.queuedTaskCount).toBe(0);
    expect(c.taskId).toBe(activeId);
  });

  it('keeps a task active across pause and resume', () => {
    const c = new CoreStateController();
    const id = nextTaskId();
    c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: id });
    c.dispatch({ type: 'TASK_PROGRESS', taskId: id, progress: 0.4 });

    expect(c.dispatch({ type: 'PAUSE' })).toBe(true);
    expect(c.phase).toBe('paused');
    expect(c.taskKind).toBe('file-search');
    expect(c.taskProgress).toBe(0.4);

    expect(c.dispatch({ type: 'RESUME' })).toBe(true);
    expect(c.phase).toBe('executing');
    expect(c.taskKind).toBe('file-search');
  });
});

describe('task mappings and visuals', () => {
  it('maps legacy categories and overlays to task kinds', () => {
    expect(taskKindFromLegacy('search-files')).toBe('file-search');
    expect(taskKindFromLegacy('web')).toBe('web-research');
    expect(taskKindFromLegacy('system', 'analysis')).toBe('study-analysis');
    expect(taskKindFromLegacy('system', 'gaming')).toBe('gaming-session');
    expect(taskKindFromLegacy('system')).toBe('system-operation');
    expect(taskKindFromLegacy('application')).toBe('application-launch');
  });

  it('orders priority from close down to gaming', () => {
    expect(TASK_PRIORITY['application-close']).toBeGreaterThan(TASK_PRIORITY['application-launch']);
    expect(TASK_PRIORITY['application-launch']).toBeGreaterThan(TASK_PRIORITY['system-operation']);
    expect(TASK_PRIORITY['system-operation']).toBeGreaterThan(TASK_PRIORITY['study-analysis']);
    expect(TASK_PRIORITY['study-analysis']).toBeGreaterThan(TASK_PRIORITY['web-research']);
    expect(TASK_PRIORITY['web-research']).toBeGreaterThan(TASK_PRIORITY['file-search']);
    expect(TASK_PRIORITY['file-search']).toBeGreaterThan(TASK_PRIORITY['gaming-session']);
  });

  it('defines a complete visual config for every task kind', () => {
    for (const kind of TASK_KINDS) {
      const visuals = TASK_VISUALS[kind];
      expect(visuals).toBeTruthy();
      expect(visuals.orbitSpeeds).toHaveLength(3);
      expect(visuals.orbitOpacity).toHaveLength(3);
      expect(visuals.pulseDirections).toHaveLength(2);
      expect(visuals.segmentGain).toBeGreaterThan(0);
      expect(visuals.pulsePeriod).toBeGreaterThan(0);
    }
  });
});
