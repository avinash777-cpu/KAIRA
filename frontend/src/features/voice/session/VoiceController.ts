import type { VoiceSnapshot, VoiceState, CommandLang } from './types';
import { INITIAL_SNAPSHOT, VOICE_STATES } from './types';
import {
  LISTEN_TIMEOUT_MS,
  MIN_RUN_MS,
  MIN_PITCHED_FRAMES,
  REPLY_WATCHDOG_MS,
  TTS_COOLDOWN_MS,
  FOLLOW_UP_WINDOW_MS,
  CONVERSATION_GRACE_MS,
  FOLLOW_UP_START_DELAY_MS,
  SLEEP_PHRASES,
  HARD_STOP_PHRASES,
} from '../config';
import { VoskWakeWord } from '../wake/VoskWakeWord';
import { mic } from '../audio/mic';
import { utteranceCapture } from '../capture/UtteranceCapture';
import { speechGate } from '../audio/SpeechGate';
import type { CaptureResult } from '../capture/UtteranceCapture';
import { sttClient } from '../stt/sttClient';
import { isHallucinatedText } from '../stt/textGuard';
import { setCoreVisualFlowState } from './CoreVisual';

type CaptureOrigin = 'wake' | 'follow_up' | 'barge_in';

function shallowEqual(a: VoiceSnapshot, b: VoiceSnapshot): boolean {
  return a.state === b.state
    && a.lang === b.lang
    && a.error === b.error
    && a.wakeReady === b.wakeReady
    && a.micReady === b.micReady
    && a.wakeCount === b.wakeCount
    && a.voskError === b.voskError
    && a.voskPartial === b.voskPartial
    && a.voskFinal === b.voskFinal
    && a.captureEndReason === b.captureEndReason
    && a.captureMs === b.captureMs
    && a.captureBytes === b.captureBytes
    && a.capturePeak === b.capturePeak
    && a.captureError === b.captureError
    && a.discardNote === b.discardNote
    && a.sttRequestMs === b.sttRequestMs
    && a.sttText === b.sttText
    && a.sttRawLanguage === b.sttRawLanguage
    && a.sttFinalLanguage === b.sttFinalLanguage
    && a.sttError === b.sttError
    && a.sttStatus === b.sttStatus
    && a.sttBody === b.sttBody
    && a.sttRetried === b.sttRetried
    && a.sttCandidates === b.sttCandidates
    && a.sttEnglishRatio === b.sttEnglishRatio
    && a.sttClientRetried === b.sttClientRetried
    && a.sttWinnerSource === b.sttWinnerSource
    && a.sttScoreGap === b.sttScoreGap
    && a.replyLanguage === b.replyLanguage
    && a.replyStatus === b.replyStatus;
}

export class VoiceController {
  private snapshot: VoiceSnapshot = INITIAL_SNAPSHOT;
  private subscribers = new Set<() => void>();
  private commandHandler: ((text: string, lang?: CommandLang) => void) | null = null;
  private wakeInterceptor: (() => void) | null = null;
  private micReadyInterval: number | null = null;
  private wakeCount = 0;
  private lastCapture: CaptureResult | null = null;

  private requestId = 0;
  private sttInFlight = 0;
  private replyPending = false;
  private abortReply: (() => void) | null = null;
  private speechActiveCheck: (() => boolean) | null = null;
  private interrupting = false;
  private cooldownUntil = 0;
  private captureOrigin: CaptureOrigin = 'wake';

  private captureTimeoutTimer: number | null = null;
  private replyWatchdogTimer: number | null = null;
  private followUpStartTimer: number | null = null;
  private followUpWindowTimer: number | null = null;
  private followUpRemaining = FOLLOW_UP_WINDOW_MS;
  /** When the last real command was heard; mishears within this span keep her listening. */
  private lastTurnAt = 0;
  private followUpStartedAt = 0;

  private followUpGateUnsub: (() => void) | null = null;
  private bargeInGateUnsub: (() => void) | null = null;

  subscribe(callback: () => void): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  getSnapshot(): VoiceSnapshot {
    return this.snapshot;
  }

  private replace(partial: Partial<VoiceSnapshot>): void {
    const next = { ...this.snapshot, ...partial };
    if (!shallowEqual(this.snapshot, next)) {
      this.snapshot = Object.freeze(next);
      this.notify();
    }
  }

  private notify(): void {
    for (const cb of this.subscribers) cb();
  }

  // ─── Wake word engine ───

  async startWakeWord(): Promise<void> {
    this.startMicReadyPolling();

    await VoskWakeWord.start({
      onWake: (phrase, text, isPartial) => this.handleWake(phrase, text, isPartial),
      onShutdown: () => this.handleShutdownPhrase(),
      onPartial: (text) => this.handlePartial(text),
      onFinal: (text) => this.handleFinal(text),
      onError: (err) => this.handleVoskError(err),
      isWakeBlocked: () => this.isSpeechBlocked(),
    });

    this.replace({ wakeReady: false, voskError: null });
  }

  private startMicReadyPolling(): void {
    if (this.micReadyInterval) return;
    this.micReadyInterval = window.setInterval(() => {
      const ready = mic.isMicReady();
      if (ready !== this.snapshot.micReady) {
        this.replace({ micReady: ready });
      }
    }, 500);
  }

  private stopMicReadyPolling(): void {
    if (this.micReadyInterval) {
      clearInterval(this.micReadyInterval);
      this.micReadyInterval = null;
    }
  }

  stopWakeWord(): void {
    VoskWakeWord.stop();
    this.stopMicReadyPolling();
    this.replace({ wakeReady: false, micReady: false });
  }

  /**
   * The wake word is only accepted in SLEEPING/PAUSED. Every other state has its
   * own capture path, so a wake during ANSWERING/FOLLOW_UP must not restart the
   * flow. The short TTS cooldown prevents the tail of the answer waking her.
   */
  private isSpeechBlocked(): boolean {
    const state = this.snapshot.state;
    if (state === VOICE_STATES.SLEEPING || state === VOICE_STATES.PAUSED) {
      return Date.now() < this.cooldownUntil;
    }
    return true;
  }

  getWakeBlockReason(): string | null {
    if (!VoskWakeWord.isLoaded()) return 'engine_not_loaded';
    const state = this.snapshot.state;
    if (state === VOICE_STATES.CAPTURING) return 'capturing';
    if (state === VOICE_STATES.PROCESSING) return 'processing';
    if (state === VOICE_STATES.ANSWERING) return 'answering';
    if (state === VOICE_STATES.FOLLOW_UP) return 'follow_up';
    if (VoskWakeWord.isSettling()) return 'settling';
    const remaining = this.cooldownUntil - Date.now();
    if (remaining > 0) return `tts_cooldown ${(remaining / 1000).toFixed(1)}s`;
    return null;
  }

  private shutdownHandler: (() => void) | null = null;
  private followUpWindowProvider: (() => number) | null = null;

  /** Lets the app listen longer while it waits for an answer, e.g. a pick from a list. */
  setFollowUpWindowProvider(provider: (() => number) | null): void {
    this.followUpWindowProvider = provider;
  }

  setShutdownHandler(handler: (() => void) | null): void {
    this.shutdownHandler = handler;
  }

  /** "Kaira shut down" said in one breath is acted on without a second capture. */
  private handleShutdownPhrase(): void {
    const followUp = this.snapshot.state === VOICE_STATES.FOLLOW_UP;
    if ((!followUp && this.isSpeechBlocked()) || VoskWakeWord.isSettling()) return;
    console.log('[KAIRA voice] Shutdown phrase matched');
    this.wakeInterceptor?.();
    if (followUp) this.transition(VOICE_STATES.SLEEPING, 'shutdown');
    this.shutdownHandler?.();
  }

  private handleWake(phrase: string, text: string, isPartial: boolean): void {
    if (this.isSpeechBlocked()) {
      console.log('[KAIRA voice] Wake matched while blocked:', this.getWakeBlockReason());
      return;
    }
    this.wakeInterceptor?.();
    console.log('[KAIRA voice] Wake matched:', phrase, 'partial:', isPartial, 'text:', text);
    if (VoskWakeWord.isSettling()) {
      console.log('[KAIRA voice] Wake matched during recognizer settling, ignoring');
      return;
    }
    this.wakeCount += 1;
    this.replace({
      wakeReady: true,
      voskError: null,
      wakeCount: this.wakeCount,
      lang: 'en',
      captureError: null,
      discardNote: null,
      sttText: null,
      sttRawLanguage: null,
      sttFinalLanguage: null,
      sttError: null,
      sttStatus: null,
      sttBody: null,
      sttRequestMs: 0,
      sttRetried: false,
      sttCandidates: [],
      sttEnglishRatio: null,
      sttClientRetried: false,
      sttWinnerSource: null,
      sttScoreGap: null,
      replyLanguage: null,
      replyStatus: 'idle',
    });
    this.captureOrigin = 'wake';
    this.transition(VOICE_STATES.CAPTURING, 'wake');
  }

  // ─── State machine ───

  private transition(next: VoiceState, reason: string): void {
    const prev = this.snapshot.state;
    if (prev === next) return;
    console.log(`[KAIRA voice] ${prev} -> ${next} (${reason})`);
    this.clearTransitionTimers(prev, next);
    this.replace({ state: next });
    setCoreVisualFlowState(next);
    this.onEnter(next);
  }

  private clearTransitionTimers(prev: VoiceState, next: VoiceState): void {
    this.clearFollowUpStartTimer();

    if (next !== VOICE_STATES.FOLLOW_UP) {
      this.clearFollowUpWindow();
      this.stopFollowUpGate();
    }
    if (next !== VOICE_STATES.CAPTURING) {
      this.clearCaptureTimeout();
    }
    if (next !== VOICE_STATES.PROCESSING && next !== VOICE_STATES.ANSWERING) {
      this.clearReplyWatchdog();
      this.stopBargeInMonitor();
    }
    if (prev === VOICE_STATES.ANSWERING && next !== VOICE_STATES.ANSWERING) {
      this.cooldownUntil = Date.now() + TTS_COOLDOWN_MS;
    }

    if (next === VOICE_STATES.SLEEPING || next === VOICE_STATES.PAUSED) {
      this.stopBargeInMonitor();
      if (utteranceCapture.isActive()) utteranceCapture.cancel();
      this.requestId += 1;
      const abort = this.abortReply;
      this.abortReply = null;
      abort?.();
      this.replyPending = false;
      this.replace({ replyStatus: 'idle' });
    }
  }

  private onEnter(next: VoiceState): void {
    switch (next) {
      case VOICE_STATES.CAPTURING:
        this.requestId += 1;
        this.startCapture();
        this.startCaptureTimeout();
        break;
      case VOICE_STATES.PROCESSING:
        this.startBargeInMonitor();
        break;
      case VOICE_STATES.ANSWERING:
        this.startBargeInMonitor();
        break;
      case VOICE_STATES.FOLLOW_UP:
        this.startFollowUpGate();
        this.startFollowUpWindow();
        break;
      default:
        break;
    }
  }

  // ─── Capture ───

  private startCapture(): void {
    this.replace({ discardNote: null, lang: 'en' });
    const token = this.requestId;
    utteranceCapture.start((result) => {
      if (token !== this.requestId) return;
      this.handleCaptureResult(result);
      // About 0.7 s already spoken before the follow-up was noticed.
    }, this.captureOrigin === 'follow_up' ? mic.getRingBufferFrames().slice(-23) : []);
  }

  private startCaptureTimeout(): void {
    this.clearCaptureTimeout();
    this.captureTimeoutTimer = window.setTimeout(() => {
      this.captureTimeoutTimer = null;
      if (this.snapshot.state !== VOICE_STATES.CAPTURING) return;
      if (utteranceCapture.isActive()) utteranceCapture.cancel();
      this.transition(VOICE_STATES.SLEEPING, 'capture-timeout');
    }, LISTEN_TIMEOUT_MS + 500);
  }

  private clearCaptureTimeout(): void {
    if (this.captureTimeoutTimer !== null) {
      window.clearTimeout(this.captureTimeoutTimer);
      this.captureTimeoutTimer = null;
    }
  }

  private handleCaptureResult(result: CaptureResult): void {
    this.clearCaptureTimeout();
    this.lastCapture = result;

    this.replace({
      captureEndReason: result.endReason,
      captureMs: result.captureMs,
      captureBytes: result.bytes,
      capturePeak: result.peak,
      captureError: null,
    });

    if (this.snapshot.state !== VOICE_STATES.CAPTURING) return;

    if (result.endReason === 'cancelled') {
      this.transition(VOICE_STATES.SLEEPING, 'capture-cancelled');
      return;
    }

    const speechCheck = `run ${result.longestRunMs} ms, pitched ${result.pitchedFrames}`;
    const audibleEnd = result.endReason === 'speech'
      || result.endReason === 'silence'
      || result.endReason === 'max';
    const passed = audibleEnd
      && result.longestRunMs >= MIN_RUN_MS
      && result.pitchedFrames >= MIN_PITCHED_FRAMES;
    const note = passed ? `speech: ${speechCheck}` : `discarded: no speech (${speechCheck})`;

    this.replace({ discardNote: note });
    if (!passed) {
      console.log(`[KAIRA voice] ${note}`);
      this.setError("Didn't hear anything");
      // Re-arming here restarted the follow-up window every time, so noise could
      // loop forever and keep the wake word blocked.
      this.keepListeningOr('capture-empty');
      return;
    }

    console.log(`[KAIRA voice] Speech check passed: ${speechCheck}`);
    this.transition(VOICE_STATES.PROCESSING, 'capture-speech');
    void this.runStt(result.wav, speechCheck);
  }

  private async runStt(wav: Uint8Array, speechCheck: string): Promise<void> {
    this.sttInFlight += 1;
    const token = this.requestId;

    try {
      const response = await sttClient.transcribe(wav);
      // A stop/barge-in during STT invalidates this turn: drop the stale result.
      if (token !== this.requestId) return;
      const finalLang = response.language;
      const spoken = response.text.trim();

      this.replace({
        sttRequestMs: response.ms,
        sttText: spoken || null,
        sttRawLanguage: response.rawLanguage,
        sttFinalLanguage: finalLang,
        sttError: null,
        sttStatus: null,
        sttBody: null,
        sttRetried: response.retried,
        sttCandidates: response.candidates,
        sttEnglishRatio: response.englishRatio,
        sttClientRetried: response.clientRetried,
        sttWinnerSource: response.winnerSource,
        sttScoreGap: response.scoreGap,
        replyLanguage: finalLang,
      });
      console.log(`[KAIRA voice] STT resolved: raw=${response.rawLanguage ?? 'null'} final=${finalLang} source=${response.winnerSource} retried=${response.retried}`);

      if (spoken.length === 0) {
        this.handleEmptyTranscript();
        return;
      }

      if (this.isSleepPhrase(spoken)) {
        console.log('[KAIRA voice] Sleep phrase detected:', spoken);
        this.handleStopCommand('sleep');
        return;
      }

      if (this.isHardStopPhrase(spoken)) {
        console.log('[KAIRA voice] Hard stop detected:', spoken);
        this.handleStopCommand('hard');
        return;
      }

      // Checked after the stop commands, which must always win.
      if (isHallucinatedText(spoken)) {
        console.log('[KAIRA voice] Ignoring likely silence transcript');
        this.handleEmptyTranscript();
        return;
      }

      // Noise often comes back as a short, unsure "sentence"; answering it gives random replies.
      const score = response.candidates.find((c) => c.source === response.winnerSource)?.avgLogprob ?? null;
      const unsure = score !== null && score < -1 && response.englishRatio === 0;
      if (unsure || /^(?:ok|okay|hmm+|um+|uh+|yeah)[.!?]*$/i.test(spoken)) {
        console.log('[KAIRA voice] Ignoring unclear or filler transcript');
        this.handleEmptyTranscript();
        return;
      }

      if (this.isNameToken(spoken)) {
        console.log('[KAIRA voice] Name token only; returning to follow-up');
        this.captureOrigin = 'follow_up';
        this.transition(VOICE_STATES.FOLLOW_UP, 'name-only');
        return;
      }

      this.setLang(finalLang);
      if (!this.commandHandler) {
        console.warn('[KAIRA voice] No reply handler registered; returning to standby');
        this.setError('Reply unavailable');
        this.transition(VOICE_STATES.SLEEPING, 'no-handler');
        return;
      }

      this.replyPending = true;
      this.replace({ replyStatus: 'pending' });
      this.startReplyWatchdog();
      this.lastTurnAt = Date.now();
      console.log(`[KAIRA voice] Dispatching reply for STT text (${spoken.length} chars, ${finalLang})`);
      try {
        const abort = this.commandHandler(spoken, finalLang);
        if (typeof abort === 'function') {
          this.abortReply = abort;
        }
      } catch (err) {
        console.error('[KAIRA voice] Reply dispatch failed:', err instanceof Error ? err.message : 'unknown');
        this.clearReplyWatchdog();
        this.replyPending = false;
        this.replace({ replyStatus: 'error' });
        this.setError('Reply failed');
        this.transition(VOICE_STATES.SLEEPING, 'dispatch-failed');
      }
    } catch (err) {
      const sttErr = err as { status?: number; body?: string; message?: string; code?: string | null; clientRetried?: boolean };
      const status = sttErr.status ?? 0;
      const body = sttErr.body ?? '';
      const code = sttErr.code ?? null;

      let visibleError: string;
      if (status === 503 && (code === 'stt_not_configured' || body.includes('stt_not_configured'))) {
        visibleError = 'No STT key';
      } else if (status === 408 || status === 504 || code === 'timeout') {
        visibleError = 'STT timeout';
      } else if (status === 0) {
        visibleError = 'STT network error';
      } else {
        visibleError = `STT error ${status}`;
      }

      if (token !== this.requestId) return;
      this.replace({
        sttRequestMs: 0,
        sttText: null,
        sttRawLanguage: null,
        sttFinalLanguage: null,
        sttError: visibleError,
        sttStatus: status || null,
        sttBody: body || null,
        sttRetried: false,
        sttCandidates: [],
        sttEnglishRatio: null,
        sttClientRetried: sttErr.clientRetried === true,
        sttWinnerSource: null,
        sttScoreGap: null,
        replyLanguage: null,
        replyStatus: 'idle',
      });
      this.setError(visibleError);
      console.error(`[KAIRA voice] STT failed: ${visibleError} (status=${status} code=${code ?? 'none'} body=${body})`);
      if (this.snapshot.state === VOICE_STATES.PROCESSING) {
        this.keepListeningOr('stt-error');
      }
    } finally {
      this.sttInFlight -= 1;
      // Failure paths have no reply to wait for; never leave the controller
      // stuck on PROCESSING. A dispatched reply keeps PROCESSING/ANSWERING
      // until the assistant reports completion, cancellation, or error.
      if (!this.replyPending && this.snapshot.state === VOICE_STATES.PROCESSING) {
        this.keepListeningOr('stt-empty');
      }
    }
  }

  /**
   * After a mishear, noise or a failed reply, keep listening for a short while
   * instead of going back to sleep, so the user need not say the wake word again.
   * The span runs from the last real command, so noise alone can never hold her awake.
   */
  private keepListeningOr(reason: string): void {
    const recent = Date.now() - this.lastTurnAt < CONVERSATION_GRACE_MS;
    const state = this.snapshot.state;
    if (recent && (state === VOICE_STATES.PROCESSING || state === VOICE_STATES.CAPTURING || state === VOICE_STATES.ANSWERING)) {
      this.captureOrigin = 'follow_up';
      this.transition(VOICE_STATES.FOLLOW_UP, reason);
      return;
    }
    this.transition(VOICE_STATES.SLEEPING, reason);
  }

  private handleEmptyTranscript(): void {
    this.setError("Didn't catch that");
    this.keepListeningOr('empty-transcript');
  }

  // ─── Reply completion ───

  notifyResponseComplete(): void {
    if (!this.replyPending) return;
    this.clearReplyWatchdog();
    this.replyPending = false;
    this.replace({ replyStatus: 'complete' });

    const state = this.snapshot.state;
    if (state === VOICE_STATES.SLEEPING
      || state === VOICE_STATES.PAUSED
      || state === VOICE_STATES.CAPTURING
      || state === VOICE_STATES.FOLLOW_UP) return;

    if (state === VOICE_STATES.PROCESSING) {
      this.transition(VOICE_STATES.ANSWERING, 'answer-ready');
    }
    if (this.isSpeechActive()) return; // TTS release will enter follow-up
    this.enterFollowUp();
  }

  notifyResponseError(): void {
    if (!this.replyPending) return;
    this.clearReplyWatchdog();
    this.replyPending = false;
    this.replace({ replyStatus: 'error' });
    this.setError('Reply failed');
    const state = this.snapshot.state;
    if (state !== VOICE_STATES.PROCESSING && state !== VOICE_STATES.ANSWERING) return;
    this.keepListeningOr('reply-error');
  }

  private startReplyWatchdog(): void {
    this.clearReplyWatchdog();
    this.replyWatchdogTimer = window.setTimeout(() => {
      this.replyWatchdogTimer = null;
      if (!this.replyPending) return;
      this.replyPending = false;
      this.replace({ replyStatus: 'error' });
      this.setError('Reply timed out');
      this.transition(VOICE_STATES.SLEEPING, 'reply-watchdog');
      console.warn('[KAIRA voice] Reply watchdog fired: returning to standby');
    }, REPLY_WATCHDOG_MS);
  }

  private clearReplyWatchdog(): void {
    if (this.replyWatchdogTimer !== null) {
      window.clearTimeout(this.replyWatchdogTimer);
      this.replyWatchdogTimer = null;
    }
  }

  // ─── Follow-up ───

  /**
   * Follow-up starts only after the reply stream is closed, the TTS queue is
   * empty and nothing is playing. This single guard is the only place that
   * decides it is safe to arm the follow-up window.
   */
  enterFollowUp(): void {
    if (this.replyPending) return;
    if (this.isSpeechActive()) return;
    if (this.sttInFlight > 0) return;
    if (utteranceCapture.isActive()) return;
    const state = this.snapshot.state;
    if (state === VOICE_STATES.SLEEPING || state === VOICE_STATES.PAUSED) return;
    if (state === VOICE_STATES.FOLLOW_UP) return;
    if (this.followUpStartTimer !== null) return;
    this.scheduleFollowUp();
  }

  private scheduleFollowUp(): void {
    this.clearFollowUpStartTimer();
    this.followUpStartTimer = window.setTimeout(() => {
      this.followUpStartTimer = null;
      const state = this.snapshot.state;
      if (state === VOICE_STATES.ANSWERING || state === VOICE_STATES.PROCESSING) {
        this.transition(VOICE_STATES.FOLLOW_UP, 'follow-up-start');
      }
    }, FOLLOW_UP_START_DELAY_MS);
  }

  private clearFollowUpStartTimer(): void {
    if (this.followUpStartTimer !== null) {
      window.clearTimeout(this.followUpStartTimer);
      this.followUpStartTimer = null;
    }
  }

  private startFollowUpGate(): void {
    this.stopFollowUpGate();
    this.followUpGateUnsub = speechGate.subscribe((isOpen) => {
      if (this.snapshot.state !== VOICE_STATES.FOLLOW_UP) {
        this.stopFollowUpGate();
        return;
      }
      if (isOpen) {
        this.pauseFollowUpWindow();
        this.captureOrigin = 'follow_up';
        this.transition(VOICE_STATES.CAPTURING, 'follow-up-speech');
      } else {
        this.resumeFollowUpWindow();
      }
    }, 'normal');
  }

  private stopFollowUpGate(): void {
    if (this.followUpGateUnsub) {
      this.followUpGateUnsub();
      this.followUpGateUnsub = null;
    }
  }

  private startFollowUpWindow(): void {
    this.clearFollowUpWindow();
    this.followUpRemaining = this.followUpWindowProvider?.() ?? FOLLOW_UP_WINDOW_MS;
    this.followUpStartedAt = performance.now();
    this.followUpWindowTimer = window.setTimeout(() => {
      this.followUpWindowTimer = null;
      if (this.snapshot.state === VOICE_STATES.FOLLOW_UP) {
        console.log('[KAIRA voice] Follow-up window expired: returning to SLEEPING');
        this.transition(VOICE_STATES.SLEEPING, 'follow-up-expired');
      }
    }, this.followUpRemaining);
  }

  private pauseFollowUpWindow(): void {
    if (this.followUpWindowTimer === null) return;
    window.clearTimeout(this.followUpWindowTimer);
    this.followUpWindowTimer = null;
    this.followUpRemaining = Math.max(
      0,
      this.followUpRemaining - (performance.now() - this.followUpStartedAt),
    );
  }

  private resumeFollowUpWindow(): void {
    if (this.followUpWindowTimer !== null) return;
    if (this.snapshot.state !== VOICE_STATES.FOLLOW_UP) return;
    if (this.followUpRemaining <= 0) {
      this.transition(VOICE_STATES.SLEEPING, 'follow-up-expired');
      return;
    }
    this.followUpStartedAt = performance.now();
    this.followUpWindowTimer = window.setTimeout(() => {
      this.followUpWindowTimer = null;
      if (this.snapshot.state === VOICE_STATES.FOLLOW_UP) {
        this.transition(VOICE_STATES.SLEEPING, 'follow-up-expired');
      }
    }, this.followUpRemaining);
  }

  private clearFollowUpWindow(): void {
    if (this.followUpWindowTimer !== null) {
      window.clearTimeout(this.followUpWindowTimer);
      this.followUpWindowTimer = null;
    }
  }

  // ─── Barge-in and stop commands ───

  private startBargeInMonitor(): void {
    if (this.bargeInGateUnsub) return;
    this.bargeInGateUnsub = speechGate.subscribe((isOpen) => {
      // Never throw away a question that is still being transcribed.
      if (!isOpen || this.sttInFlight > 0) return;
      const state = this.snapshot.state;
      if (state !== VOICE_STATES.PROCESSING && state !== VOICE_STATES.ANSWERING) return;
      this.handleBargeIn();
    }, 'barge-in');
  }

  private stopBargeInMonitor(): void {
    if (!this.bargeInGateUnsub) return;
    this.bargeInGateUnsub();
    this.bargeInGateUnsub = null;
  }

  /** Cancel audio first, then abort the reply stream and invalidate stale STT. */
  private cancelSpeechAndReply(): void {
    this.requestId += 1;
    this.interrupting = true;
    try {
      this.wakeInterceptor?.(); // ttsController.stop(): stops audio, clears queue, aborts prefetch
      const abort = this.abortReply;
      this.abortReply = null;
      abort?.();
      this.clearReplyWatchdog();
      this.replyPending = false;
      this.replace({ replyStatus: 'idle' });
    } finally {
      this.interrupting = false;
    }
  }

  private handleBargeIn(): void {
    const state = this.snapshot.state;
    if (state !== VOICE_STATES.PROCESSING && state !== VOICE_STATES.ANSWERING) return;
    console.log('[KAIRA voice] Barge-in speech detected, interrupting');
    this.stopBargeInMonitor();
    this.cancelSpeechAndReply();
    this.captureOrigin = 'barge_in';
    this.transition(VOICE_STATES.CAPTURING, 'barge-in');
  }

  private handleStopCommand(kind: 'hard' | 'sleep'): void {
    this.cancelSpeechAndReply();
    this.stopBargeInMonitor();
    if (kind === 'sleep') {
      this.transition(VOICE_STATES.SLEEPING, 'sleep-command');
      return;
    }
    this.captureOrigin = 'follow_up';
    this.transition(VOICE_STATES.FOLLOW_UP, 'hard-stop');
  }

  /** Stop words are detected on interim and final recognizer results. */
  private maybeHandleStopFromRecognizer(text: string): void {
    const state = this.snapshot.state;
    if (state !== VOICE_STATES.PROCESSING && state !== VOICE_STATES.ANSWERING) return;
    // A question is still being transcribed: a stray word heard meanwhile must not cancel it.
    if (state === VOICE_STATES.PROCESSING && this.sttInFlight > 0) return;
    if (this.isSleepPhrase(text)) {
      this.handleStopCommand('sleep');
      return;
    }
    if (this.isHardStopPhrase(text)) {
      this.handleStopCommand('hard');
      return;
    }
    // The name interrupts speech only; before that it is left over from the wake.
    if (state === VOICE_STATES.ANSWERING && this.isNameToken(text)) this.handleBargeIn();
  }

  // ─── Phrase helpers ───

  private normalize(text: string): string {
    return text.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  private matchesPhrase(text: string, phrases: readonly string[]): boolean {
    // Letters and vowel signs of any script, so Telugu and Hindi words survive.
    const norm = text.toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
      .replace(/^(?:kaira|కైరా|कायरा) (?=.)/, '');
    return norm.length > 0 && ((phrases as readonly string[]).includes(norm)
      || (phrases as readonly string[]).includes(`kaira ${norm}`));
  }

  private isSleepPhrase(text: string): boolean {
    return this.matchesPhrase(text, SLEEP_PHRASES);
  }

  private isHardStopPhrase(text: string): boolean {
    return this.matchesPhrase(text, HARD_STOP_PHRASES);
  }

  private isNameToken(text: string): boolean {
    const norm = this.normalize(text);
    const tokens = norm.split(' ').filter(Boolean);
    return tokens.some(t => ['kaira', 'kyra', 'kira', 'kara'].includes(t));
  }

  private isSpeechActive(): boolean {
    return this.speechActiveCheck?.() ?? false;
  }

  setSpeechActivityCheck(check: (() => boolean) | null): void {
    this.speechActiveCheck = check;
  }

  // ─── Recognizer callbacks ───

  private handlePartial(text: string): void {
    this.replace({ voskPartial: text });
    this.maybeHandleStopFromRecognizer(text);
  }

  private handleFinal(text: string): void {
    this.replace({ voskFinal: text });
    this.maybeHandleStopFromRecognizer(text);
  }

  private handleVoskError(err: string): void {
    console.error('[KAIRA voice] Vosk error:', err);
    this.replace({ voskError: err, wakeReady: false });
    if (this.snapshot.state === VOICE_STATES.CAPTURING) {
      this.transition(VOICE_STATES.SLEEPING, 'vosk-error');
    }
  }

  // ─── Public façade ───

  setState(state: VoiceState): void {
    switch (state) {
      case VOICE_STATES.ANSWERING:
        if (this.snapshot.state === VOICE_STATES.PROCESSING
          || this.snapshot.state === VOICE_STATES.ANSWERING) {
          this.transition(VOICE_STATES.ANSWERING, 'tts-start');
        }
        return;
      case VOICE_STATES.SLEEPING:
        if (this.interrupting) return;
        this.transition(VOICE_STATES.SLEEPING, 'set-state');
        return;
      case VOICE_STATES.PAUSED:
        this.transition(VOICE_STATES.PAUSED, 'set-state');
        return;
      case VOICE_STATES.FOLLOW_UP:
        this.enterFollowUp();
        return;
      case VOICE_STATES.CAPTURING:
        this.captureOrigin = 'wake';
        this.transition(VOICE_STATES.CAPTURING, 'set-state');
        return;
      case VOICE_STATES.PROCESSING:
        this.transition(VOICE_STATES.PROCESSING, 'set-state');
        return;
    }
  }

  setLang(lang: CommandLang): void {
    this.replace({ lang });
  }

  setError(error: string | null): void {
    this.replace({ error });
  }

  setWakeReady(ready: boolean): void {
    this.replace({ wakeReady: ready });
  }

  setMicReady(ready: boolean): void {
    this.replace({ micReady: ready });
  }

  wake(): void {
    if (this.isSpeechBlocked()) {
      console.log('[KAIRA voice] Manual wake blocked:', this.getWakeBlockReason());
      return;
    }
    const state = this.snapshot.state;
    if (state !== VOICE_STATES.SLEEPING && state !== VOICE_STATES.PAUSED) return;
    this.wakeInterceptor?.();
    this.captureOrigin = 'wake';
    this.transition(VOICE_STATES.CAPTURING, 'manual-wake');
  }

  wakeNow(): void {
    this.cooldownUntil = 0;
    if (this.snapshot.state === VOICE_STATES.ANSWERING) return;
    this.wake();
  }

  pause(): void {
    if (this.snapshot.state !== VOICE_STATES.PAUSED) {
      this.transition(VOICE_STATES.PAUSED, 'pause');
    }
  }

  togglePause(): void {
    if (this.snapshot.state === VOICE_STATES.PAUSED) {
      this.transition(VOICE_STATES.SLEEPING, 'unpause');
    } else {
      this.pause();
    }
  }

  setCommandHandler(handler: (text: string, lang?: CommandLang) => (() => void) | void): void {
    this.commandHandler = handler;
  }

  setWakeInterceptor(interceptor: (() => void) | null): void {
    this.wakeInterceptor = interceptor;
  }

  handleCommand(text: string): void {
    this.commandHandler?.(text, this.snapshot.lang);
  }

  getLastCapture(): CaptureResult | null {
    return this.lastCapture;
  }

  // ─── Debug getters ───

  getVoskChunksFedPerSecond(): number {
    return VoskWakeWord.getChunksFedPerSecond();
  }

  getVoskChunksFedTotal(): number {
    return VoskWakeWord.getChunksFedTotal();
  }

  getVoskResultCount(): number {
    return VoskWakeWord.getResultCount();
  }

  getVoskLastResultAt(): number | null {
    return VoskWakeWord.getLastResultAt();
  }

  isVoskModelFetchComplete(): boolean {
    return VoskWakeWord.isModelFetchComplete();
  }

  getVoskRecognizerState(): string {
    return VoskWakeWord.getRecognizerState();
  }

  getWakeCount(): number {
    return this.wakeCount;
  }

  getInputLevel(): number {
    return mic.getCurrentLevel();
  }
}

export const voiceSession = new VoiceController();
