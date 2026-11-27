/**
 * Single source of truth for KAIRA's speech voices.
 *
 * Prosody strings use the exact Microsoft Edge Speech Synthesis Markup format
 * node-edge-tts accepts, for example "+10%", "-5%", "+2Hz" or "default". The
 * package injects them into <prosody rate pitch volume> without conversion.
 */

import type { Lang } from './language';

export interface VoiceConfig {
  voice: string;
  rate: string;
  pitch: string;
  volume: string;
}

export interface VoiceOverride {
  voice?: string;
  rate?: string;
  pitch?: string;
}

/** Bright young-adult defaults (never the child-like en-US-AnaNeural). */
export const VOICE_CONFIGS: Readonly<Record<Lang, VoiceConfig>> = {
  en: { voice: 'en-US-JennyNeural', rate: '+10%', pitch: '+6%', volume: '+0%' },
  hi: { voice: 'hi-IN-SwaraNeural', rate: '+10%', pitch: '-1Hz', volume: '+0%' },
  te: { voice: 'te-IN-ShrutiNeural', rate: '+10%', pitch: '+3Hz', volume: '+0%' },
};

export const VOICE_MAP: Readonly<Record<Lang, string>> = {
  te: VOICE_CONFIGS.te.voice,
  hi: VOICE_CONFIGS.hi.voice,
  en: VOICE_CONFIGS.en.voice,
};

/** Voices accepted by the backend, all verified Edge neural voices. */
export const VOICE_ALLOWLIST: ReadonlySet<string> = new Set([
  'te-IN-ShrutiNeural',
  'te-IN-MohanNeural',
  'hi-IN-SwaraNeural',
  'hi-IN-MadhurNeural',
  'en-IN-NeerjaNeural',
  'en-US-JennyNeural',
  'en-US-AriaNeural',
  'en-US-AvaMultilingualNeural',
  'en-US-EmmaMultilingualNeural',
  'en-GB-SoniaNeural',
  'en-GB-LibbyNeural',
  'en-AU-NatashaNeural',
]);

/** Voices that audition/compare in the dev console. */
export const AUDITION_VOICES: Readonly<Record<Lang, readonly string[]>> = {
  te: ['te-IN-ShrutiNeural', 'te-IN-MohanNeural'],
  hi: ['hi-IN-SwaraNeural', 'hi-IN-MadhurNeural'],
  en: [
    'en-US-JennyNeural',
    'en-US-AriaNeural',
    'en-US-AvaMultilingualNeural',
    'en-US-EmmaMultilingualNeural',
    'en-IN-NeerjaNeural',
    'en-GB-SoniaNeural',
    'en-GB-LibbyNeural',
    'en-AU-NatashaNeural',
  ],
};

export const VOICE_OVERRIDES_STORAGE_KEY = 'kairaVoiceOverrides';

/** Edge output format: small, broadly supported, no file is ever written. */
export const TTS_OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

export const TTS_MAX_TEXT_CHARS = 1500;

export const TTS_SAMPLE_SENTENCES: Readonly<Record<Lang, string>> = {
  en: "Hi! I'm Kaira. I'm so happy to help you today!",
  hi: 'नमस्ते! मैं कैरा हूँ। आज मैं आपकी कैसे मदद कर सकती हूँ?',
  te: 'నమస్కారం! నేను కైరా. ఈ రోజు మీకు ఎలా సహాయం చేయగలను?',
};

const PROSODY_RE = /^(?:default|[+-](?:[0-9]|[12][0-9]|30)%)$/;

/** Legacy percent-based rate/pitch format (-30%..+30%, or "default"). */
export function isValidProsody(value: unknown): value is string {
  return typeof value === 'string' && PROSODY_RE.test(value.trim());
}

export function parseRatePercent(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^([+-]?)(\d{1,2})%$/.exec(value.trim());
  if (!match) return null;
  const number = Number(match[2]) * (match[1] === '-' ? -1 : 1);
  if (!Number.isInteger(number) || number < -15 || number > 10) return null;
  return number;
}

export function formatRatePercent(value: number): string {
  const clamped = Math.max(-15, Math.min(10, Math.round(value)));
  return `${clamped >= 0 ? '+' : ''}${clamped}%`;
}

export function parsePitchHz(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = /^([+-]?)(\d{1,2})Hz$/i.exec(value.trim());
  if (!match) return null;
  const number = Number(match[2]) * (match[1] === '-' ? -1 : 1);
  if (!Number.isInteger(number) || number < -6 || number > 6) return null;
  return number;
}

export function formatPitchHz(value: number): string {
  const clamped = Math.max(-6, Math.min(6, Math.round(value)));
  return `${clamped >= 0 ? '+' : ''}${clamped}Hz`;
}

/** Rate accepted by the backend: -15%..+10%. */
export function isValidRate(value: unknown): value is string {
  return parseRatePercent(value) !== null;
}

/** Pitch accepted by the backend: -6Hz..+6Hz, or legacy -30%..+30%. */
export function isValidPitch(value: unknown): value is string {
  return parsePitchHz(value) !== null || isValidProsody(value);
}

function parseRate(value: unknown): string | undefined {
  return isValidRate(value) ? value.trim() : undefined;
}

function parsePitch(value: unknown): string | undefined {
  return isValidPitch(value) ? value.trim() : undefined;
}

export function isValidVoice(value: unknown): value is string {
  return typeof value === 'string' && VOICE_ALLOWLIST.has(value);
}

/** Parse persisted overrides defensively; invalid entries are dropped. */
export function parseVoiceOverrides(raw: unknown): Partial<Record<Lang, VoiceOverride>> {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {};
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const record = parsed as Record<string, unknown>;
  const output: Partial<Record<Lang, VoiceOverride>> = {};
  for (const lang of ['te', 'hi', 'en'] as const) {
    const value = record[lang];
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const entry = value as Record<string, unknown>;
    const override: VoiceOverride = {};
    if (isValidVoice(entry.voice)) override.voice = entry.voice;
    const rate = parseRate(entry.rate);
    const pitch = parsePitch(entry.pitch);
    if (rate) override.rate = rate;
    if (pitch) override.pitch = pitch;
    if (override.voice || override.rate || override.pitch) output[lang] = override;
  }
  return output;
}

/** Persist per-language overrides; safe in private-mode browsers. */
export function saveVoiceOverrides(overrides: Partial<Record<Lang, VoiceOverride>>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
  }
}

/** Read saved overrides; safe on the server and in private-mode browsers. */
export function loadVoiceOverrides(): Partial<Record<Lang, VoiceOverride>> {
  if (typeof window === 'undefined') return {};
  try {
    return parseVoiceOverrides(window.localStorage.getItem(VOICE_OVERRIDES_STORAGE_KEY));
  } catch {
    return {};
  }
}

/** Merge a language's saved override into its defaults. */
export function voiceConfigFor(lang: Lang, overrides = loadVoiceOverrides()): VoiceConfig {
  const base = VOICE_CONFIGS[lang];
  const override = overrides[lang];
  if (!override) return base;
  return {
    voice: isValidVoice(override.voice) ? override.voice : base.voice,
    rate: parseRate(override.rate) ?? base.rate,
    pitch: parsePitch(override.pitch) ?? base.pitch,
    volume: base.volume,
  };
}

/** Resolve a client-supplied voice against the allowlist, else the lang default. */
export function resolveVoice(lang: Lang, requested?: string | null): string {
  if (requested && VOICE_ALLOWLIST.has(requested)) return requested;
  return VOICE_MAP[lang];
}

/** Edge wants the voice's own locale tag (e.g. en-US for en-US-JennyNeural). */
export function voiceLocale(voice: string, fallbackLang: Lang): string {
  const match = /^([a-z]{2}-[A-Z]{2})-[A-Za-z]+Neural$/.exec(voice);
  return match?.[1] ?? `${fallbackLang}-IN`;
}
