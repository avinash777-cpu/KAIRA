/**
 * KAIRA voice — single source of truth for every tunable.
 * Phase 1+ fills the remaining groups; values here are shared by the controller.
 */

import type { CommandLang } from './session/types';

// ─── Wake word ───
export const WAKE_VARIANTS = ['kaira', 'kyra', 'kira', 'kara'] as const;
export const WAKE_TRIGGERS = ['hey'] as const;
export const WAKE_MIN_CONFIDENCE = 0.5;

// ─── Follow-up window ───
// She keeps listening this long after answering, then sleeps until "Hey Kaira".
export const FOLLOW_UP_WINDOW_MS = 12000;
// Mishears and failed replies within this span of a real command keep her listening.
export const CONVERSATION_GRACE_MS = 60000;
export const FOLLOW_UP_START_DELAY_MS = 400;

// ─── Hard stop phrases (stop speaking now, stay awake in FOLLOW_UP) ───
// A stop phrase is a command, never a question: it is never sent to the backend.
export const HARD_STOP_PHRASES = [
  'stop',
  'stop it',
  'stop talking',
  'be quiet',
  'be quite',
  'quiet',
  'shut up',
  'enough',
  'kaira stop',
  'kaira be quiet',
  'hold on',
  'wait',
  'cancel',
  'never mind',
  'okay stop',
  // Telugu and Hindi, as transcribed in their own script or in English letters.
  'ఆపు', 'ఆపండి', 'ఆపేయ్', 'ఆగు', 'ఆగండి', 'చాలు',
  'रुको', 'रुक जाओ', 'बस', 'बस करो', 'चुप', 'बंद करो',
  'aapu', 'aapandi', 'aagu', 'aagandi', 'chalu', 'ruko', 'ruk jao', 'bas karo', 'chup',
] as const;

// ─── Sleep phrases (stop and go to SLEEPING; wake word required again) ───
export const STOP_PHRASES = [
  'go to sleep',
  'goodbye kaira',
  'stop listening',
  'thats all',
] as const;

export const SLEEP_PHRASES = [
  ...STOP_PHRASES,
  'sleep now',
  'that will be all',
] as const;

// ─── Speech gate (shared VAD for globe, capture, barge-in) ───
export const SPEECH_MIN_MS = 250;
export const SPEECH_HANGOVER_MS = 600;
export const NOISE_FLOOR_FACTOR = 3;
export const MIN_SPEECH_RMS = 0.015;
export const BARGE_IN_MIN_MS = 350;
export const BARGE_IN_FACTOR = 5;
/** Broadband (Float32) RMS a frame must also reach; room noise stays below it. */
export const GATE_ABS_RMS = 0.01;
export const BARGE_IN_ABS_RMS = 0.02;

// ─── Listening globe visual envelope (globe only; capture is unaffected) ───
// The Core needs ~1.2 s to finish opening, so hold the listening look at least
// that long and wait out short word gaps before closing it.
export const VISUAL_MIN_ON_MS = 1200;
export const VISUAL_HANGOVER_MS = 1200;
export const VISUAL_GRACE_MS = 1500;
export const VISUAL_LEVEL_ATTACK = 0.35;
export const VISUAL_LEVEL_RELEASE = 0.08;

export const STT_MODEL = 'whisper-large-v3';
export const STT_URL_DEFAULT = 'https://api.groq.com/openai/v1/audio/transcriptions';

const ASSISTANT_API_BASE = (() => {
  const base = typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_ASSISTANT_API_BASE
    ? String((import.meta as any).env.VITE_ASSISTANT_API_BASE)
    : 'http://127.0.0.1:8787';
  return base.replace(/\/$/, '');
})();

export const STT_API_URL = ASSISTANT_API_BASE + '/api/stt';
export const TTS_API_URL = ASSISTANT_API_BASE + '/api/tts';

export const VOSK_SETTLE_MS = 1500;

export const VOICE_NAMES: Readonly<Record<CommandLang, string>> = {
  en: 'en-IN-NeerjaNeural',
  hi: 'hi-IN-SwaraNeural',
  te: 'te-IN-ShrutiNeural',
};

export const STATE_LABELS: Readonly<Record<string, string>> = {
  SLEEPING: 'SLEEPING',
  CAPTURING: 'CAPTURING',
  PROCESSING: 'PROCESSING',
  ANSWERING: 'ANSWERING',
  // FOLLOW_UP is an internal armed state: the status display looks exactly like idle.
  FOLLOW_UP: 'SLEEPING',
  PAUSED: 'PAUSED',
};

export const STATE_COLORS: Readonly<Record<string, string>> = {
  SLEEPING: 'rgba(255, 255, 255, 0.6)',
  CAPTURING: '#34E3A0',
  PROCESSING: '#FFA11F',
  ANSWERING: '#8FB4FF',
  // Same colour as idle/SLEEPING so FOLLOW_UP never reads as "listening".
  FOLLOW_UP: 'rgba(255, 255, 255, 0.6)',
  PAUSED: '#EF4444',
};

// ─── Utterance capture (Phase 3) ───
// The listen window opens quickly after arming; speech onset is protected by a
// rolling pending buffer instead of a ring-buffer snapshot (which could contain
// the tail of the wake phrase).
export const CAPTURE_ACTIVATION_READY_MS = 250;
export const CAPTURE_PENDING_BUFFER_MS = 250;
export const LISTEN_TIMEOUT_MS = 6000;
export const CAPTURE_SILENCE_END_MS = 700;
export const CAPTURE_MAX_MS = 15000;
export const MIN_VOICED_MS = 300;
export const SPEECH_MARGIN = 0.12;
export const CAPTURE_VAD_ABS_FLOOR = 0.01;
export const CAPTURE_FRAME_MS = 30;
export const CAPTURE_LISTEN_WATCHDOG_MS = 20000;
export const TTS_COOLDOWN_MS = 800;
export const RUN_GAP_MS = 120;
export const MIN_RUN_MS = 250;
export const PITCH_FRAME_MS = 30;
export const PITCH_HOP_MS = 10;
export const PITCH_MIN_HZ = 70;
export const PITCH_MAX_HZ = 400;
export const PITCH_CORR_MIN = 0.35;
export const MIN_PITCHED_FRAMES = 6;

export const HALLUCINATION_PHRASES = [
  'thank you',
  'thanks for watching',
  'thank you for watching',
  'please subscribe',
  'subscribe',
  'like and subscribe',
  'subtitles by',
  'subtitles',
  'amara org',
  'transcribed by',
  'you',
  'bye',
  'goodbye',
  'okay',
  'ok',
  'hmm',
  'uh',
  'um',
  'mm',
  'धन्यवाद',
  'शुक्रिया',
  'सब्सक्राइब करें',
  'सब्सक्राइब',
  'कृपया सब्सक्राइब करें',
  'ధన్యవాదాలు',
  'సబ్స్క్రైబ్ చేయండి',
  'సబ్స్క్రైబ్',
] as const;

// ─── Reply pipeline (Phase 5) ───
export const REPLY_WATCHDOG_MS = 60000;

// ─── Text to speech (Phase 6) ───
export const TTS_REQUEST_TIMEOUT_MS = 20000;
export const TTS_MIN_SENTENCE_WORDS = 3;
export const TTS_MAX_SENTENCE_CHARS = 240;
/** Sentences synthesized in advance of the one being played. */
export const TTS_PREFETCH_AHEAD = 2;
/** Voice requests per sentence before it is skipped. */
export const TTS_SENTENCE_ATTEMPTS = 3;
export const TTS_RETRY_DELAY_MS = 600;
export const TTS_ENABLED_STORAGE_KEY = 'kairaTtsEnabled';
