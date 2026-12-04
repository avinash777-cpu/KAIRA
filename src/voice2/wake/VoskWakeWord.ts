import { mic } from '../audio/mic';
import {
  VOSK_SETTLE_MS,
  WAKE_VARIANTS,
  WAKE_TRIGGERS,
  WAKE_MIN_CONFIDENCE,
  HARD_STOP_PHRASES,
  SLEEP_PHRASES,
} from '../config';
import type { Model } from 'vosk-browser';
import type { KaldiRecognizer } from 'vosk-browser/dist/model';

type WakeCallback = (phrase: string, text: string, isPartial: boolean) => void;
type PartialCallback = (text: string) => void;
type FinalCallback = (text: string) => void;
type ErrorCallback = (error: string) => void;

interface VoskWakeWordOptions {
  onWake?: WakeCallback;
  onShutdown?: () => void;
  onPartial?: PartialCallback;
  onFinal?: FinalCallback;
  onError?: ErrorCallback;
  /** True while KAIRA is speaking or in TTS cooldown. */
  isWakeBlocked?: () => boolean;
}

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;
const ERROR_RATE_LIMIT_MS = 5000;
const TEARDOWN_DELAY_MS = 100;

// Module-level singleton state
let singletonModel: Model | null = null;
let singletonRecognizer: KaldiRecognizer | null = null;
let singletonOptions: VoskWakeWordOptions | null = null;
let singletonLoaded = false;
let singletonError: string | null = null;
let singletonRetryCount = 0;
let singletonWaitingForMic = false;
let singletonChunksFed = 0;
let singletonChunksFedTotal = 0;
let singletonChunksFedLastSecond = 0;
let singletonResultCount = 0;
let singletonLastResultAt: number | null = null;
let singletonFpsTimer: number | null = null;
let singletonModelFetchComplete = false;
let singletonRecognizerState = 'idle';
let singletonLastErrorTime = 0;
let singletonStartedAt: number | null = null;
let singletonUnsubMic: (() => void) | null = null;
let singletonStartPromise: Promise<void> | null = null;
let singletonTeardownTimer: number | null = null;
let singletonStarting = false; // mutex for concurrent starts
let singletonChunkLength = 0;
let singletonChunkCount = 0;
let singletonMinSample = 0;
let singletonMaxSample = 0;
let singletonSumSquares = 0;

// Build wake phrases from config: variants + 'hey <variant>'
const WAKE_PHRASES = [
  ...WAKE_VARIANTS,
  ...WAKE_TRIGGERS.flatMap((trigger) => WAKE_VARIANTS.map((variant) => `${trigger} ${variant}`)),
];
const WAKE_PHRASE_SET = new Set(WAKE_PHRASES);
// Stop words are part of the always-on grammar so an interruption does not
// depend on the speech gate alone. They are commands, never wake words.
const STOP_GRAMMAR_PHRASES = [...HARD_STOP_PHRASES, ...SLEEP_PHRASES];
// Grammar contains wake phrases plus the small stop-word set; no [unk] so
// unknown words are rejected.
// Without these the grammar can only hear "shut down" as the stop word "shut up".
const SHUTDOWN_PHRASES = WAKE_PHRASES.map((wake) => `${wake} shut down`);
const WAKE_GRAMMAR = [...WAKE_PHRASES, ...STOP_GRAMMAR_PHRASES, ...SHUTDOWN_PHRASES];
// Higher than a plain wake, because this acts without a follow-up question.
const SHUTDOWN_MIN_CONFIDENCE = 0.8;

export interface WakeHeardEntry {
  readonly text: string;
  readonly isPartial: boolean;
  readonly matched: boolean;
  readonly phrase: string | null;
  readonly confidence: number | null;
}

let recentWakeHeard: WakeHeardEntry[] = [];
let lastHeardKey = '';
let lastWakeTime = 0;
const DEBOUNCE_MS = 1500;

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function isVariant(token: string): boolean {
  return (WAKE_VARIANTS as readonly string[]).includes(token);
}

function matchesAnyPhrase(normalized: string, phrases: readonly string[]): boolean {
  return phrases.some(
    (p) => normalized === p || normalized.startsWith(`${p} `) || normalized.endsWith(` ${p}`) || normalized.includes(` ${p} `),
  );
}

function matchWakePhrase(text: string): string | null {
  const normalized = normalizeText(text);
  if (!normalized) return null;
  // A stop phrase is a command, never a wake word — even if it contains the name.
  if (matchesAnyPhrase(normalized, STOP_GRAMMAR_PHRASES)) return null;
  if (WAKE_PHRASE_SET.has(normalized)) return normalized;

  // Match wake phrase within a sentence: require a name token (variant) present
  // Accept "kaira ...", "hey kaira ...", "kaira, tell me", etc.
  const tokens = normalized.split(' ').filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (isVariant(token)) {
      // Found a name variant. Check if preceded by a trigger.
      if (i > 0 && (WAKE_TRIGGERS as readonly string[]).includes(tokens[i - 1])) {
        return `${tokens[i - 1]} ${token}`;
      }
      // Standalone variant or within sentence (e.g., "kaira what's up")
      return token;
    }
  }
  return null;
}

function readConfidence(message: any): number | null {
  const words = message?.result?.result;
  if (!Array.isArray(words) || words.length === 0) return null;
  const values = words
    .map((word: any) => word?.conf)
    .filter((conf: unknown): conf is number => typeof conf === 'number' && Number.isFinite(conf));
  if (values.length === 0) return null;
  return values.reduce((sum: number, conf: number) => sum + conf, 0) / values.length;
}

function noteWakeResult(text: string): void {
  if (!text) return;
  singletonResultCount += 1;
  singletonLastResultAt = Date.now();
}

function recordWakeHeard(
  text: string,
  isPartial: boolean,
  phrase: string | null,
  confidence: number | null,
): void {
  const key = `${isPartial ? 'p' : 'f'}:${text}`;
  if (key === lastHeardKey) return;
  lastHeardKey = key;
  recentWakeHeard = [
    {
      text: text.length > 80 ? `${text.slice(0, 80)}…` : text,
      isPartial,
      matched: phrase !== null,
      phrase,
      confidence,
    },
    ...recentWakeHeard,
  ].slice(0, 5);
}

function checkWakeMatch(text: string, isPartial = false, confidence: number | null = null): void {
  const phrase = matchWakePhrase(text);
  recordWakeHeard(text, isPartial, phrase, confidence);
  if (SHUTDOWN_PHRASES.includes(normalizeText(text))) {
    // Wait for the final result, so a half-heard phrase never shuts KAIRA down.
    if (isPartial) return;
    if ((confidence ?? 0) >= SHUTDOWN_MIN_CONFIDENCE && !singletonOptions?.isWakeBlocked?.()) {
      lastWakeTime = Date.now();
      singletonOptions?.onShutdown?.();
      return;
    }
  }
  if (!phrase) return;

  // Confidence gate: require minimum confidence when available
  if (confidence !== null && confidence < WAKE_MIN_CONFIDENCE) return;

  if (singletonOptions?.isWakeBlocked?.()) return;

  const now = Date.now();
  if (now - lastWakeTime < DEBOUNCE_MS) return;

  lastWakeTime = now;
  singletonOptions?.onWake?.(phrase, text, isPartial);
}

function rateLimitedLog(level: 'log' | 'error', msg: string): void {
  const now = Date.now();
  if (now - singletonLastErrorTime < ERROR_RATE_LIMIT_MS) return;
  singletonLastErrorTime = now;
  if (level === 'error') {
    console.error('[KAIRA voice] Vosk:', msg);
  } else {
    console.log('[KAIRA voice] Vosk:', msg);
  }
}

function startChunksFpsCounter(): void {
  if (singletonFpsTimer) return;
  singletonChunksFedLastSecond = 0;
  singletonFpsTimer = window.setInterval(() => {
    singletonChunksFedLastSecond = singletonChunksFed;
    singletonChunksFed = 0;
  }, 1000);
}

function stopChunksFpsCounter(): void {
  if (singletonFpsTimer) {
    clearInterval(singletonFpsTimer);
    singletonFpsTimer = null;
  }
}

async function waitForMicReady(): Promise<void> {
  if (mic.isMicReady()) {
    rateLimitedLog('log', 'mic already ready');
    return;
  }

  singletonWaitingForMic = true;
  rateLimitedLog('log', 'waiting for mic...');

  if (!mic.isRunning()) {
    await mic.start();
  }

  for (let i = 0; i < 50; i++) {
    if (mic.isMicReady()) {
      rateLimitedLog('log', 'mic ready');
      singletonWaitingForMic = false;
      return;
    }
    await new Promise(r => setTimeout(r, 100));
  }

  singletonWaitingForMic = false;
  throw new Error('Microphone did not become ready in time');
}

async function initRecognizer(modelUrl: string): Promise<void> {
  try {
    const vosk = await import('vosk-browser');

    rateLimitedLog('log', `Loading model from ${modelUrl}`);
    singletonModel = await vosk.createModel(modelUrl, -2);
    rateLimitedLog('log', `Model loaded, building Recognizer (grammar: ${WAKE_PHRASES.length} phrases)`);

    singletonRecognizer = new singletonModel.KaldiRecognizer(16000, JSON.stringify(WAKE_GRAMMAR));
    singletonRecognizer.setWords(true);

    // Register event listeners BEFORE feeding audio
    singletonRecognizer.on('partialresult', (message: any) => {
      const text = message.result?.partial ?? '';
      if (text) {
        const confidence = readConfidence(message);
        noteWakeResult(text);
        rateLimitedLog('log', `Partial: ${text}`);
        singletonOptions?.onPartial?.(text);
        checkWakeMatch(text, true, confidence);
      }
    });

    singletonRecognizer.on('result', (message: any) => {
      const text = message.result?.text ?? '';
      if (text) {
        const confidence = readConfidence(message);
        noteWakeResult(text);
        rateLimitedLog('log', `Final: ${text}`);
        singletonOptions?.onFinal?.(text);
        checkWakeMatch(text, false, confidence);
      }
    });

    singletonRecognizer.on('error', (message: any) => {
      const err = message.error ?? 'Unknown recognizer error';
      rateLimitedLog('error', `Recognizer error: ${err}`);
      singletonOptions?.onError?.(err);
    });

    singletonLoaded = true;
    singletonModelFetchComplete = true;
    singletonRecognizerState = 'listening';
    singletonStartedAt = Date.now();
    startChunksFpsCounter();
    rateLimitedLog('log', 'Recognizer created successfully (grammar)');
  } catch (e) {
    const errMsg = (e as Error).message;
    rateLimitedLog('error', `Recognizer creation failed: ${errMsg}`);
    singletonError = errMsg;
    singletonLoaded = false;
    singletonRecognizerState = 'error';
    singletonOptions?.onError?.(errMsg);
    throw e;
  }
}

function processAudio(pcmData: Float32Array): void {
  if (!singletonLoaded || !singletonRecognizer) return;

  // Log first 5 chunks stats for debugging
  if (singletonChunkCount < 5) {
    singletonChunkCount++;
    singletonChunkLength = pcmData.length;
    let min = Infinity, max = -Infinity, sumSq = 0;
    for (let i = 0; i < pcmData.length; i++) {
      const s = pcmData[i];
      if (s < min) min = s;
      if (s > max) max = s;
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / pcmData.length);
    rateLimitedLog('log', `Chunk ${singletonChunkCount}: len=${pcmData.length}, min=${min.toFixed(4)}, max=${max.toFixed(4)}, rms=${rms.toFixed(4)}`);
  }

  singletonChunksFed++;
  singletonChunksFedTotal++;
  // Copy buffer in case mic worklet reuses it
  const samples = new Float32Array(pcmData);
  singletonRecognizer.acceptWaveformFloat(samples, 16000);
}

function doReset(): void {
  if (singletonRecognizer) {
    singletonRecognizer.remove();
    singletonRecognizer = null;
  }
  if (singletonModel) {
    singletonModel.terminate();
    singletonModel = null;
  }
  singletonLoaded = false;
  singletonModelFetchComplete = false;
  singletonRecognizerState = 'idle';
  singletonStartedAt = null;
  singletonChunkCount = 0;
  singletonChunkLength = 0;
  singletonChunksFedTotal = 0;
  singletonResultCount = 0;
  singletonLastResultAt = null;
  lastWakeTime = 0;
  lastHeardKey = '';
  recentWakeHeard = [];
}

async function internalStart(options: VoskWakeWordOptions): Promise<void> {
  // Mutex: prevent concurrent starts
  if (singletonStarting) {
    if (singletonStartPromise) return singletonStartPromise;
    // Wait for the other start to complete
    while (singletonStarting) {
      await new Promise(r => setTimeout(r, 50));
    }
    if (singletonLoaded) return;
    // If the other start failed, we'll proceed
  }

  // If already running, return
  if (singletonLoaded && singletonRecognizer) {
    singletonOptions = options; // Update callbacks
    return;
  }

  singletonStarting = true;
  singletonOptions = options;

  // Cancel any pending teardown (StrictMode remount)
  if (singletonTeardownTimer) {
    clearTimeout(singletonTeardownTimer);
    singletonTeardownTimer = null;
    rateLimitedLog('log', 'teardown cancelled (remount)');
  }

  singletonStartPromise = (async () => {
    try {
      await waitForMicReady();
      await initRecognizer('/models/vosk-model-small-en-us-0.15.tar.gz');

      singletonUnsubMic = mic.addFrameListener((frame) => {
        processAudio(frame);
      });
    } catch (err) {
      singletonStartPromise = null;
      singletonStarting = false;
      throw err;
    } finally {
      singletonStarting = false;
    }
  })();

  return singletonStartPromise;
}

// Public API - module-level singleton functions
export const VoskWakeWord = {
  async start(options: VoskWakeWordOptions = {}): Promise<void> {
    return internalStart(options);
  },

  stop(): void {
    // Defer teardown to allow StrictMode remount to cancel it
    if (singletonTeardownTimer) clearTimeout(singletonTeardownTimer);
    singletonTeardownTimer = window.setTimeout(() => {
      singletonTeardownTimer = null;
      doStop();
    }, TEARDOWN_DELAY_MS);
  },

  reset(): void {
    doReset();
  },

  isLoaded(): boolean {
    return singletonLoaded;
  },

  getError(): string | null {
    return singletonError;
  },

  getRetryCount(): number {
    return singletonRetryCount;
  },

  getChunksFedPerSecond(): number {
    return singletonChunksFedLastSecond;
  },

  getChunksFedTotal(): number {
    return singletonChunksFedTotal;
  },

  getResultCount(): number {
    return singletonResultCount;
  },

  getLastResultAt(): number | null {
    return singletonLastResultAt;
  },

  isModelFetchComplete(): boolean {
    return singletonModelFetchComplete;
  },

  getRecognizerState(): string {
    return singletonRecognizerState;
  },

  isSettling(): boolean {
    return isSettlingNow();
  },

  /** Last five partial/final wake-listener results, newest first. */
  getRecentWakeHeard(): ReadonlyArray<WakeHeardEntry> {
    return recentWakeHeard;
  },

  pauseCapture(): void {
    if (singletonUnsubMic) {
      singletonUnsubMic();
      singletonUnsubMic = null;
    }
  },

  resumeCapture(): void {
    if (singletonLoaded && singletonRecognizer && !singletonUnsubMic) {
      singletonUnsubMic = mic.addFrameListener((frame) => {
        processAudio(frame);
      });
    }
  },
};

function isSettlingNow(): boolean {
  return singletonStartedAt != null && Date.now() - singletonStartedAt < VOSK_SETTLE_MS;
}

function doStop(): void {
  if (singletonUnsubMic) {
    singletonUnsubMic();
    singletonUnsubMic = null;
  }
  doReset();
  singletonRetryCount = 0;
  singletonStartPromise = null;
  stopChunksFpsCounter();
  singletonChunksFedLastSecond = 0;
}