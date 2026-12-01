/**
 * Text-to-speech service backed by Microsoft Edge's free read-aloud voices.
 *
 * Audio is synthesized in memory and returned as an MP3 Buffer — nothing is
 * written to disk, and the spoken text is never logged. If the provider is
 * unavailable the caller receives a generic failure so no reply text leaks
 * into logs or error payloads.
 */

import { EdgeTTS } from 'node-edge-tts';
import { detectLanguage, isLang, type Lang } from '../shared/language';
import {
  isValidPitch,
  isValidRate,
  isValidVoice,
  resolveVoice,
  TTS_MAX_TEXT_CHARS,
  TTS_OUTPUT_FORMAT,
  VoiceConfig,
  VOICE_CONFIGS,
  voiceLocale,
} from '../shared/voices';

export const TTS_TIMEOUT_MS = 15_000;

/** Minimal synthesis contract so tests can mock the network provider. */
export interface TtsSynthesizer {
  synthesize(
    text: string,
    lang: Lang,
    voice: string,
    rate?: string,
    pitch?: string,
    volume?: string,
  ): Promise<Buffer>;
}

export interface TtsSynthesisInput {
  text: string;
  lang: Lang;
  voice: string;
  rate: string;
  pitch: string;
  volume: string;
}

export class EdgeTtsSynthesizer implements TtsSynthesizer {
  constructor(private readonly timeoutMs: number = TTS_TIMEOUT_MS) {}

  async synthesize(
    text: string,
    lang: Lang,
    voice: string,
    rate: string = VOICE_CONFIGS[lang].rate,
    pitch: string = VOICE_CONFIGS[lang].pitch,
    volume: string = VOICE_CONFIGS[lang].volume,
  ): Promise<Buffer> {
    const tts = new EdgeTTS({
      voice,
      lang: voiceLocale(voice, lang),
      outputFormat: TTS_OUTPUT_FORMAT,
      rate,
      pitch,
      volume,
      timeout: this.timeoutMs,
    });

    const parts: Buffer[] = [];
    for await (const chunk of tts.streamAudio(text)) {
      if (Buffer.isBuffer(chunk)) parts.push(chunk);
    }
    if (parts.length === 0) throw new Error('tts_empty_audio');
    return Buffer.concat(parts);
  }
}

export class TtsValidationError extends Error {
  constructor(
    message: string,
    public readonly status: 400 | 413,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'TtsValidationError';
  }
}

function rateOrThrow(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (!isValidRate(value)) {
    throw new TtsValidationError('rate must be between -15% and +10%', 400, 'invalid_rate');
  }
  return value.trim();
}

function pitchOrThrow(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (!isValidPitch(value)) {
    throw new TtsValidationError(
      'pitch must be between -6Hz and +6Hz or -30% and +30%',
      400,
      'invalid_pitch',
    );
  }
  return value.trim();
}

/** Validate a raw /v1/tts body and resolve its language + allowlisted voice. */
export function validateTtsRequest(body: unknown): TtsSynthesisInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new TtsValidationError('text is required', 400, 'text_required');
  }
  const record = body as Record<string, unknown>;
  const text = typeof record.text === 'string' ? record.text.trim() : '';
  if (!text) {
    throw new TtsValidationError('text is required', 400, 'text_required');
  }
  if (Array.from(text).length > TTS_MAX_TEXT_CHARS) {
    throw new TtsValidationError('text is too long', 413, 'text_too_long');
  }
  if (record.lang !== undefined && !isLang(record.lang)) {
    throw new TtsValidationError('unsupported language', 400, 'invalid_lang');
  }
  const lang = isLang(record.lang) ? record.lang : detectLanguage(text);
  if (record.voice !== undefined && !isValidVoice(record.voice)) {
    throw new TtsValidationError('voice is not allowed', 400, 'invalid_voice');
  }
  const requested = typeof record.voice === 'string' ? record.voice : undefined;
  const rate = rateOrThrow(record.rate);
  const pitch = pitchOrThrow(record.pitch);
  const base: VoiceConfig = VOICE_CONFIGS[lang];
  return {
    text,
    lang,
    voice: resolveVoice(lang, requested),
    rate: rate ?? base.rate,
    pitch: pitch ?? base.pitch,
    volume: base.volume,
  };
}

/** Reason for a synthesis failure that is safe to log: never the raw message. */
export function describeSynthesisError(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (message === 'tts_empty_audio') return 'empty audio';
  if (/time(?:d)?\s?out/i.test(message)) return 'timeout';
  const status = /server response:\s*(\d{3})/i.exec(message)?.[1];
  if (status) return `voice service status ${status}`;
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string' && /^[A-Z_]{3,40}$/.test(code)) return code;
  return 'unknown error';
}

export class TtsService {
  constructor(private readonly synthesizer: TtsSynthesizer = new EdgeTtsSynthesizer()) {}

  async synthesize(input: TtsSynthesisInput): Promise<Buffer> {
    return this.synthesizer.synthesize(
      input.text,
      input.lang,
      input.voice,
      input.rate,
      input.pitch,
      input.volume,
    );
  }
}

interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Simple sliding-window, in-memory per-IP rate limiter. */
export class TtsRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly limit = 30,
    private readonly windowMs = 60_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  check(key: string): RateLimitResult {
    const current = this.now();
    const cutoff = current - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= this.limit) {
      const oldest = recent[0] ?? current;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - current) / 1000));
      this.hits.set(key, recent);
      return { allowed: false, retryAfterSeconds };
    }
    recent.push(current);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
