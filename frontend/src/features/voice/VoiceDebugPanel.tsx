import { useEffect, useRef, useState } from 'react';
import {
  AUDITION_VOICES,
  TTS_SAMPLE_SENTENCES,
  VOICE_CONFIGS,
  formatPitchHz,
  formatRatePercent,
  loadVoiceOverrides,
  parsePitchHz,
  parseRatePercent,
  saveVoiceOverrides,
} from '../../../../backend/shared/voices';
import { mic } from './audio/mic';
import { voiceSession } from './session/VoiceController';
import { replyDebug } from './session/replyDebug';
import type { CommandLang, SttWinnerSource } from './session/types';
import { ttsController } from './tts';
import { VoskWakeWord, type WakeHeardEntry } from './wake/VoskWakeWord';

const TUNING_LANGS = ['hi', 'te'] as const;
type TuningLang = typeof TUNING_LANGS[number];
const TUNING_LABELS: Readonly<Record<TuningLang, string>> = { hi: 'Hindi', te: 'Telugu' };

interface VoiceTuning {
  voice: string;
  rate: number;
  pitch: number;
}

function readTuning(lang: TuningLang): VoiceTuning {
  const defaults = VOICE_CONFIGS[lang];
  const config = loadVoiceOverrides()[lang];
  const voices = AUDITION_VOICES[lang];
  const voice = config?.voice && voices.includes(config.voice) ? config.voice : defaults.voice;
  return {
    voice,
    rate: parseRatePercent(config?.rate) ?? parseRatePercent(defaults.rate) ?? 0,
    pitch: parsePitchHz(config?.pitch) ?? parsePitchHz(defaults.pitch) ?? 0,
  };
}

function persistTuning(lang: TuningLang, tuning: VoiceTuning): void {
  const overrides = loadVoiceOverrides();
  saveVoiceOverrides({
    ...overrides,
    [lang]: {
      voice: tuning.voice,
      rate: formatRatePercent(tuning.rate),
      pitch: formatPitchHz(tuning.pitch),
    },
  });
}

function resetStoredTuning(lang: TuningLang): void {
  const overrides = loadVoiceOverrides();
  const next = { ...overrides };
  delete next[lang];
  saveVoiceOverrides(next);
}

interface DebugPanelState {
  micTrackState: string;
  trackLabel: string;
  audioContextState: string;
  sampleRate: number;
  framesPerSecond: number;
  liveLevel: number;
  peakLevel5s: number;
  lastError: string | null;
  lastUpdateTime: number;
  recording: boolean;
  playback: boolean;
  testResult: { peak: number; rms: number } | null;
  voiceState: string;
  voskLoaded: boolean;
  voskError: string | null;
  lastPartial: string | null;
  lastFinal: string | null;
  lastRawResult: string | null;
  partialCount: number;
  finalCount: number;
  wakeCount: number;
  wakeHeard: ReadonlyArray<WakeHeardEntry>;
  recognizedTexts: string[];
  captureEndReason: string | null;
  captureMs: number;
  captureBytes: number;
  capturePeak: number;
  captureError: string | null;
  discardNote: string | null;
  sttRequestMs: number;
  sttText: string | null;
  sttRawLanguage: string | null;
  sttFinalLanguage: string | null;
  sttError: string | null;
  sttStatus: number | null;
  sttBody: string | null;
  sttRetried: boolean;
  sttCandidates: ReadonlyArray<{ readonly lang: string; readonly avgLogprob: number | null; readonly text: string; readonly source?: SttWinnerSource }>;
  sttEnglishRatio: number | null;
  sttClientRetried: boolean;
  sttWinnerSource: SttWinnerSource | null;
  sttScoreGap: number | null;
  replyLanguage: CommandLang | null;
  replyStatus: 'idle' | 'pending' | 'complete' | 'error';
  voskChunksFedPerSec: number;
  voskChunksFedTotal: number;
  wakeResultCount: number;
  wakeLastResultAt: number | null;
  wakeBlockReason: string | null;
  voskModelFetchComplete: boolean;
  voskRecognizerState: string;
  ttsState: 'idle' | 'loading' | 'speaking';
  ttsError: string | null;
  ttsLastVoice: string | null;
  ttsLastLang: CommandLang | null;
  ttsLastScript: 'native' | 'latin' | null;
  ttsLastPreview: string | null;
  replyModel: string | null;
  replyNote: string | null;
  replyFallback: boolean;
}

let lastPartialLogTime = 0;

export function VoiceDebugPanel() {
  const isDebug = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('voiceDebug') === '1';
  if (!isDebug) return null;

  const [state, setState] = useState<DebugPanelState>({
    micTrackState: 'unknown',
    trackLabel: '',
    audioContextState: 'unknown',
    sampleRate: 0,
    framesPerSecond: 0,
    liveLevel: 0,
    peakLevel5s: 0,
    lastError: null,
    lastUpdateTime: 0,
    recording: false,
    playback: false,
    testResult: null,
    voiceState: 'SLEEPING',
    voskLoaded: false,
    voskError: null,
    lastPartial: null,
    lastFinal: null,
    lastRawResult: null,
    partialCount: 0,
    finalCount: 0,
    voskChunksFedPerSec: 0,
    voskChunksFedTotal: 0,
    wakeResultCount: 0,
    wakeLastResultAt: null,
    wakeBlockReason: null,
    voskModelFetchComplete: false,
    voskRecognizerState: 'idle',
    wakeCount: 0,
    wakeHeard: [],
    recognizedTexts: [],
    captureEndReason: null,
    captureMs: 0,
    captureBytes: 0,
    capturePeak: 0,
    captureError: null,
    discardNote: null,
    sttRequestMs: 0,
    sttText: null,
    sttRawLanguage: null,
    sttFinalLanguage: null,
    sttError: null,
    sttStatus: null,
    sttBody: null,
    sttRetried: false,
    sttCandidates: [],
    sttEnglishRatio: null,
    sttClientRetried: false,
    sttWinnerSource: null,
    sttScoreGap: null,
    replyLanguage: null,
    replyStatus: 'idle',
    ttsState: 'idle',
    ttsError: null,
    ttsLastVoice: null,
    ttsLastLang: null,
    ttsLastScript: null,
    ttsLastPreview: null,
    replyModel: null,
    replyNote: null,
    replyFallback: false,
  });

  const levelBarRef = useRef<HTMLDivElement>(null);
  const intervalRef = useRef<number | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const testTimeoutRef = useRef<number | null>(null);
  const partialCountRef = useRef(0);
  const finalCountRef = useRef(0);
  const [tuning, setTuning] = useState<Record<TuningLang, VoiceTuning>>(() => ({
    hi: readTuning('hi'),
    te: readTuning('te'),
  }));

  const updateTuning = (lang: TuningLang, patch: Partial<VoiceTuning>) => {
    const next = { ...tuning, [lang]: { ...tuning[lang], ...patch } };
    setTuning(next);
    persistTuning(lang, next[lang]);
  };

  const resetTuning = (lang: TuningLang) => {
    resetStoredTuning(lang);
    setTuning((previous) => ({ ...previous, [lang]: readTuning(lang) }));
    ttsController.stop();
  };

  const playTunedSample = (lang: TuningLang) => {
    const current = tuning[lang];
    void ttsController.audition({
      lang,
      voice: current.voice,
      rate: formatRatePercent(current.rate),
      pitch: formatPitchHz(current.pitch),
      text: TTS_SAMPLE_SENTENCES[lang],
    });
  };

  useEffect(() => {
    intervalRef.current = window.setInterval(() => {
      const ctx = mic.getContext();
      const track = mic.getStream()?.getAudioTracks()[0];
      const vs = voiceSession.getSnapshot();
      const tts = ttsController.getSnapshot();
      const rd = replyDebug.getSnapshot();

      const now = Date.now();
      if (vs.voskPartial && vs.voskPartial !== state.lastPartial) {
        partialCountRef.current++;
        if (now - lastPartialLogTime > 1000) {
          lastPartialLogTime = now;
          console.log('[KAIRA voice] Partial:', vs.voskPartial);
        }
      }
      if (vs.voskFinal && vs.voskFinal !== state.lastFinal) {
        finalCountRef.current++;
      }

      setState(prev => ({
        ...prev,
        micTrackState: track?.readyState ?? 'none',
        trackLabel: track?.label ?? '',
        audioContextState: ctx?.state ?? 'none',
        sampleRate: mic.getSampleRate(),
        framesPerSecond: mic.getFramesPerSecond(),
        liveLevel: mic.getCurrentLevel(),
        peakLevel5s: mic.getPeakLevel5s(),
        lastError: mic.getLastError(),
        lastUpdateTime: mic.getLastUpdateTime(),
        voiceState: vs.state,
        // Vosk Loaded = YES when recognizerState is "listening"
        voskLoaded: VoskWakeWord.isLoaded(),
        voskError: vs.voskError,
        lastPartial: vs.voskPartial,
        lastFinal: vs.voskFinal,
        partialCount: partialCountRef.current,
        finalCount: finalCountRef.current,
        wakeCount: voiceSession.getWakeCount(),
        wakeHeard: VoskWakeWord.getRecentWakeHeard(),
        captureEndReason: vs.captureEndReason ?? null,
        captureMs: vs.captureMs,
        captureBytes: vs.captureBytes,
        capturePeak: vs.capturePeak,
        captureError: vs.captureError,
        discardNote: vs.discardNote,
        sttRequestMs: vs.sttRequestMs,
        sttText: vs.sttText,
        sttRawLanguage: vs.sttRawLanguage,
        sttFinalLanguage: vs.sttFinalLanguage,
        sttError: vs.sttError,
        sttStatus: vs.sttStatus,
        sttBody: vs.sttBody,
        sttRetried: vs.sttRetried,
        sttCandidates: vs.sttCandidates,
        sttEnglishRatio: vs.sttEnglishRatio,
        sttClientRetried: vs.sttClientRetried,
        sttWinnerSource: vs.sttWinnerSource,
        sttScoreGap: vs.sttScoreGap,
        replyLanguage: vs.replyLanguage,
        replyStatus: vs.replyStatus,
        ttsState: tts.state,
        ttsError: tts.error,
        ttsLastVoice: tts.lastVoice,
        ttsLastLang: tts.lastLang,
        ttsLastScript: tts.lastScript,
        ttsLastPreview: tts.lastPreview,
        replyModel: rd.model,
        replyNote: rd.note,
        replyFallback: rd.fallback,
        recognizedTexts: (() => {
          if (vs.voskFinal && vs.voskFinal !== prev.lastFinal) {
            return [vs.voskFinal, ...prev.recognizedTexts].slice(0, 5);
          }
          return prev.recognizedTexts;
        })(),
        voskChunksFedPerSec: voiceSession.getVoskChunksFedPerSecond(),
        voskChunksFedTotal: voiceSession.getVoskChunksFedTotal(),
        wakeResultCount: voiceSession.getVoskResultCount(),
        wakeLastResultAt: voiceSession.getVoskLastResultAt(),
        wakeBlockReason: voiceSession.getWakeBlockReason(),
        voskModelFetchComplete: voiceSession.isVoskModelFetchComplete(),
        voskRecognizerState: voiceSession.getVoskRecognizerState(),
      }));

      if (levelBarRef.current) {
        levelBarRef.current.style.width = `${Math.min(100, mic.getCurrentLevel() * 100)}%`;
      }
    }, 100);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const startMicTest = async () => {
    if (state.recording || state.playback) return;
    chunksRef.current = [];
    setState(prev => ({ ...prev, recording: true, testResult: null }));

    const unsub = mic.addFrameListener((frame) => {
      chunksRef.current.push(frame.slice());
    });

    testTimeoutRef.current = window.setTimeout(() => {
      stopRecording();
    }, 3000);

    function stopRecording() {
      if (testTimeoutRef.current) clearTimeout(testTimeoutRef.current);
      unsub();
      setState(prev => ({ ...prev, recording: false }));
      processRecording();
    }
  };

  const processRecording = () => {
    const frames = chunksRef.current;
    if (frames.length === 0) {
      setState(prev => ({ ...prev, testResult: { peak: 0, rms: 0 } }));
      return;
    }

    let totalSamples = 0;
    let sumSquares = 0;
    let peak = 0;

    for (const frame of frames) {
      for (let i = 0; i < frame.length; i++) {
        const s = frame[i];
        sumSquares += s * s;
        totalSamples++;
        if (Math.abs(s) > peak) peak = Math.abs(s);
      }
    }

    const rms = totalSamples > 0 ? Math.sqrt(sumSquares / totalSamples) : 0;

    const ctx = mic.getContext();
    if (!ctx) return;

    const totalLength = frames.reduce((acc, f) => acc + f.length, 0);
    const combined = new Float32Array(totalLength);
    let offset = 0;
    for (const f of frames) {
      combined.set(f, offset);
      offset += f.length;
    }

    const audioBuffer = ctx.createBuffer(1, combined.length, ctx.sampleRate);
    audioBuffer.copyToChannel(combined, 0);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    setState(prev => ({ ...prev, playback: true, testResult: { peak, rms } }));
    source.start();
    source.onended = () => {
      setState(prev => ({ ...prev, playback: false }));
    };
  };

  return (
    <div
      style={{
        position: 'fixed',
        left: 12,
        bottom: 12,
        width: 380,
        maxHeight: '85vh',
        overflowY: 'auto',
        background: 'rgba(5, 11, 24, 0.98)',
        border: '1px solid rgba(255, 255, 255, 0.18)',
        borderRadius: 8,
        padding: 12,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontSize: '11px',
        lineHeight: 1.5,
        color: '#fff',
        zIndex: 9999,
        boxShadow: '0 8px 32px rgba(0,0,0,0.6)',
        backdropFilter: 'blur(8px)',
        pointerEvents: 'auto',
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#ffa11f' }}>
        KAIRA Voice Debug (Phase 6)
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 8px', fontSize: '10px', marginBottom: 10 }}>
        <span style={{ color: '#888' }}>Mic Track:</span>
        <span style={{ color: state.micTrackState === 'live' ? '#34e3a0' : '#ef4444' }}>{state.micTrackState}</span>
        <span style={{ color: '#888' }}>Track Label:</span>
        <span>{state.trackLabel || '—'}</span>
        <span style={{ color: '#888' }}>AudioContext:</span>
        <span style={{ color: state.audioContextState === 'running' ? '#34e3a0' : '#f59e0b' }}>{state.audioContextState}</span>
        <span style={{ color: '#888' }}>Sample Rate:</span>
        <span>{state.sampleRate} Hz</span>
        <span style={{ color: '#888' }}>Frames/sec:</span>
        <span>{state.framesPerSecond}</span>
        <span style={{ color: '#888' }}>Wake frames fed:</span>
        <span>{state.voskChunksFedTotal} ({state.voskChunksFedPerSec}/s)</span>
        <span style={{ color: '#888' }}>Wake engine:</span>
        <span style={{ color: state.voskLoaded ? '#34e3a0' : '#ef4444' }}>{state.voskLoaded ? 'LOADED' : 'NOT LOADED'}</span>
        <span style={{ color: '#888' }}>Wake results:</span>
        <span>{state.wakeResultCount}, {state.wakeLastResultAt ? `${((Date.now() - state.wakeLastResultAt) / 1000).toFixed(1)}s ago` : 'never'}</span>
        <span style={{ color: '#888' }}>Wake blocked:</span>
        <span style={{ color: state.wakeBlockReason ? '#ef4444' : '#34e3a0' }}>{state.wakeBlockReason ? `YES — ${state.wakeBlockReason}` : 'no'}</span>
        <span style={{ color: '#888' }}>Model:</span>
        <span style={{ color: state.voskModelFetchComplete ? '#34e3a0' : '#f59e0b' }}>{state.voskModelFetchComplete ? 'LOADED' : 'LOADING'}</span>
        <span style={{ color: '#888' }}>Recognizer:</span>
        <span style={{ color: state.voskRecognizerState === 'listening' ? '#34e3a0' : state.voskRecognizerState === 'ready' ? '#3b82f6' : '#888' }}>{state.voskRecognizerState}</span>
        <span style={{ color: '#888' }}>Peak (5s):</span>
        <span>{(state.peakLevel5s * 100).toFixed(1)}%</span>
        <span style={{ color: '#888' }}>Voice state:</span>
        <span style={{ color: '#ffa11f' }}>{state.voiceState}</span>
        <span style={{ color: '#888' }}>Vosk Error:</span>
        <span style={{ color: state.voskError ? '#ef4444' : '#34e3a0' }}>{state.voskError || 'none'}</span>
        <span style={{ color: '#888' }}>Last Error:</span>
        <span style={{ color: state.lastError ? '#ef4444' : '#34e3a0' }}>{state.lastError || 'none'}</span>
        <span style={{ color: '#888' }}>Last Update:</span>
        <span>{state.lastUpdateTime ? new Date(state.lastUpdateTime).toLocaleTimeString() : '—'}</span>
        <span style={{ color: '#888' }}>Partials:</span>
        <span style={{ color: '#3b82f6' }}>{state.partialCount}</span>
        <span style={{ color: '#888' }}>Finals:</span>
        <span style={{ color: '#34e3a0' }}>{state.finalCount}</span>
        <span style={{ color: '#888' }}>Last Partial:</span>
        <span>{state.lastPartial || '—'}</span>
        <span style={{ color: '#888' }}>Last Final:</span>
        <span>{state.lastFinal || '—'}</span>
        <span style={{ color: '#888' }}>Wake count:</span>
        <span style={{ color: '#3b82f6' }}>{state.wakeCount}</span>
        <span style={{ color: '#888' }}>Capture:</span>
        <span style={{ color: '#3b82f6' }}>{state.captureEndReason || '—'}</span>
        <span style={{ color: '#888' }}>Speech:</span>
        <span style={{ color: state.discardNote ? (state.discardNote.startsWith('discarded') ? '#ffa11f' : '#34e3a0') : '#888' }}>
          {state.discardNote || '—'}
        </span>
        <span style={{ color: '#888' }}>cap ms:</span>
        <span>{state.captureMs}</span>
        <span style={{ color: '#888' }}>bytes:</span>
        <span>{state.captureBytes}</span>
        <span style={{ color: '#888' }}>peak:</span>
        <span>{(state.capturePeak * 100).toFixed(1)}%</span>
      </div>
      <div style={{ marginBottom: 10 }}>
        <div style={{ color: '#888', fontSize: '10px', marginBottom: 2 }}>Wake heard:</div>
        {state.wakeHeard.length === 0 ? (
          <div style={{ color: '#888', fontSize: '10px' }}>—</div>
        ) : (
          state.wakeHeard.map((entry, index) => (
            <div
              key={`${entry.isPartial ? 'p' : 'f'}-${entry.text}-${index}`}
              style={{
                fontSize: '10px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                color: entry.matched ? '#34e3a0' : '#888',
              }}
            >
              {index + 1}. {entry.isPartial ? 'partial' : 'final'}: {entry.text}
              {entry.confidence !== null ? ` — conf ${entry.confidence.toFixed(2)}` : ''}
              {' — '}
              {entry.matched ? `MATCH${entry.phrase ? ` (${entry.phrase})` : ''}` : 'no'}
            </div>
          ))
        )}
      </div>
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 4 }}>
          <span style={{ color: '#888', minWidth: '80px' }}>Level:</span>
          <div style={{ flex: 1, height: '12px', background: '#111', borderRadius: '4px', overflow: 'hidden', border: '1px solid #333' }}>
            <div ref={levelBarRef} style={{ height: '100%', width: '0%', background: 'linear-gradient(90deg, #34e3a0, #ffa11f, #ef4444)', transition: 'width 0.05s linear' }} />
          </div>
          <span style={{ color: '#fff', minWidth: '40px', textAlign: 'right' }}>{(state.liveLevel * 100).toFixed(1)}%</span>
        </div>
      </div>
      <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          onClick={startMicTest}
          disabled={state.recording || state.playback}
          style={{
            padding: '6px 10px',
            background: state.recording ? 'rgba(239, 68, 68, 0.2)' : 'rgba(59, 130, 246, 0.2)',
            border: `1px solid ${state.recording ? 'rgba(239, 68, 68, 0.4)' : 'rgba(59, 130, 246, 0.4)'}`,
            borderRadius: 4,
            color: state.recording ? '#ef4444' : '#3b82f6',
            fontSize: '10px',
            cursor: state.recording || state.playback ? 'not-allowed' : 'pointer',
            opacity: state.recording || state.playback ? 0.6 : 1,
          }}
        >
          {state.recording ? 'Recording 3s...' : state.playback ? 'Playing...' : 'Mic Test (3s)'}
        </button>
        <button
          onClick={() => voiceSession.wakeNow()}
          style={{
            padding: '6px 10px',
            background: 'rgba(52, 227, 160, 0.2)',
            border: '1px solid rgba(52, 227, 160, 0.4)',
            borderRadius: 4,
            color: '#34e3a0',
            fontSize: '10px',
            cursor: 'pointer',
          }}
        >
          Wake now
        </button>
        <button
          onClick={() => voiceSession.togglePause()}
          style={{
            padding: '6px 10px',
            background: state.voiceState === 'PAUSED' ? 'rgba(239, 68, 68, 0.2)' : 'rgba(52, 227, 160, 0.2)',
            border: `1px solid ${state.voiceState === 'PAUSED' ? 'rgba(239, 68, 68, 0.4)' : 'rgba(52, 227, 160, 0.4)'}`,
            borderRadius: 4,
            color: state.voiceState === 'PAUSED' ? '#ef4444' : '#34e3a0',
            fontSize: '10px',
            cursor: 'pointer',
          }}
        >
          {state.voiceState === 'PAUSED' ? 'Resume' : 'Pause'}
        </button>
      </div>
      <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
        <div style={{ color: '#888', marginBottom: 6, fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
          Voice audition (TTS)
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          <button
            onClick={() => ttsController.test('en')}
            style={{
              padding: '6px 10px',
              background: 'rgba(52, 227, 160, 0.2)',
              border: '1px solid rgba(52, 227, 160, 0.4)',
              borderRadius: 4,
              color: '#34e3a0',
              fontSize: '10px',
              cursor: 'pointer',
            }}
          >
            English
          </button>
          <button
            onClick={() => ttsController.stop()}
            style={{
              padding: '6px 10px',
              background: 'rgba(239, 68, 68, 0.2)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: 4,
              color: '#ef4444',
              fontSize: '10px',
              cursor: 'pointer',
            }}
          >
            Stop TTS
          </button>
        </div>
        {TUNING_LANGS.map((lang) => {
          const current = tuning[lang];
          return (
            <div
              key={lang}
              style={{
                marginBottom: 10,
                padding: 8,
                border: '1px solid rgba(255,255,255,0.12)',
                borderRadius: 6,
                background: 'rgba(255,255,255,0.03)',
              }}
            >
              <div style={{ color: '#ffa11f', fontSize: '10px', fontWeight: 700, marginBottom: 6 }}>
                {TUNING_LABELS[lang]}
              </div>
              <label style={{ display: 'block', fontSize: '10px', color: '#888', marginBottom: 6 }}>
                Voice
                <select
                  value={current.voice}
                  onChange={(event) => updateTuning(lang, { voice: event.target.value })}
                  style={{
                    display: 'block',
                    width: '100%',
                    marginTop: 3,
                    padding: '4px 6px',
                    background: '#0b1324',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.2)',
                    borderRadius: 4,
                    fontSize: '10px',
                  }}
                >
                  {AUDITION_VOICES[lang].map((voice) => (
                    <option key={voice} value={voice}>{voice}</option>
                  ))}
                </select>
              </label>
              <label style={{ display: 'block', fontSize: '10px', color: '#888', marginBottom: 6 }}>
                Rate: <span style={{ color: '#34e3a0' }}>{formatRatePercent(current.rate)}</span>
                <input
                  type="range"
                  min={-15}
                  max={10}
                  step={1}
                  value={current.rate}
                  onChange={(event) => updateTuning(lang, { rate: Number(event.target.value) })}
                  style={{ display: 'block', width: '100%', accentColor: '#34e3a0' }}
                />
              </label>
              <label style={{ display: 'block', fontSize: '10px', color: '#888', marginBottom: 6 }}>
                Pitch: <span style={{ color: '#34e3a0' }}>{formatPitchHz(current.pitch)}</span>
                <input
                  type="range"
                  min={-6}
                  max={6}
                  step={1}
                  value={current.pitch}
                  onChange={(event) => updateTuning(lang, { pitch: Number(event.target.value) })}
                  style={{ display: 'block', width: '100%', accentColor: '#34e3a0' }}
                />
              </label>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  onClick={() => playTunedSample(lang)}
                  style={{
                    padding: '6px 10px',
                    background: 'rgba(52, 227, 160, 0.2)',
                    border: '1px solid rgba(52, 227, 160, 0.4)',
                    borderRadius: 4,
                    color: '#34e3a0',
                    fontSize: '10px',
                    cursor: 'pointer',
                  }}
                >
                  Play sample
                </button>
                <button
                  onClick={() => resetTuning(lang)}
                  style={{
                    padding: '6px 10px',
                    background: 'rgba(255, 161, 31, 0.15)',
                    border: '1px solid rgba(255, 161, 31, 0.4)',
                    borderRadius: 4,
                    color: '#ffa11f',
                    fontSize: '10px',
                    cursor: 'pointer',
                  }}
                >
                  Reset to default
                </button>
              </div>
            </div>
          );
        })}
        <div style={{ marginTop: 6, fontSize: '10px', color: '#888' }}>
          TTS status: <span style={{ color: state.ttsState === 'speaking' ? '#34e3a0' : state.ttsState === 'loading' ? '#ffa11f' : '#fff' }}>{state.ttsState}</span>
        </div>
        {state.ttsError && (
          <div style={{ marginTop: 6, padding: 6, background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 4, color: '#ef4444', fontSize: '10px' }}>
            {state.ttsError}
          </div>
        )}
      </div>
      {state.testResult && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ color: '#888', marginBottom: 4 }}>Test Result:</div>
          <div style={{ color: '#34e3a0', fontFamily: 'monospace' }}>
            Peak: {(state.testResult.peak * 100).toFixed(1)}%  |  RMS: {(state.testResult.rms * 100).toFixed(1)}%
          </div>
        </div>
      )}
      {state.recognizedTexts.length > 0 && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ color: '#888', marginBottom: 4, fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Last recognized (finals)</div>
          {state.recognizedTexts.map((t, i) => (
            <div key={i} style={{ color: '#fff', fontSize: '10px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: 2 }}>
              {i + 1}. {t}
            </div>
          ))}
        </div>
      )}
      {state.captureError && (
        <div style={{ marginTop: 8, padding: 6, background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 4, color: '#ef4444', fontSize: '10px' }}>
          {state.captureError}
        </div>
      )}
      <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 8px', fontSize: '10px', marginBottom: 6 }}>
          <span style={{ color: '#888' }}>End reason:</span>
          <span style={{ color: '#3b82f6' }}>{state.captureEndReason || '—'}</span>
          <span style={{ color: '#888' }}>Cap ms:</span>
          <span>{state.captureMs}</span>
          <span style={{ color: '#888' }}>Bytes:</span>
          <span>{state.captureBytes}</span>
          <span style={{ color: '#888' }}>Peak:</span>
          <span>{(state.capturePeak * 100).toFixed(1)}%</span>
        </div>
        <button
          onClick={playLastCapture}
          disabled={!state.captureEndReason || state.captureEndReason === 'none'}
          style={{
            padding: '4px 8px',
            background: (!state.captureEndReason || state.captureEndReason === 'none') ? 'rgba(239, 68, 68, 0.15)' : 'rgba(59, 130, 246, 0.2)',
            border: `1px solid ${(!state.captureEndReason || state.captureEndReason === 'none') ? 'rgba(239, 68, 68, 0.3)' : 'rgba(59, 130, 246, 0.4)'}`,
            borderRadius: 4,
            color: (!state.captureEndReason || state.captureEndReason === 'none') ? '#ef4444' : '#3b82f6',
            fontSize: '10px',
            cursor: (!state.captureEndReason || state.captureEndReason === 'none') ? 'not-allowed' : 'pointer',
          }}
        >
          Play last capture
        </button>
        <span style={{ color: '#888', fontSize: '10px', marginLeft: 6 }}>{state.captureEndReason ? (state.captureBytes / 1024).toFixed(1) + ' KB · ' + state.captureMs + ' ms' : '—'}</span>
      </div>
      {(state.sttText || state.sttError || state.sttStatus || state.sttRequestMs > 0 || state.sttEnglishRatio !== null || state.sttWinnerSource !== null || state.replyStatus !== 'idle' || state.replyModel !== null) && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid rgba(255,255,255,0.1)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 8px', fontSize: '10px', marginBottom: 6 }}>
            <span style={{ color: '#888' }}>STT req ms:</span>
            <span>{state.sttRequestMs}</span>
            <span style={{ color: '#888' }}>Detected (auto/raw):</span>
            <span style={{ color: '#3b82f6' }}>{state.sttRawLanguage || '—'}</span>
            <span style={{ color: '#888' }}>Final lang:</span>
            <span style={{ color: '#34e3a0' }}>{state.sttFinalLanguage || '—'}</span>
            <span style={{ color: '#888' }}>Reply lang:</span>
            <span style={{ color: '#34e3a0' }}>{state.replyLanguage || '—'}</span>
            <span style={{ color: '#888' }}>Winner source:</span>
            <span style={{ color: state.sttWinnerSource === 'auto' ? '#ffa11f' : '#3b82f6' }}>{state.sttWinnerSource || '—'}</span>
            <span style={{ color: '#888' }}>Score gap:</span>
            <span style={{ color: state.sttScoreGap !== null && state.sttScoreGap < 0 ? '#ffa11f' : '#888' }}>
              {state.sttScoreGap === null ? '—' : state.sttScoreGap.toFixed(3)}
            </span>
            <span style={{ color: '#888' }}>Status:</span>
            <span style={{ color: state.sttStatus ? '#ef4444' : '#34e3a0' }}>{state.sttStatus || '—'}</span>
            <span style={{ color: '#888' }}>Retried:</span>
            <span style={{ color: state.sttRetried ? '#ffa11f' : '#888' }}>{state.sttRetried ? 'yes' : 'no'}</span>
            <span style={{ color: '#888' }}>Client retry:</span>
            <span style={{ color: state.sttClientRetried ? '#ffa11f' : '#888' }}>{state.sttClientRetried ? 'yes' : 'no'}</span>
            <span style={{ color: '#888' }}>En words:</span>
            <span>{state.sttEnglishRatio === null ? '—' : `${state.sttEnglishRatio.toFixed(3)} (${Math.round(state.sttEnglishRatio * 100)}%)`}</span>
            <span style={{ color: '#888' }}>TTS voice/lang:</span>
            <span style={{ color: '#3b82f6' }}>{state.ttsLastVoice ? `${state.ttsLastVoice} / ${state.ttsLastLang ?? '—'}` : '—'}</span>
            <span style={{ color: '#888' }}>TTS script:</span>
            <span style={{ color: state.ttsLastScript === 'native' ? '#34e3a0' : state.ttsLastScript === 'latin' ? '#ffa11f' : '#888' }}>{state.ttsLastScript || '—'}</span>
            <span style={{ color: '#888' }}>TTS text:</span>
            <span style={{ color: '#fff' }}>{state.ttsLastPreview || '—'}</span>
            <span style={{ color: '#888' }}>Reply model:</span>
            <span style={{ color: '#3b82f6' }}>{state.replyModel || '—'}</span>
            <span style={{ color: '#888' }}>Reply fallback:</span>
            <span style={{ color: state.replyFallback ? '#ffa11f' : '#888' }}>{state.replyFallback ? (state.replyNote || 'yes') : 'no'}</span>
            <span style={{ color: '#888' }}>Reply:</span>
            <span style={{ color: state.replyStatus === 'error' ? '#ef4444' : state.replyStatus === 'pending' ? '#ffa11f' : state.replyStatus === 'complete' ? '#34e3a0' : '#888' }}>{state.replyStatus}</span>
            <span style={{ color: '#888' }}>Candidates:</span>
            <span style={{ color: '#3b82f6', display: 'grid', gap: 2 }}>
              {state.sttCandidates.length > 0
                ? state.sttCandidates.map((c, index) => (
                    <span key={`${c.source ?? 'x'}-${c.lang}-${index}`} style={{ whiteSpace: 'pre-wrap' }}>
                      {`${c.source ?? '?'}:${c.lang}:${c.avgLogprob === null ? '?' : c.avgLogprob.toFixed(3)} — ${c.text.length > 70 ? c.text.slice(0, 70) + '…' : c.text}`}
                    </span>
                  ))
                : '—'}
            </span>
          </div>
          <div style={{ color: '#fff', fontSize: '10px', whiteSpace: 'pre-wrap', marginBottom: 4 }}>{state.sttText || '—'}</div>
          {state.sttError && (
            <div style={{ padding: 4, background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: 4, color: '#ef4444', fontSize: '9px', whiteSpace: 'pre-wrap' }}>
              STT error: {state.sttError} {state.sttBody ? (' | body: ' + state.sttBody) : ''}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function playLastCapture(): void {
  const result = voiceSession.getLastCapture();
  if (!result || result.endReason === 'none') return;
  const ctx = mic.getContext();
  if (!ctx) return;
  const buffer = ctx.createBuffer(1, result.audio.length, ctx.sampleRate);
  buffer.copyToChannel(result.audio, 0);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
}

export default VoiceDebugPanel;