import { mic } from './mic';
import {
  SPEECH_MIN_MS,
  SPEECH_HANGOVER_MS,
  NOISE_FLOOR_FACTOR,
  MIN_SPEECH_RMS,
  BARGE_IN_MIN_MS,
  BARGE_IN_FACTOR,
  GATE_ABS_RMS,
  BARGE_IN_ABS_RMS,
} from '../config';

/**
 * Shared voice-activity gate.
 *
 * Level units are normalized to 0..1 everywhere:
 *  - speech band (300-3400 Hz) RMS comes from byte frequency data divided by 255;
 *  - broadband RMS comes from Float32 samples already in -1..1;
 *  - `level` is max(speechBandRms, broadbandRms * 0.3);
 *  - MIN_SPEECH_RMS is therefore a 0..1 threshold (0.015), never 0..255 or int16.
 */
export type GateMode = 'normal' | 'barge-in';
export type GateCallback = (isOpen: boolean, level: number, noiseFloor: number) => void;

interface SpeechGateState {
  isOpen: boolean;
  noiseFloor: number;
  speechStartTime: number;
  silenceStartTime: number;
  lastFrameTime: number;
  mode: GateMode;
}

export class SpeechGate {
  private state: SpeechGateState = {
    isOpen: false,
    noiseFloor: 0.001,
    speechStartTime: 0,
    silenceStartTime: 0,
    lastFrameTime: 0,
    mode: 'normal',
  };
  private listeners = new Map<GateCallback, GateMode>();
  private unsub: (() => void) | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;

  /**
   * Adds a listener without replacing other subscribers. The gate is shared by
   * the globe, follow-up capture and barge-in at different times; a single
   * callback slot caused one consumer to silently replace another.
   */
  subscribe(callback: GateCallback, mode: GateMode = 'normal'): () => void {
    this.listeners.set(callback, mode);
    this.ensureRunning();
    return () => {
      if (!this.listeners.delete(callback)) return;
      if (this.listeners.size === 0) this.stop();
    };
  }

  private ensureRunning(): void {
    if (this.unsub) {
      this.ensureAnalyser();
      return;
    }
    this.state = {
      isOpen: false,
      noiseFloor: 0.001,
      speechStartTime: 0,
      silenceStartTime: 0,
      lastFrameTime: performance.now(),
      mode: 'normal',
    };
    this.ensureAnalyser();
    this.unsub = mic.addFrameListener((frame) => this.processFrame(frame));
  }

  private ensureAnalyser(): void {
    if (this.analyser) return;
    const ctx = mic.getContext();
    const stream = mic.getStream();
    if (!ctx || !stream) return;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.3;
    this.source = ctx.createMediaStreamSource(stream);
    this.source.connect(this.analyser);
  }

  stop(): void {
    this.listeners.clear();
    if (this.unsub) {
      this.unsub();
      this.unsub = null;
    }
    if (this.source) {
      try { this.source.disconnect(); } catch {}
      this.source = null;
    }
    if (this.analyser) {
      try { this.analyser.disconnect(); } catch {}
      this.analyser = null;
    }
  }

  getIsOpen(): boolean {
    return this.state.isOpen;
  }

  private currentMode(): GateMode {
    for (const mode of this.listeners.values()) {
      if (mode === 'barge-in') return 'barge-in';
    }
    return 'normal';
  }

  private processFrame(frame: Float32Array): void {
    this.ensureAnalyser();

    const now = performance.now();
    const dt = now - this.state.lastFrameTime;
    this.state.lastFrameTime = now;

    const speechRms = this.computeSpeechBandRMS(frame);
    const broadbandRms = computeRMS(frame);
    const level = Math.max(speechRms, broadbandRms * 0.3);

    const mode = this.currentMode();
    this.state.mode = mode;
    const factor = mode === 'barge-in' ? BARGE_IN_FACTOR : NOISE_FLOOR_FACTOR;
    const minRms = mode === 'barge-in' ? MIN_SPEECH_RMS * 1.5 : MIN_SPEECH_RMS;
    const minMs = mode === 'barge-in' ? BARGE_IN_MIN_MS : SPEECH_MIN_MS;

    const threshold = Math.max(this.state.noiseFloor * factor, minRms);
    // The band level is decibel-scaled, so faint noise alone can pass it.
    const absRms = mode === 'barge-in' ? BARGE_IN_ABS_RMS : GATE_ABS_RMS;
    const isSpeech = level > threshold && broadbandRms > absRms;

    if (!this.state.isOpen) {
      if (isSpeech) {
        if (this.state.speechStartTime === 0) {
          this.state.speechStartTime = now;
        } else if (now - this.state.speechStartTime >= minMs) {
          this.openGate();
        }
      } else {
        this.state.speechStartTime = 0;
        this.updateNoiseFloor(level, dt);
      }
    } else if (isSpeech) {
      this.state.silenceStartTime = 0;
    } else if (this.state.silenceStartTime === 0) {
      this.state.silenceStartTime = now;
    } else if (now - this.state.silenceStartTime >= SPEECH_HANGOVER_MS) {
      this.closeGate();
    }

    const outputLevel = this.state.isOpen ? level : 0;
    for (const cb of Array.from(this.listeners.keys())) {
      cb(this.state.isOpen, outputLevel, this.state.noiseFloor);
    }
  }

  private openGate(): void {
    this.state.isOpen = true;
    this.state.silenceStartTime = 0;
  }

  private closeGate(): void {
    this.state.isOpen = false;
    this.state.speechStartTime = 0;
    this.state.silenceStartTime = 0;
  }

  private updateNoiseFloor(level: number, dt: number): void {
    const tau = level < this.state.noiseFloor ? 0.3 : 3;
    this.state.noiseFloor += (level - this.state.noiseFloor) * (1 - Math.exp(-dt / 1000 / tau));
  }

  private computeSpeechBandRMS(frame: Float32Array): number {
    if (!this.analyser) return 0;

    const data = new Uint8Array(this.analyser.frequencyBinCount);
    this.analyser.getByteFrequencyData(data);

    const sampleRate = mic.getSampleRate();
    const nyquist = sampleRate / 2;
    const binHz = nyquist / data.length;
    const startBin = Math.floor(300 / binHz);
    const endBin = Math.floor(3400 / binHz);

    let sum = 0;
    let count = 0;
    for (let i = startBin; i <= endBin && i < data.length; i++) {
      const v = data[i] / 255;
      sum += v * v;
      count++;
    }
    return count > 0 ? Math.sqrt(sum / count) : 0;
  }
}

function computeRMS(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    sum += frame[i] * frame[i];
  }
  return Math.sqrt(sum / frame.length);
}

export const speechGate = new SpeechGate();
