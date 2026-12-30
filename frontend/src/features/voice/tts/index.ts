import { useSyncExternalStore } from 'react';
import { countScriptChars } from '../../../../../backend/shared/language';
import {
  AUDITION_VOICES,
  TTS_SAMPLE_SENTENCES,
  VOICE_ALLOWLIST,
  VOICE_CONFIGS,
  formatPitchHz,
  formatRatePercent,
  loadVoiceOverrides,
  parsePitchHz,
  parseRatePercent,
  voiceConfigFor,
} from '../../../../../backend/shared/voices';
import {
  TTS_ENABLED_STORAGE_KEY,
  TTS_MAX_SENTENCE_CHARS,
  TTS_MIN_SENTENCE_WORDS,
  TTS_PREFETCH_AHEAD,
  TTS_RETRY_DELAY_MS,
  TTS_SENTENCE_ATTEMPTS,
  VOICE_NAMES,
} from '../config';
import { mic } from '../audio/mic';
import { parseStreamingLines } from '../reply/textPrep';
import { voiceSession } from '../session';
import { VOICE_STATES, type CommandLang } from '../session/types';
import { splitCompleteSentences, splitSentences } from './sentenceSplit';
import { finalizeSpeechSentence, sanitizeSpeechText, speechLangFor } from './speechText';
import { speechRange } from './trimSilence';
import { ttsClient, TtsRequestError } from './ttsClient';

const LOCALE = { en: 'en-IN', hi: 'hi-IN', te: 'te-IN' } as const;
const canSpeakLocally = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;

// Female voices that come with macOS.
const MAC_VOICES = { en: /veena|isha|samantha/i, hi: /lekha/i, te: /geeta|vani/i } as const;
const macVoice = (lang: keyof typeof LOCALE): SpeechSynthesisVoice | undefined => (canSpeakLocally()
  ? window.speechSynthesis.getVoices().find((v) => MAC_VOICES[lang].test(v.name) && v.lang.startsWith(lang))
  : undefined);
// The list of voices loads in the background; asking once starts it.
if (canSpeakLocally()) window.speechSynthesis.getVoices();

/** Speaks with the computer's voice. False when that is not possible. */
function speakLocally(item: { text: string; lang: keyof typeof LOCALE }, stale: () => boolean, onStart: () => void): Promise<boolean> {
  if (!canSpeakLocally()) return Promise.resolve(false);
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(item.text);
    utterance.lang = LOCALE[item.lang];
    const voice = macVoice(item.lang);
    if (voice) utterance.voice = voice;
    const done = (ok: boolean) => { clearInterval(watch); clearTimeout(limit); resolve(ok); };
    const watch = setInterval(() => { if (stale()) { window.speechSynthesis.cancel(); done(true); } }, 100);
    const limit = setTimeout(() => done(false), 20_000);
    utterance.onstart = onStart;
    utterance.onend = () => done(true);
    utterance.onerror = () => done(false);
    window.speechSynthesis.speak(utterance);
  });
}

export type TtsState = 'idle' | 'loading' | 'speaking';

export interface TtsSnapshot {
  readonly state: TtsState;
  readonly muted: boolean;
  readonly error: string | null;
  /** Voice and language of the most recent synthesized sentence. */
  readonly lastVoice: string | null;
  readonly lastLang: CommandLang | null;
  /** Script of the most recent synthesized sentence. */
  readonly lastScript: 'native' | 'latin' | null;
  /** First 60 characters of the most recent synthesized sentence (debug only). */
  readonly lastPreview: string | null;
  /** Zero-based display line of the reply that is currently being spoken. */
  readonly spokenLine: number | null;
}

export interface TtsAuditionOptions {
  lang?: string;
  voice?: string;
  rate?: string;
  pitch?: string;
  text?: string;
}

interface QueueItem {
  text: string;
  lang: CommandLang;
  voice: string;
  rate?: string;
  pitch?: string;
  lineIndex: number;
  /** When the sentence text became available (for gap timing). */
  queuedAt?: number;
}

interface Prefetch {
  generation: number;
  abort: AbortController;
  promise: Promise<ArrayBuffer>;
}

type Mode = 'reply' | 'audition' | null;

const UNAVAILABLE = 'TTS unavailable';

/** Short, key-free reason for a sentence-level Edge TTS failure. */
function describeTtsFailure(error: unknown): string {
  if (error instanceof TtsRequestError) {
    if (error.status === 503) return 'not configured';
    if (error.code === 'timeout') return 'timeout';
    if (error.code === 'aborted') return 'stopped';
    if (error.code === 'network_error' || error.status === 0) return 'network error';
    if (error.code === 'empty_audio') return 'empty audio';
    return error.code ? `${error.status} ${error.code}` : `status ${error.status}`;
  }
  if (error instanceof Error) {
    switch (error.message) {
      case 'tts_playback_failed':
        return 'playback failed';
      case 'tts_audio_blocked':
        return 'audio blocked';
      case 'tts_audio_unsupported':
        return 'audio unsupported';
      case 'tts_stale_prefetch':
        return 'stale audio';
      default:
        return 'synthesis failed';
    }
  }
  return 'unknown error';
}

function normalizeLang(value: unknown): CommandLang {
  return value === 'hi' || value === 'te' ? value : 'en';
}

class TtsController {
  private snapshot: TtsSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly allowedVoices: ReadonlySet<string>;
  private readonly hardOff: boolean;
  private muted: boolean;
  private mode: Mode = null;
  private generation = 0;
  private pumpRunning = false;
  private queue: QueueItem[] = [];
  private feedBuffer = '';
  private nextLineIndex = 0;
  private replyLang: CommandLang | null = null;
  private suppressUntilFinish = false;
  private finishWaiters: Array<() => void> = [];
  private activeAbort: AbortController | null = null;
  private readonly prefetches = new Map<QueueItem, Prefetch>();
  private activePrefetch: Prefetch | null = null;
  /** True once the sentence now being handled has been requested. */
  private currentRequested = false;
  private activeSource: AudioBufferSourceNode | null = null;
  private lastClipEndedAt: number | null = null;
  private finishActivePlayback: (() => void) | null = null;
  private ownedContext: AudioContext | null = null;

  constructor() {
    this.allowedVoices = VOICE_ALLOWLIST;
    this.hardOff = typeof window !== 'undefined'
      && new URLSearchParams(window.location.search).get('tts') === 'off';
    this.muted = this.hardOff || this.readStoredMuted();
    this.snapshot = Object.freeze({
      state: 'idle',
      muted: this.muted,
      error: null,
      lastVoice: null,
      lastLang: null,
      lastScript: null,
      lastPreview: null,
      spokenLine: null,
    });
  }

  subscribe = (callback: () => void): (() => void) => {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  };

  getSnapshot = (): TtsSnapshot => this.snapshot;

  get state(): TtsState {
    return this.snapshot.state;
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /**
   * True while a reply still has audio to synthesize, queued or playing. Used
   * by the voice controller so follow-up never starts before the answer ends.
   */
  get isActive(): boolean {
    return this.pumpRunning
      || this.queue.length > 0
      || this.feedBuffer.trim().length > 0
      || this.snapshot.state === 'loading'
      || this.snapshot.state === 'speaking'
      || this.activeSource !== null;
  }

  private readStoredMuted(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(TTS_ENABLED_STORAGE_KEY) === 'false';
    } catch {
      return false;
    }
  }

  private persistMuted(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TTS_ENABLED_STORAGE_KEY, this.muted ? 'false' : 'true');
    } catch {
    }
  }

  private setSnapshot(patch: Partial<TtsSnapshot>): void {
    const next: TtsSnapshot = { ...this.snapshot, ...patch };
    if (
      next.state === this.snapshot.state
      && next.muted === this.snapshot.muted
      && next.error === this.snapshot.error
      && next.lastVoice === this.snapshot.lastVoice
      && next.lastLang === this.snapshot.lastLang
      && next.lastScript === this.snapshot.lastScript
      && next.lastPreview === this.snapshot.lastPreview
      && next.spokenLine === this.snapshot.spokenLine
    ) {
      return;
    }
    this.snapshot = Object.freeze(next);
    for (const listener of this.listeners) listener();
  }

  feed = (delta: string, replyLang?: CommandLang): void => {
    if (typeof delta !== 'string' || !delta) return;
    if (this.suppressUntilFinish || this.muted) return;

    if (this.mode === 'audition') this.stop();
    if (this.mode !== 'reply') {
      this.mode = 'reply';
      this.nextLineIndex = 0;
      this.lastClipEndedAt = null;
      this.replyLang = replyLang ?? null;
      this.setSnapshot({
        error: null,
        lastVoice: null,
        lastLang: null,
        lastScript: null,
        lastPreview: null,
        spokenLine: null,
      });
    } else if (replyLang) {
      // The turn sets the reply language; see resolveSentenceLang.
      this.replyLang = replyLang;
    }

    this.feedBuffer += delta;
    const { ttsLines, rest } = parseStreamingLines(this.feedBuffer, false);
    this.feedBuffer = rest;
    for (const line of ttsLines) {
      const lineIndex = this.nextLineIndex;
      this.nextLineIndex += 1;
      this.enqueueText(line, lineIndex);
    }
    this.flushCompleteFeedSentences();
    this.ensurePump();
    if (this.pumpRunning && this.currentRequested) this.fillPrefetch(this.generation);
  };

  finish = (): Promise<void> => {
    if (this.muted) {
      this.feedBuffer = '';
      this.queue = [];
      this.abortPrefetch();
      this.suppressUntilFinish = false;
      this.mode = null;
      this.replyLang = null;
      this.setSnapshot({ state: 'idle', spokenLine: null });
      this.settleFinish();
      return Promise.resolve();
    }

    if (this.suppressUntilFinish) {
      this.feedBuffer = '';
      this.queue = [];
      this.abortPrefetch();
      this.suppressUntilFinish = false;
      this.mode = null;
      this.replyLang = null;
      this.setSnapshot({ state: 'idle', spokenLine: null });
      this.settleFinish();
      return Promise.resolve();
    }

    if (this.mode !== 'reply') return Promise.resolve();

    if (this.feedBuffer.trim()) {
      const { ttsLines } = parseStreamingLines(this.feedBuffer, true);
      this.feedBuffer = '';
      for (const line of ttsLines) {
        const lineIndex = this.nextLineIndex;
        this.nextLineIndex += 1;
        this.enqueueText(line, lineIndex);
      }
    }

    if (!this.pumpRunning && this.queue.length === 0) {
      const wasReply = this.mode === 'reply';
      this.mode = null;
      this.replyLang = null;
      this.setSnapshot({ state: 'idle' });
      if (wasReply) this.releaseVoiceAfterReply();
      this.settleFinish();
      return Promise.resolve();
    }

    this.ensurePump();
    return new Promise((resolve) => {
      this.finishWaiters.push(resolve);
    });
  };

  private enqueueText(text: string, lineIndex: number): void {
    const cleaned = sanitizeSpeechText(text);
    if (!cleaned) return;
    const sentences = splitSentences(cleaned, {
      minWords: TTS_MIN_SENTENCE_WORDS,
      maxChars: TTS_MAX_SENTENCE_CHARS,
    });
    for (const sentence of sentences) {
      const lang = this.resolveSentenceLang(sentence);
      const settings = this.speechSettingsFor(lang);
      this.queue.push({
        text: finalizeSpeechSentence(sentence, lang),
        lang,
        voice: settings.voice,
        rate: settings.rate,
        pitch: settings.pitch,
        lineIndex,
        queuedAt: performance.now(),
      });
    }
  }

  private flushCompleteFeedSentences(): void {
    if (!this.feedBuffer.trim()) return;
    const { sentences, rest } = splitCompleteSentences(this.feedBuffer, {
      minWords: TTS_MIN_SENTENCE_WORDS,
      maxChars: TTS_MAX_SENTENCE_CHARS,
    });
    if (sentences.length === 0) return;
    this.feedBuffer = rest;
    for (const sentence of sentences) this.enqueueText(sentence, this.nextLineIndex);
  }

  private speechSettingsFor(lang: CommandLang): { voice: string; rate?: string; pitch?: string } {
    if (lang === 'en') return { voice: VOICE_NAMES.en };
    const defaults = VOICE_CONFIGS[lang];
    const config = voiceConfigFor(lang, loadVoiceOverrides());
    const voices = AUDITION_VOICES[lang];
    const voice = voices.includes(config.voice) ? config.voice : defaults.voice;
    const selectedRate = parseRatePercent(config.rate) ?? parseRatePercent(defaults.rate);
    const selectedPitch = parsePitchHz(config.pitch) ?? parsePitchHz(defaults.pitch);
    const rate = selectedRate === null ? undefined : formatRatePercent(selectedRate);
    const pitch = selectedPitch === null ? undefined : formatPitchHz(selectedPitch);
    return {
      voice,
      rate: rate === defaults.rate ? undefined : rate,
      pitch: pitch === defaults.pitch ? undefined : pitch,
    };
  }

  private resolveSentenceLang(text: string): CommandLang {
    // The turn's reply language applies unless the sentence is written in a
    // script that its voice cannot read.
    return speechLangFor(text, this.mode === 'reply' ? this.replyLang : null);
  }

  private ensurePump(): void {
    if (this.pumpRunning || this.queue.length === 0) return;
    this.pumpRunning = true;
    if (this.snapshot.state === 'idle') this.setSnapshot({ state: 'loading' });
    void this.pump();
  }

  private takePrefetch(item: QueueItem): Prefetch | null {
    const prefetch = this.prefetches.get(item);
    if (!prefetch) return null;
    this.prefetches.delete(item);
    this.activePrefetch = prefetch;
    return prefetch;
  }

  /** Synthesizes the next few queued sentences while the current one plays. */
  private fillPrefetch(generation: number): void {
    if (generation !== this.generation) return;
    for (const item of this.queue.slice(0, TTS_PREFETCH_AHEAD)) {
      if (this.prefetches.has(item)) continue;
      const abort = new AbortController();
      const promise = this.requestAudio(item, abort.signal);
      void promise.catch(() => {});
      this.prefetches.set(item, { generation, abort, promise });
    }
  }

  private edgeDownUntil = 0;

  private sayLocally(item: QueueItem, generation: number): Promise<boolean> {
    return speakLocally(item, () => generation !== this.generation, () => {
      if (generation !== this.generation) return;
      if (this.snapshot.state !== 'speaking') this.setSnapshot({ state: 'speaking' });
      if (this.mode === 'reply') {
        this.setSnapshot({ spokenLine: item.lineIndex });
        this.startVoiceSpeaking();
      }
    });
  }

  /**
   * Retries inside the request itself, so a sentence prepared ahead recovers
   * while earlier audio is still playing instead of when its turn comes.
   */
  private async requestAudio(item: QueueItem, signal: AbortSignal): Promise<ArrayBuffer> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await ttsClient.synthesize({
          text: item.text,
          lang: item.lang,
          voice: item.voice,
          rate: item.rate,
          pitch: item.pitch,
          signal,
        });
      } catch (error) {
        // With the computer's voice to fall back on, retrying only adds silence.
        if (signal.aborted || attempt >= TTS_SENTENCE_ATTEMPTS || canSpeakLocally()) throw error;
        console.warn(
          `[KAIRA tts] Retrying sentence (attempt ${attempt + 1}): ${describeTtsFailure(error)}`,
        );
        // The first retry is immediate; later ones give the voice service a moment.
        if (attempt > 1) {
          await new Promise((resolve) => setTimeout(resolve, TTS_RETRY_DELAY_MS));
          if (signal.aborted) throw error;
        }
      }
    }
  }

  private abortPrefetch(): void {
    for (const prefetch of this.prefetches.values()) prefetch.abort.abort();
    this.prefetches.clear();
    if (this.activePrefetch) {
      this.activePrefetch.abort.abort();
      this.activePrefetch = null;
    }
  }

  private async pump(): Promise<void> {
    const generation = this.generation;
    while (this.queue.length > 0) {
      if (generation !== this.generation) break;
      const item = this.queue.shift();
      if (!item) break;
      const bridge = this.mode === 'reply';
      let played = false;
      let failure: unknown = null;
      // While the voice service is refusing, use the Mac's own voice at once.
      // The computer's own voice starts with the text; the online one has to be fetched first.
      if ((Date.now() < this.edgeDownUntil || macVoice(item.lang)) && await this.sayLocally(item, generation)) continue;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const prefetched = attempt === 0 ? this.takePrefetch(item) : null;
          await this.synthesizeAndPlay(item, generation, bridge, prefetched);
          played = true;
          break;
        } catch (error) {
          failure = error;
          if (generation !== this.generation) break;
          // The voice request has already used all of its own retries.
          if (error instanceof TtsRequestError) break;
        }
      }
      if (generation !== this.generation) break;
      if (!played && failure instanceof TtsRequestError && canSpeakLocally()) {
        this.edgeDownUntil = Date.now() + 10 * 60_000;
        this.abortPrefetch();
        played = await this.sayLocally(item, generation);
      }
      if (generation !== this.generation) break;
      if (!played) {
        const reason = describeTtsFailure(failure);
        console.warn(`[KAIRA tts] Skipping sentence after Edge failure: ${reason}`);
        this.setSnapshot({ error: `Edge TTS failed: ${reason}` });
      }
    }

    this.pumpRunning = false;
    if (generation === this.generation) {
      const wasReply = this.mode === 'reply';
      this.setSnapshot({ state: 'idle' });
      if (wasReply) this.releaseVoiceAfterReply();
      this.settleFinish();
    } else if (this.queue.length > 0) {
      this.ensurePump();
    }
  }

  private async synthesizeAndPlay(
    item: QueueItem,
    generation: number,
    bridge: boolean,
    prefetched: Prefetch | null = null,
  ): Promise<void> {
    const ctx = await this.getContext();
    if (generation !== this.generation) return;

    const abort = prefetched ? prefetched.abort : new AbortController();
    if (!prefetched) this.activeAbort = abort;
    try {
      if (prefetched && prefetched.generation !== generation) throw new Error('tts_stale_prefetch');
      const request = prefetched ? prefetched.promise : this.requestAudio(item, abort.signal);
      // Requested after the current sentence so it keeps first place.
      this.currentRequested = true;
      this.fillPrefetch(generation);
      const audio = await request;
      if (generation !== this.generation) return;
      const scriptCounts = countScriptChars(item.text);
      const script: 'native' | 'latin' = scriptCounts.te + scriptCounts.hi > 0 ? 'native' : 'latin';
      this.setSnapshot({
        lastVoice: item.voice,
        lastLang: item.lang,
        lastScript: script,
        lastPreview: item.text.slice(0, 60),
      });
      const decoded = await ctx.decodeAudioData(audio);
      if (generation !== this.generation) return;
      this.fillPrefetch(generation);
      await this.playBuffer(ctx, decoded, generation, bridge, item);
    } finally {
      this.currentRequested = false;
      if (!prefetched && this.activeAbort === abort) this.activeAbort = null;
      if (prefetched && this.activePrefetch === prefetched) this.activePrefetch = null;
    }
  }

  private playBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    generation: number,
    bridge: boolean,
    item: QueueItem,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (generation !== this.generation) {
        resolve();
        return;
      }

      let source: AudioBufferSourceNode;
      try {
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
      } catch {
        reject(new Error('tts_playback_failed'));
        return;
      }

      const range = typeof buffer.getChannelData === 'function'
        ? speechRange(buffer.getChannelData(0), buffer.sampleRate)
        : { offset: 0, duration: buffer.duration };

      let settled = false;
      let watchdog: ReturnType<typeof setTimeout> | null = null;
      const settle = () => {
        if (settled) return;
        settled = true;
        if (watchdog !== null) {
          clearTimeout(watchdog);
          watchdog = null;
        }
        if (generation === this.generation) this.lastClipEndedAt = performance.now();
        if (this.activeSource === source) this.activeSource = null;
        if (this.finishActivePlayback === settle) this.finishActivePlayback = null;
        try {
          source.disconnect();
        } catch {
        }
        resolve();
      };

      this.activeSource = source;
      this.finishActivePlayback = settle;
      source.onended = settle;

      const durationMs = Number.isFinite(range.duration) ? range.duration * 1000 + 5000 : 30000;
      watchdog = setTimeout(() => {
        try {
          source.stop();
        } catch {
        }
        settle();
      }, Math.max(1000, durationMs));

      try {
        if (Number.isFinite(range.duration)) source.start(0, range.offset, range.duration);
        else source.start();
      } catch {
        settle();
        reject(new Error('tts_playback_failed'));
        return;
      }

      if (this.snapshot.state !== 'speaking') this.setSnapshot({ state: 'speaking' });
      if (this.mode === 'reply') {
        this.setSnapshot({ spokenLine: item.lineIndex });
        this.logGap(item, buffer.duration, range.duration);
      }
      if (bridge) this.startVoiceSpeaking();
    });
  }

  /** Timing only, never the spoken text: shows where a pause comes from. */
  private logGap(item: QueueItem, clipSeconds: number, playSeconds: number): void {
    const endedAt = this.lastClipEndedAt;
    if (endedAt === null) return;
    const gap = performance.now() - endedAt;
    const textWait = Math.min(gap, Math.max(0, (item.queuedAt ?? endedAt) - endedAt));
    console.log(
      `[KAIRA tts] gap lang=${item.lang} total=${Math.round(gap)}ms`
      + ` textWait=${Math.round(textWait)}ms audioWait=${Math.round(gap - textWait)}ms`
      + ` clip=${clipSeconds.toFixed(2)}s trimmed=${(clipSeconds - playSeconds).toFixed(2)}s`,
    );
  }

  private async getContext(): Promise<AudioContext> {
    const shared = mic.getContext();
    if (shared && shared.state !== 'closed') {
      if (shared.state === 'suspended') {
        try {
          await shared.resume();
        } catch {
        }
      }
      if (shared.state === 'running') return shared;
      throw new Error('tts_audio_blocked');
    }

    if (typeof AudioContext === 'undefined') throw new Error('tts_audio_unsupported');
    if (!this.ownedContext || this.ownedContext.state === 'closed') {
      this.ownedContext = new AudioContext();
    }
    if (this.ownedContext.state === 'suspended') {
      try {
        await this.ownedContext.resume();
      } catch {
      }
    }
    if (this.ownedContext.state !== 'running') throw new Error('tts_audio_blocked');
    return this.ownedContext;
  }

  private startVoiceSpeaking(): void {
    if (this.mode !== 'reply') return;
    if (voiceSession.getSnapshot().state === VOICE_STATES.PAUSED) return;
    voiceSession.setState(VOICE_STATES.ANSWERING);
  }

  private releaseVoiceAfterReply(): void {
    if (voiceSession.getSnapshot().state === VOICE_STATES.ANSWERING) {
      voiceSession.enterFollowUp();
    }
  }

  private forceVoiceSleeping(): void {
    if (voiceSession.getSnapshot().state === VOICE_STATES.PAUSED) return;
    voiceSession.setState(VOICE_STATES.SLEEPING);
  }

  private handleTtsFailure(): void {
    const wasReply = this.mode === 'reply';
    this.feedBuffer = '';
    this.queue = [];
    this.abortPrefetch();
    this.suppressUntilFinish = wasReply;
    this.setSnapshot({ state: 'idle', error: UNAVAILABLE });
    this.forceVoiceSleeping();
    this.settleFinish();
  }

  private settleFinish(): void {
    const waiters = this.finishWaiters;
    this.finishWaiters = [];
    for (const resolve of waiters) resolve();
  }

  stop = (): void => {
    this.generation += 1;
    const wasReply = this.mode === 'reply';
    const wasSpeaking = this.snapshot.state === 'speaking';

    this.feedBuffer = '';
    this.queue = [];
    this.abortPrefetch();
    this.suppressUntilFinish = false;
    this.mode = null;
    this.replyLang = null;

    if (this.activeAbort) {
      this.activeAbort.abort();
      this.activeAbort = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.stop();
      } catch {
      }
      this.activeSource = null;
    }
    if (this.finishActivePlayback) {
      const settle = this.finishActivePlayback;
      this.finishActivePlayback = null;
      settle();
    }

    this.setSnapshot({ state: 'idle', spokenLine: null });
    if (wasReply && wasSpeaking) this.forceVoiceSleeping();
    this.settleFinish();
  };

  toggleMute = (): void => {
    if (this.hardOff) return;
    this.muted = !this.muted;
    this.persistMuted();
    if (this.muted) this.stop();
    this.setSnapshot({ muted: this.muted });
  };

  voices = (): string[] => [VOICE_NAMES.en, VOICE_NAMES.hi, VOICE_NAMES.te];

  allowlist = (): ReadonlySet<string> => this.allowedVoices;

  private resolveAuditionVoice(lang: CommandLang, requested?: string): string {
    if (requested && this.allowedVoices.has(requested)) return requested;
    return VOICE_NAMES[lang];
  }

  test = (lang: CommandLang): void => {
    void this.audition({ lang });
  };

  audition = async (options: TtsAuditionOptions = {}): Promise<boolean> => {
    const lang = normalizeLang(options.lang);
    const voice = this.resolveAuditionVoice(lang, options.voice);
    const text = sanitizeSpeechText(options.text?.trim() || TTS_SAMPLE_SENTENCES[lang]);
    const items: QueueItem[] = splitSentences(text, {
      minWords: TTS_MIN_SENTENCE_WORDS,
      maxChars: TTS_MAX_SENTENCE_CHARS,
    }).map((sentence) => ({
      text: finalizeSpeechSentence(sentence, lang),
      lang,
      voice,
      rate: options.rate,
      pitch: options.pitch,
      lineIndex: 0,
    }));

    this.stop();
    if (items.length === 0) {
      this.setSnapshot({ state: 'idle', error: null });
      return false;
    }

    this.mode = 'audition';
    const generation = this.generation;
    this.setSnapshot({ state: 'loading', error: null });

    try {
      for (let index = 0; index < items.length; index += 1) {
        if (generation !== this.generation) return false;
        await this.synthesizeAndPlay(items[index], generation, false);
        if (generation !== this.generation) return false;
      }
      if (generation === this.generation) {
        this.mode = null;
        this.setSnapshot({ state: 'idle' });
      }
      return true;
    } catch {
      if (generation === this.generation) {
        this.handleTtsFailure();
        this.mode = null;
      }
      return false;
    }
  };

  compare = (lang: string): void => {
    void this.audition({ lang });
  };

  apply = (options: TtsAuditionOptions = {}): Promise<boolean> => {
    return this.audition(options);
  };

  reset = (): void => {
    this.setSnapshot({ error: null });
  };

  dispose = (): void => {
    this.stop();
    if (this.ownedContext) {
      try {
        void this.ownedContext.close();
      } catch {
      }
      this.ownedContext = null;
    }
  };
}

const ttsController = new TtsController();

// The voice controller uses this to keep FOLLOW_UP from starting until the
// speech queue is empty and nothing is playing.
voiceSession.setSpeechActivityCheck(() => ttsController.isActive);

export function useTts(): TtsSnapshot {
  return useSyncExternalStore(
    ttsController.subscribe,
    ttsController.getSnapshot,
    ttsController.getSnapshot,
  );
}

export { ttsController };
