import { AIState, AI_STATE_CONFIGS } from './types';
import {
  legacyStateToPhase,
  phaseToLegacyState,
  type CorePhase,
  type PhaseOverlay,
  type TaskCategory,
} from './animation/phases';
import type { CoreEvent } from './animation/events';
import { autoReturnFor, canTransition } from './animation/transitionTable';
import {
  nextTaskId,
  taskKindFromLegacy,
  taskLegacyMapping,
  taskPriority,
  type ActiveTask,
  type TaskKind,
  type TaskOutcome,
  type TaskOutcomeStatus,
} from './animation/tasks';
import { clampUnit } from './audio/audioBus';

const TASK_SETTLE_SECONDS = 1.2;

export interface ConversationMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  complete: boolean;
}

export interface CoreParams {
  phase: CorePhase;
  prevPhase: CorePhase;
  phaseElapsed: number;
  legacy: AIState;
  prevLegacy: AIState;
  category: TaskCategory | null;
  overlay: PhaseOverlay | null;
  intensity: number;
  transitionT: number;
  audio: number;
  beat: boolean;
  progress: number;
  resultKey: number;
  errorMessage: string | null;
  paused: boolean;
  taskKind: TaskKind | null;
  taskId: number | null;
  taskProgress: number | null;
  taskStartedKey: number;
  taskOutcome: TaskOutcome | null;
  taskOutcomeKey: number;
}

/**
 * Drives the 3D core. Mutated in place on a fixed tick — no React state,
 * so animation never triggers re-renders.
 */
export class CoreStateController {
  private _state: AIState = 'idle';
  private _prev: AIState = 'idle';
  private _phase: CorePhase = 'idle';
  private _prevPhase: CorePhase = 'idle';
  private _phaseT = 0;
  private _pausedPhase: CorePhase = 'idle';
  private _category: TaskCategory | null = null;
  private _overlay: PhaseOverlay | null = null;
  private _resultKey = 0;
  private _errorMessage: string | null = null;
  private _responseText = '';
  private _responseDisplayText = '';
  private _responseKind: 'answer' | 'completion' | null = null;
  private _responseComplete = false;
  private _responseToken = 0;
  private _messages: ConversationMessage[] = [];
  private _messageSeq = 0;
  private _activeAssistantId: number | null = null;
  private _autoReturn = false;
  _transitionT = 1;
  _intensity = 0.3;
  _audio = 0;
  _beat = false;
  _outputAudio = 0;
  _outputBeat = false;
  _inputActive = false;
  _outputActive = false;
  _progress = 0;
  private _task: ActiveTask | null = null;
  private _taskQueue: ActiveTask[] = [];
  private _taskOutcome: TaskOutcome | null = null;
  private _taskStartedKey = 0;
  private _taskOutcomeKey = 0;
  private _taskResultKey = 0;
  private _taskReturnPhase: CorePhase = 'idle';
  private _promoteDelay = 0;
  private _version = 0;
  private _listeners = new Set<() => void>();
  private _snapshot: {
    version: number;
    phase: CorePhase;
    messages: readonly ConversationMessage[];
    responseText: string;
    responseDisplayText: string;
    responseComplete: boolean;
    responseToken: number;
  } = {
    version: 0,
    phase: 'idle',
    messages: [],
    responseText: '',
    responseDisplayText: '',
    responseComplete: false,
    responseToken: 0,
  };
  private _params: CoreParams = {
    phase: 'idle',
    prevPhase: 'idle',
    phaseElapsed: 0,
    legacy: 'idle',
    prevLegacy: 'idle',
    category: null,
    overlay: null,
    intensity: 0.3,
    transitionT: 1,
    audio: 0,
    beat: false,
    progress: 0,
    resultKey: 0,
    errorMessage: null,
    paused: false,
    taskKind: null,
    taskId: null,
    taskProgress: null,
    taskStartedKey: 0,
    taskOutcome: null,
    taskOutcomeKey: 0,
  };

  get state() { return this._state; }
  get prevState() { return this._prev; }
  get phase() { return this._phase; }
  get prevPhase() { return this._prevPhase; }
  get phaseElapsed() { return this._phaseT; }
  get taskCategory() { return this._category; }
  get overlay() { return this._overlay; }
  get pausedPhase() { return this._pausedPhase; }
  get progress() { return this._progress; }
  get resultKey() { return this._resultKey; }
  get errorMessage() { return this._errorMessage; }
  /** The real response text to display through the holographic HUD (answers and completion messages). */
  get responseText() { return this._responseText; }
  /** The parsed display text (English-letters part for hi/te, same as responseText for en). */
  get responseDisplayText() { return this._responseDisplayText; }
  get responseKind() { return this._responseKind; }
  /** True once the provider has finished delivering a response (not just a chunk). */
  get responseComplete() { return this._responseComplete; }
  /** Changes for every new response so stale UI timers can never dismiss newer text. */
  get responseToken() { return this._responseToken; }
  /** Recent conversation, oldest first. The HUD renders only the latest few. */
  get messages(): readonly ConversationMessage[] { return this._messages; }
  get inputAudio() { return this._audio; }
  get outputAudio() { return this._outputAudio; }
  get inputActive() { return this._inputActive; }
  get outputActive() { return this._outputActive; }
  get task() { return this._task; }
  get taskKind() { return this._task?.kind ?? null; }
  get taskId() { return this._task?.id ?? null; }
  get taskProgress() { return this._task?.progress ?? null; }
  get taskStartedKey() { return this._taskStartedKey; }
  get taskOutcome() { return this._taskOutcome; }
  get taskOutcomeKey() { return this._taskOutcomeKey; }
  get queuedTaskCount() { return this._taskQueue.length; }

  /** Audio source for the active phase: input for listening, output for responding. */
  get activeAudio(): number {
    if (this._phase === 'paused') return 0;
    if (this._phase === 'responding') return this._outputActive ? this._outputAudio : 0;
    if (this._phase === 'listening') return this._inputActive ? this._audio : 0;
    return this.cfg().enableAudioReactivity && this._inputActive ? this._audio : 0;
  }

  get activeBeat(): boolean {
    if (this._phase === 'paused') return false;
    if (this._phase === 'responding') return this._outputActive && this._outputBeat;
    if (this._phase === 'listening') return this._inputActive && this._beat;
    return this.cfg().enableAudioReactivity && this._inputActive && this._beat;
  }

  setState(s: AIState) {
    const mapping = legacyStateToPhase(s);
    const category = mapping.category ?? null;
    const overlay = mapping.overlay ?? null;
    if (
      s === this._state &&
      mapping.phase === this._phase &&
      category === this._category &&
      overlay === this._overlay
    ) {
      return;
    }
    this._autoReturn = false;
    let interrupted = false;
    if (this._task) {
      const taskMapping = taskLegacyMapping(this._task.kind);
      if (
        mapping.phase !== taskMapping.phase ||
        category !== taskMapping.category ||
        overlay !== taskMapping.overlay
      ) {
        this.interruptForLegacyChange();
        interrupted = true;
      }
    } else if (this._taskQueue.length > 0) {
      this._taskQueue.length = 0;
      this._taskReturnPhase = 'idle';
      this._promoteDelay = 0;
    }
    if (!interrupted && this._taskOutcome && mapping.phase !== this._phase) {
      this._taskOutcome = null;
    }
    this.applyPhase(mapping.phase, category, overlay, s);
  }

  dispatch(event: CoreEvent): boolean {
    switch (event.type) {
      case 'ACTIVATE': {
        if (this._phase === 'activating' || this._phase === 'listening') return true;
        if (!canTransition(this._phase, 'activating')) {
          if (this._task || this._taskQueue.length > 0) this.interruptForLegacyChange();
          if (!this.enterPhase('idle')) return false;
        }
        return this.transitionTo('activating');
      }
      case 'DEACTIVATE':
        return this.deactivate();
      case 'CANCEL_ACTIVATION':
        return this._phase === 'activating' && this.transitionTo('idle');
      case 'LISTEN_START':
        return this.transitionTo('listening');
      case 'PROCESS_START':
        return this.enterPhase('processing');
      case 'RESPOND_START':
        return this.transitionTo('responding');
      case 'EXECUTE_START': {
        if (!canTransition(this._phase, 'executing')) return false;
        const overlay = event.category === 'system' ? event.overlay ?? null : null;
        return this.startTask(taskKindFromLegacy(event.category, overlay), nextTaskId());
      }
      case 'TASK_START':
        return this.startTask(event.kind, event.taskId, event.priority);
      case 'TASK_PROGRESS': {
        const progress = clampUnit(event.progress);
        if (event.taskId !== undefined) {
          if (this._task && this._task.id === event.taskId) {
            this._task.progress = progress;
            this._progress = progress;
            return true;
          }
          const queued = this._taskQueue.find((task) => task.id === event.taskId);
          if (queued) {
            queued.progress = progress;
            return true;
          }
          return false;
        }
        if (this._task) {
          this._task.progress = progress;
          this._progress = progress;
          return true;
        }
        if (this._phase !== 'executing') return false;
        this._progress = progress;
        return true;
      }
      case 'TASK_SUCCEED':
        if (event.message !== undefined) {
          this.completeResponse(event.message, 'completion');
        }
        return this.finishTask(
          event.taskId,
          'succeeded',
          event.resultKey,
          event.resultCount ?? null,
          null,
        );
      case 'TASK_FAIL':
        return this.finishTask(event.taskId, 'failed', undefined, null, event.message ?? null);
      case 'TASK_CANCEL':
        return this.finishTask(event.taskId, 'cancelled', undefined, null, null);
      case 'TASK_INTERRUPT':
        return this.finishTask(event.taskId, 'interrupted', undefined, null, null);
      case 'SUCCESS':
        if (this._task) {
          return this.finishTask(this._task.id, 'succeeded', event.resultKey, null, null);
        }
        if (!canTransition(this._phase, 'success')) return false;
        if (event.resultKey !== undefined) this._resultKey = event.resultKey;
        return this.transitionTo('success');
      case 'ERROR':
        if (this._task) {
          return this.finishTask(this._task.id, 'failed', undefined, null, event.message ?? null);
        }
        if (!canTransition(this._phase, 'error')) return false;
        this._errorMessage = event.message ?? null;
        return this.transitionTo('error');
      case 'PAUSE':
        if (this._phase === 'paused') return true;
        this._pausedPhase = this._phase;
        return this.transitionTo('paused');
      case 'RESUME':
        if (this._phase !== 'paused') return false;
        return this.transitionTo(this._pausedPhase);
      case 'GESTURE_READY':
        return this.transitionTo('gesture_ready');
      case 'DISMISS_GESTURE':
        return this._phase === 'gesture_ready' && this.transitionTo('idle');
      case 'RESPONSE_TEXT':
        this.setResponseText(event.text, event.kind ?? 'answer');
        return true;
    }
    return false;
  }

  setAudio(a: number, b: boolean, active = true) {
    this._audio = a;
    this._beat = b;
    this._inputActive = active;
  }
  setOutputAudio(a: number, b: boolean, active = true) {
    this._outputAudio = a;
    this._outputBeat = b;
    this._outputActive = active;
  }
  setProgress(p: number) { this._progress = clampUnit(p); }
  /** Records the user's message in the conversation before the request starts. */
  pushUserMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const message: ConversationMessage = {
      id: ++this._messageSeq,
      role: 'user',
      text: trimmed,
      complete: true,
    };
    this._messages = [...this._messages, message];
    this.trimMessages();
    this.notify();
  }

  /**
   * Sets the real response text shown by the holographic HUD. The caller owns
   * the phase transition (responding for answers, success for completion).
   * Never fabricates content — only displays text passed in from a real source.
   */
  setResponseText(text: string, kind: 'answer' | 'completion' = 'answer') {
    this._responseText = text;
    this._responseDisplayText = '';
    this._responseKind = kind;
    this._responseComplete = false;
    const message = this.ensureAssistantMessage();
    message.text = text;
    message.complete = false;
    this.notify();
  }

  /**
   * Starts a new response. Invalidates any previous response so HUD timers
   * belonging to older text can never dismiss the new one.
   */
  beginResponse(kind: 'answer' | 'completion' = 'answer') {
    this._responseToken += 1;
    this._responseText = '';
    this._responseDisplayText = '';
    this._responseKind = kind;
    this._responseComplete = false;
    this._activeAssistantId = null;
    this.notify();
  }

  /**
   * Appends a delta to the current response text during streaming.
   * Used by the assistant service for incremental SSE updates.
   * Never fabricates content — only appends real deltas from the provider.
   */
  appendResponseText(delta: string): void {
    if (!delta || delta.trim() === '') return;
    this._responseText += delta;
    this._responseComplete = false;
    const message = this.ensureAssistantMessage();
    message.text += delta;
    message.complete = false;
    this.notify();
  }

  /**
   * Appends a delta to the current response display text during streaming.
   * Used by the assistant service for incremental SSE updates (parsed display part).
   */
  appendResponseDisplayText(delta: string): void {
    if (!delta) return;
    this._responseDisplayText += delta;
    this.notify();
  }

  /** Marks the response as fully delivered so the HUD may schedule its dismissal. */
  completeResponse(text: string, kind: 'answer' | 'completion' = 'answer') {
    this._responseText = text;
    this._responseKind = kind;
    this._responseComplete = true;
    const message = this.ensureAssistantMessage();
    message.text = text;
    message.complete = true;
    this._activeAssistantId = null;
    this.notify();
  }

  /**
   * Marks the response display text as fully delivered.
   */
  completeResponseDisplayText(text: string) {
    this._responseDisplayText = text;
    this.notify();
  }

  /** Dismisses a completed response and returns the core to idle. */
  dismissResponse(): boolean {
    if (!this._responseComplete) return false;
    if (this._phase !== 'responding' && this._phase !== 'success') return false;
    return this.deactivate();
  }

  /** Clears any response and returns the core to idle (cancel/interrupt path). */
  cancelResponse(): boolean {
    return this.deactivate();
  }
  subscribe(fn: () => void) { this._listeners.add(fn); return () => { this._listeners.delete(fn); }; }

  getSnapshot() {
    return this._snapshot;
  }

  tick(dt: number) {
    this._phaseT += dt;
    if (this._transitionT < 1) this._transitionT = Math.min(1, this._transitionT + dt * 4);
    const a = AI_STATE_CONFIGS[this._prev];
    const b = AI_STATE_CONFIGS[this._state];
    const t = this._transitionT;
    const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    this._intensity = a.intensity + (b.intensity - a.intensity) * e;

    if (this._autoReturn) {
      const auto = autoReturnFor(this._phase);
      if (auto && this._phaseT >= auto.seconds) this.transitionTo(auto.to);
    }

    if (!this._task && this._taskQueue.length > 0) {
      if (this._promoteDelay > 0) this._promoteDelay = Math.max(0, this._promoteDelay - dt);
      if (this._promoteDelay <= 0) this.promoteNextTask();
    }
  }
  cfg() { return AI_STATE_CONFIGS[this._state]; }
  prevCfg() { return AI_STATE_CONFIGS[this._prev]; }

  params(): CoreParams {
    const p = this._params;
    p.phase = this._phase;
    p.prevPhase = this._prevPhase;
    p.phaseElapsed = this._phaseT;
    p.legacy = this._state;
    p.prevLegacy = this._prev;
    p.category = this._category;
    p.overlay = this._overlay;
    p.intensity = this._intensity;
    p.transitionT = this._transitionT;
    p.audio = this._audio;
    p.beat = this._beat;
    p.progress = this._progress;
    p.resultKey = this._resultKey;
    p.errorMessage = this._errorMessage;
    p.paused = this._phase === 'paused';
    p.taskKind = this._task?.kind ?? null;
    p.taskId = this._task?.id ?? null;
    p.taskProgress = this._task?.progress ?? null;
    p.taskStartedKey = this._taskStartedKey;
    p.taskOutcome = this._taskOutcome;
    p.taskOutcomeKey = this._taskOutcomeKey;
    return p;
  }

  private startTask(kind: TaskKind, taskId?: number, priority?: number): boolean {
    const id = taskId ?? nextTaskId();
    if (this._task?.id === id || this._taskQueue.some((task) => task.id === id)) return false;
    const task: ActiveTask = {
      id,
      kind,
      priority: taskPriority(kind, priority),
      progress: null,
    };

    if (!this._task) {
      if (this._taskQueue.length > 0) {
        this._taskQueue.push(task);
        return true;
      }
      if (this.activateTask(task, true)) return true;
      this._taskQueue.push(task);
      return true;
    }

    if (task.priority > this._task.priority) {
      this._taskQueue.push(this._task);
      this._task = null;
      if (this.activateTask(task, false)) return true;
      this._taskQueue.push(task);
      return true;
    }

    this._taskQueue.push(task);
    return true;
  }

  private activateTask(task: ActiveTask, captureReturn: boolean): boolean {
    if (!canTransition(this._phase, 'executing')) return false;
    if (captureReturn) this._taskReturnPhase = this.standbyPhase(this._phase);
    this._task = task;
    this._taskStartedKey += 1;
    this._taskOutcome = null;
    this._promoteDelay = 0;
    this._progress = task.progress ?? 0;
    const mapping = taskLegacyMapping(task.kind);
    const before = this._version;
    this.transitionTo('executing', mapping.category, mapping.overlay);
    if (this._version === before) this.notify();
    return true;
  }

  private finishTask(
    taskId: number | undefined,
    status: TaskOutcomeStatus,
    resultKey?: number,
    resultCount?: number | null,
    message?: string | null,
  ): boolean {
    if (taskId !== undefined) {
      if (this._task && this._task.id !== taskId) {
        const index = this._taskQueue.findIndex((task) => task.id === taskId);
        if (index >= 0) {
          this._taskQueue.splice(index, 1);
          return true;
        }
        return false;
      }
      if (!this._task) return false;
    }
    if (!this._task) return false;

    const task = this._task;
    this._task = null;
    this._taskOutcomeKey += 1;
    if (resultKey !== undefined) this._taskResultKey = resultKey;
    this._taskOutcome = {
      id: task.id,
      kind: task.kind,
      status,
      resultKey: this._taskResultKey,
      resultCount: resultCount ?? null,
      message: message ?? null,
    };
    this._resultKey = this._taskResultKey;
    this._progress = 0;
    this._promoteDelay = TASK_SETTLE_SECONDS;

    const before = this._version;
    if (status === 'succeeded') {
      this.transitionTo('success');
    } else if (status === 'failed') {
      this._errorMessage = message ?? null;
      this.transitionTo('error');
    } else {
      this.transitionTo(this.cancelReturnPhase());
    }
    if (this._version === before) this.notify();
    if (this._taskQueue.length === 0) this._taskReturnPhase = 'idle';
    return true;
  }

  private promoteNextTask(): boolean {
    if (this._task || this._taskQueue.length === 0 || this._promoteDelay > 0) return false;
    if (!canTransition(this._phase, 'executing')) return false;

    let best = 0;
    for (let i = 1; i < this._taskQueue.length; i++) {
      if (this._taskQueue[i].priority > this._taskQueue[best].priority) best = i;
    }
    const [task] = this._taskQueue.splice(best, 1);
    if (!this.activateTask(task, false)) {
      this._taskQueue.splice(best, 0, task);
      return false;
    }
    return true;
  }

  private interruptForLegacyChange() {
    if (this._task) {
      this._taskOutcomeKey += 1;
      this._taskOutcome = {
        id: this._task.id,
        kind: this._task.kind,
        status: 'interrupted',
        resultKey: this._taskResultKey,
        resultCount: null,
        message: null,
      };
      this._task = null;
      this._progress = 0;
    }
    this._taskQueue.length = 0;
    this._taskReturnPhase = 'idle';
    this._promoteDelay = 0;
  }

  private standbyPhase(phase: CorePhase): CorePhase {
    if (phase === 'paused') {
      return this._pausedPhase === 'paused' ? 'idle' : this.standbyPhase(this._pausedPhase);
    }
    if (phase === 'processing' || phase === 'listening') return phase;
    return 'idle';
  }

  private cancelReturnPhase(): CorePhase {
    if (canTransition(this._phase, this._taskReturnPhase)) return this._taskReturnPhase;
    return 'idle';
  }

  private trimMessages() {
    const max = 30;
    if (this._messages.length > max) {
      this._messages = this._messages.slice(this._messages.length - max);
    }
  }

  private ensureAssistantMessage(): ConversationMessage {
    if (this._activeAssistantId !== null) {
      const existing = this._messages.find((m) => m.id === this._activeAssistantId);
      if (existing) return existing;
    }
    const message: ConversationMessage = {
      id: ++this._messageSeq,
      role: 'assistant',
      text: '',
      complete: false,
    };
    this._messages = [...this._messages, message];
    this._activeAssistantId = message.id;
    this.trimMessages();
    return message;
  }

  private clearResponseState(): boolean {
    let changed = false;
    this._responseText = '';
    this._responseDisplayText = '';
    this._responseKind = null;
    this._responseComplete = false;
    if (this._activeAssistantId !== null) {
      const index = this._messages.findIndex((m) => m.id === this._activeAssistantId);
      if (index >= 0 && this._messages[index].text.trim() === '') {
        this._messages = this._messages.filter((_, i) => i !== index);
        changed = true;
      }
      this._activeAssistantId = null;
    }
    return changed;
  }

  private notify() {
    this._version += 1;
    this._snapshot = {
      version: this._version,
      phase: this._phase,
      messages: this._messages,
      responseText: this._responseText,
      responseDisplayText: this._responseDisplayText,
      responseComplete: this._responseComplete,
      responseToken: this._responseToken,
    };
    this._listeners.forEach((listener) => listener());
  }

  /**
   * Enters a phase even when the literal transition table does not allow it
   * directly (for example a new user request while an answer is still shown).
   * Falls back through idle so the animation state never gets stuck.
   */
  private enterPhase(next: CorePhase): boolean {
    if (canTransition(this._phase, next)) return this.transitionTo(next);
    if (!canTransition(this._phase, 'idle')) return false;
    if (this._phase !== 'idle') {
      if (this._task || this._taskQueue.length > 0) this.interruptForLegacyChange();
      if (!this.transitionTo('idle')) return false;
    }
    return canTransition('idle', next) && this.transitionTo(next);
  }

  /** Clears any response and returns to standby without leaving a task behind. */
  private deactivate(): boolean {
    const hadResponse = this._responseText !== '' || this._responseComplete;
    const clearedMessages = this.clearResponseState();

    if (this._phase === 'idle') {
      if (hadResponse || clearedMessages) this.notify();
      return true;
    }
    if (this._task || this._taskQueue.length > 0) this.interruptForLegacyChange();
    if (!this.transitionTo('idle')) {
      if (hadResponse || clearedMessages) this.notify();
      return false;
    }
    return true;
  }

  private transitionTo(
    next: CorePhase,
    category?: TaskCategory | null,
    overlay?: PhaseOverlay | null,
  ): boolean {
    if (!canTransition(this._phase, next)) return false;
    this._autoReturn = true;

    const clearsContext =
      next === 'idle' ||
      next === 'activating' ||
      next === 'listening' ||
      next === 'processing' ||
      next === 'gesture_ready';
    const nextCategory = clearsContext
      ? null
      : category === undefined
        ? this._category
        : category;
    const nextOverlay = clearsContext
      ? null
      : overlay === undefined
        ? this._overlay
        : overlay;

    let changed = false;
    if (next !== this._phase) {
      this._prevPhase = this._phase;
      this._phase = next;
      this._phaseT = 0;
      changed = true;
      // Clear response text when leaving the responding or success phases so a
      // stale answer is never shown under a new interaction.
      if (next !== 'responding' && next !== 'success') {
        if (this.clearResponseState()) changed = true;
      }
    }
    if (nextCategory !== this._category) {
      this._category = nextCategory;
      changed = true;
    }
    if (nextOverlay !== this._overlay) {
      this._overlay = nextOverlay;
      changed = true;
    }
    if (next !== 'error' && next !== 'paused' && this._errorMessage !== null) {
      this._errorMessage = null;
      changed = true;
    }

    const legacy = phaseToLegacyState(next, nextCategory, nextOverlay);
    if (legacy !== null && legacy !== this._state) {
      this._prev = this._state;
      this._state = legacy;
      this._transitionT = 0;
      changed = true;
    }

    if (changed) this.notify();
    return true;
  }

  private applyPhase(
    phase: CorePhase,
    category: TaskCategory | null,
    overlay: PhaseOverlay | null,
    legacy: AIState,
  ) {
    let changed = false;
    if (phase !== this._phase) {
      this._prevPhase = this._phase;
      this._phase = phase;
      this._phaseT = 0;
      changed = true;
      if (phase !== 'responding' && phase !== 'success') {
        if (this.clearResponseState()) changed = true;
      }
    }
    if (category !== this._category) {
      this._category = category;
      changed = true;
    }
    if (overlay !== this._overlay) {
      this._overlay = overlay;
      changed = true;
    }
    if (legacy !== this._state) {
      this._prev = this._state;
      this._state = legacy;
      this._transitionT = 0;
      changed = true;
    }
    if (phase !== 'error' && this._errorMessage !== null) {
      this._errorMessage = null;
      changed = true;
    }
    if (changed) this.notify();
  }
}
