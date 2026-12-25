/**
 * Utterance capture (Phase 3).
 *
 * Reads the single shared mic stream (R1). After the activation-ready delay a
 * rolling pending buffer keeps the last ~250 ms so the speech onset is not
 * clipped. Live frames feed an energy VAD with an adaptive noise floor.
 *
 * States: IDLE -> ARMING (activation-ready delay) -> LISTENING (wait speech)
 * -> SPEECH (collect until silence/max/timeout) -> DONE.
 *
 * Silence timing never starts before speech is detected.
 * Encodes 16 kHz mono WAV in the browser (no MediaRecorder).
 */

import { mic } from '../audio/mic';
import { VoskWakeWord } from '../wake/VoskWakeWord';
import {
  CAPTURE_PENDING_BUFFER_MS,
  CAPTURE_ACTIVATION_READY_MS,
  LISTEN_TIMEOUT_MS,
  CAPTURE_SILENCE_END_MS,
  CAPTURE_MAX_MS,
  SPEECH_MARGIN,
  CAPTURE_VAD_ABS_FLOOR,
  CAPTURE_FRAME_MS,
  RUN_GAP_MS,
  PITCH_FRAME_MS,
  PITCH_HOP_MS,
  PITCH_MIN_HZ,
  PITCH_MAX_HZ,
  PITCH_CORR_MIN,
} from '../config';

const PENDING_FRAME_LIMIT = Math.ceil(CAPTURE_PENDING_BUFFER_MS / CAPTURE_FRAME_MS);

export type CaptureEndReason = 'speech' | 'silence' | 'max' | 'timeout' | 'none' | 'cancelled';

export interface CaptureResult {
  audio: Float32Array;   // 16 kHz mono
  wav: Uint8Array;       // WAV container
  endReason: CaptureEndReason;
  captureMs: number;
  bytes: number;
  peak: number;
  speechMs: number;
  longestRunMs: number;
  pitchedFrames: number;
}

type CapState = 'idle' | 'arming' | 'listening' | 'speech';

export class UtteranceCapture {
  private state: CapState = 'idle';
  private onResult: ((r: CaptureResult) => void) | null = null;
  private unsub: (() => void) | null = null;
  private pending: Float32Array[] = [];
  private frames: Float32Array[] = [];
  private startTime = 0;
  private speechStartTime = 0;
  private lastSpeechTime = 0;
  private silenceStartTime: number | null = null;
  private speechMs = 0;
  private longestRunMs = 0;
  private runStartTime: number | null = null;
  private runLastVoicedTime = 0;
  private noiseFloor = 0.001;
  private peak = 0;
  private armingTimer: number | null = null;
  private listenTimer: number | null = null;

  isActive(): boolean {
    return this.state !== 'idle';
  }

  /**
   * `preRoll` is audio heard before the capture was asked for: a follow-up is
   * only noticed once you are already speaking, so it must not be thrown away.
   */
  start(onResult: (r: CaptureResult) => void, preRoll: Float32Array[] = []): void {
    this.stop();
    this.onResult = onResult;
    this.state = 'arming';
    this.pending = [];
    this.frames = [];
    this.speechMs = 0;
    this.longestRunMs = 0;
    this.runStartTime = null;
    this.runLastVoicedTime = 0;
    this.peak = 0;
    this.noiseFloor = 0.001;
    this.silenceStartTime = null;
    this.startTime = performance.now();
    console.log('[KAIRA voice] Capture start: arming for activation-ready, then rolling pending buffer');

    // Pause Vosk feeding on the shared stream while we capture (R1: one stream).
    // No ring-buffer snapshot is taken: the wake phrase tail must not leak into
    // the utterance. Speech onset is covered by the pending buffer opened below.
    VoskWakeWord.pauseCapture?.();

    if (preRoll.length > 0) {
      // Listen at once and replay what was already said.
      const now = performance.now();
      this.startTime = now - preRoll.length * CAPTURE_FRAME_MS;
      this.openListenWindow();
      preRoll.forEach((frame, i) => this.onFrame(frame, now - (preRoll.length - i) * CAPTURE_FRAME_MS));
      return;
    }

    this.armingTimer = window.setTimeout(() => {
      this.armingTimer = null;
      this.openListenWindow();
    }, CAPTURE_ACTIVATION_READY_MS);
  }

  private openListenWindow(): void {
    if (this.state !== 'arming') return;
    this.state = 'listening';
    this.speechStartTime = 0;
    this.lastSpeechTime = 0;
    this.unsub = mic.addFrameListener((frame) => this.onFrame(frame));
    this.listenTimer = window.setTimeout(() => {
      this.listenTimer = null;
      if (this.state === 'listening') this.end('timeout');
    }, Math.max(0, LISTEN_TIMEOUT_MS - (performance.now() - this.startTime)));
  }

  private onFrame(frame: Float32Array, now = performance.now()): void {
    if (this.state === 'idle') return;

    const rms = computeRMS(frame);
    for (let i = 0; i < frame.length; i++) {
      const a = Math.abs(frame[i]);
      if (a > this.peak) this.peak = a;
    }

    // Speech must clear the adaptive noise floor by a relative margin.
    const threshold = Math.max(
      this.noiseFloor * (1 + SPEECH_MARGIN),
      CAPTURE_VAD_ABS_FLOOR,
    );
    const isSpeech = rms > threshold;

    // Track ambient noise while it stays below the speech threshold.
    if (!isSpeech) {
      this.noiseFloor = 0.95 * this.noiseFloor + 0.05 * rms;
    }

    if (this.state === 'listening') {
      // Waiting for speech start (hard cap from LISTEN_TIMEOUT_MS). Frames are
      // kept in a short rolling buffer so the first syllable is not clipped.
      if (isSpeech) {
        this.enterSpeech(now);
      } else {
        this.pending.push(frame.slice());
        if (this.pending.length > PENDING_FRAME_LIMIT) this.pending.shift();
        if (now - this.startTime > LISTEN_TIMEOUT_MS) {
          this.end('timeout');
          return;
        }
      }
    }

    if (this.state !== 'speech') return;

    // SPEECH state: collect frames.
    this.frames.push(frame.slice());
    this.trackVoicedRun(isSpeech, now);

    if (isSpeech) {
      this.lastSpeechTime = now;
      if (!this.speechStartTime) this.speechStartTime = now;
      this.speechMs += CAPTURE_FRAME_MS;
      this.silenceStartTime = null;
    } else {
      if (this.silenceStartTime === null) this.silenceStartTime = now;
    }

    // End conditions.
    if (now - this.startTime > CAPTURE_MAX_MS) {
      this.end('max');
    } else if (
      this.speechStartTime > 0 &&
      this.silenceStartTime !== null &&
      now - this.silenceStartTime > CAPTURE_SILENCE_END_MS
    ) {
      this.end('silence');
    }
  }

  private enterSpeech(now: number): void {
    this.clearListenTimer();
    this.state = 'speech';
    this.speechStartTime = now;
    this.lastSpeechTime = now;
    this.speechMs = 0;
    // Fold the buffered lead-in into the utterance before the normal path
    // appends the triggering frame (no duplication, no gap).
    if (this.pending.length > 0) {
      this.frames.push(...this.pending);
      this.pending = [];
    }
    console.log('[KAIRA voice] Speech detected: VAD threshold crossed, collecting utterance');
  }

  private trackVoicedRun(isSpeech: boolean, now: number): void {
    if (isSpeech) {
      if (this.runStartTime === null) {
        this.runStartTime = now;
      } else if (now - this.runLastVoicedTime >= RUN_GAP_MS) {
        this.finishRun();
        this.runStartTime = now;
      }
      this.runLastVoicedTime = now;
    } else if (this.runStartTime !== null && now - this.runLastVoicedTime >= RUN_GAP_MS) {
      this.finishRun();
    }
  }

  private finishRun(): void {
    if (this.runStartTime === null) return;
    const runMs = Math.max(0, this.runLastVoicedTime + CAPTURE_FRAME_MS - this.runStartTime);
    if (runMs > this.longestRunMs) this.longestRunMs = runMs;
    this.runStartTime = null;
  }

  private end(reason: CaptureEndReason): void {
    this.stop();
    if (this.state === 'idle') return;

    this.finishRun();
    const audio = this.buildAudio();
    const wav = encodeWavMono16(audio, 16000);
    const captureMs = Math.round(performance.now() - this.startTime);
    const pitchedFrames = countPitchedFrames(audio, this.noiseFloor);

    const result: CaptureResult = {
      audio,
      wav,
      endReason: reason,
      captureMs,
      bytes: wav.byteLength,
      peak: this.peak,
      speechMs: this.speechMs,
      longestRunMs: Math.round(this.longestRunMs),
      pitchedFrames,
    };

    console.log('[KAIRA voice] Capture end:', result.endReason, result.captureMs, 'ms', result.bytes, 'bytes', 'peak', (this.peak * 100).toFixed(1), '%', `run ${result.longestRunMs}ms`, `pitched ${result.pitchedFrames}`);

    this.state = 'idle';
    this.onResult?.(result);
    this.onResult = null;
  }

  private clearListenTimer(): void {
    if (this.listenTimer !== null) {
      clearTimeout(this.listenTimer);
      this.listenTimer = null;
    }
  }

  private stop(): void {
    if (this.armingTimer) {
      clearTimeout(this.armingTimer);
      this.armingTimer = null;
    }
    this.clearListenTimer();
    if (this.unsub) {
      this.unsub();
      this.unsub = null;
    }
    this.pending = [];
    // Resume Vosk feeding on the shared stream.
    VoskWakeWord.resumeCapture?.();
  }

  cancel(): void {
    const wasActive = this.state !== 'idle';
    this.stop();
    this.state = 'idle';
    this.onResult = null;
    if (wasActive) this.end('cancelled');
  }

  private buildAudio(): Float32Array {
    const total = this.frames.reduce((acc, f) => acc + f.length, 0);
    if (total === 0) return new Float32Array(0);
    const out = new Float32Array(total);
    let off = 0;
    for (const f of this.frames) { out.set(f, off); off += f.length; }
    return out;
  }
}

function computeRMS(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  return Math.sqrt(sum / frame.length);
}

function countPitchedFrames(audio: Float32Array, noiseFloor: number): number {
  const decimation = 2;
  const sampleRate = 16000 / decimation;
  const frameLen = Math.max(2, Math.round(sampleRate * PITCH_FRAME_MS / 1000));
  const hop = Math.max(1, Math.round(sampleRate * PITCH_HOP_MS / 1000));
  const minLag = Math.max(1, Math.ceil(sampleRate / PITCH_MAX_HZ));
  const maxLag = Math.max(minLag, Math.floor(sampleRate / PITCH_MIN_HZ));
  const voicedThreshold = Math.max(noiseFloor * (1 + SPEECH_MARGIN), CAPTURE_VAD_ABS_FLOOR);
  const lagLimit = Math.min(maxLag, frameLen - 2);
  const downLen = Math.floor(audio.length / decimation);
  const down = new Float32Array(downLen);

  for (let i = 0; i < downLen; i++) {
    const base = i * decimation;
    down[i] = (audio[base] + audio[base + 1]) / decimation;
  }

  const lastStart = downLen - frameLen;
  let pitched = 0;

  for (let start = 0; start <= lastStart; start += hop) {
    let energy = 0;
    for (let i = 0; i < frameLen; i++) {
      const sample = down[start + i];
      energy += sample * sample;
    }
    if (Math.sqrt(energy / frameLen) <= voicedThreshold) continue;

    let isPitched = false;
    for (let lag = minLag; lag <= lagLimit; lag++) {
      const count = frameLen - lag;
      let xy = 0;
      let x2 = 0;
      let y2 = 0;
      for (let i = 0; i < count; i++) {
        const a = down[start + i];
        const b = down[start + i + lag];
        xy += a * b;
        x2 += a * a;
        y2 += b * b;
      }
      const denom = Math.sqrt(x2 * y2);
      if (denom > 0 && xy / denom >= PITCH_CORR_MIN) {
        isPitched = true;
        break;
      }
    }
    if (isPitched) pitched += 1;
  }

  return pitched;
}

export function encodeWavMono16(samples: Float32Array, sampleRate: number): Uint8Array {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    let s = samples[i];
    if (s > 1) s = 1;
    if (s < -1) s = -1;
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }

  const byteLen = 44 + pcm.length * 2;
  const wav = new Uint8Array(byteLen);
  const view = new DataView(wav.buffer);

  const writeString = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, byteLen - 8, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);     // PCM
  view.setUint16(22, 1, true);     // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true);     // block align
  view.setUint16(34, 16, true);    // bits per sample
  writeString(36, 'data');
  view.setUint32(40, pcm.length * 2, true);

  const pcmBytes = new Uint8Array(pcm.buffer);
  wav.set(pcmBytes, 44);
  return wav;
}

export const utteranceCapture = new UtteranceCapture();
