/**
 * STT client (Phase 4).
 *
 * POSTs 16 kHz mono WAV audio to the backend /api/stt endpoint and returns
 * { text, language, candidates, ms }. Never logs the spoken text.
 */

import { STT_API_URL } from '../config';

export type SttWinnerSource = 'auto' | 'en' | 'hi' | 'te';

export interface SttCandidateScore {
  lang: string;
  avgLogprob: number | null;
  text: string;
  source: SttWinnerSource;
}

export interface SttResponse {
  text: string;
  language: 'en' | 'hi' | 'te';
  rawLanguage: string | null;
  retried: boolean;
  candidates: SttCandidateScore[];
  englishRatio: number | null;
  winnerSource: SttWinnerSource;
  scoreGap: number | null;
  clientRetried: boolean;
  ms: number;
}

export interface SttError {
  status: number;
  body: string;
  code: string | null;
  message: string;
  clientRetried?: boolean;
}

function isRetryableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const sttErr = err as Partial<SttError>;
  return sttErr.status === 408
    || sttErr.status === 0
    || sttErr.code === 'timeout'
    || sttErr.code === 'network_error';
}

export class SttClient {
  private apiUrl: string;

  constructor(apiUrl?: string) {
    this.apiUrl = apiUrl ?? STT_API_URL;
  }

  isConfigured(): boolean {
    // Cannot know from frontend; the backend reports 503 when not configured.
    return true;
  }

  async transcribe(wav: Uint8Array): Promise<SttResponse> {
    try {
      return await this.attempt(wav, false);
    } catch (err) {
      if (!isRetryableError(err)) throw err;
      const firstStatus = (err as Partial<SttError>).status ?? 'n/a';
      console.warn(`[KAIRA voice] STT first attempt failed (status=${firstStatus}); retrying once`);
      try {
        return await this.attempt(wav, true);
      } catch (retryErr) {
        if (retryErr && typeof retryErr === 'object') {
          (retryErr as SttError).clientRetried = true;
        }
        throw retryErr;
      }
    }
  }

  private async attempt(wav: Uint8Array, clientRetried: boolean): Promise<SttResponse> {
    const startMs = Date.now();

    const form = new FormData();
    const blob = new Blob([wav], { type: 'audio/wav' });
    form.append('file', blob, 'audio.wav');
    form.append('model', 'whisper-large-v3');
    form.append('response_format', 'verbose_json');
    form.append('temperature', '0');

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25000);

      const response = await fetch(this.apiUrl, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const ms = Date.now() - startMs;

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        let code: string | null = null;
        try {
          code = (JSON.parse(body) as { error?: { code?: string } })?.error?.code ?? null;
        } catch {
          code = null;
        }
        console.error(`[KAIRA voice] STT error status ${response.status} code=${code ?? 'none'} after ${ms}ms: ${body}`);
        throw {
          status: response.status,
          body,
          code,
          message: `STT error ${response.status}`,
        } as SttError;
      }

      const data = await response.json() as {
        text?: string;
        language?: string;
        rawLanguage?: string | null;
        retried?: boolean;
        candidates?: Array<{ lang?: string; avgLogprob?: number | null; text?: string; source?: string }>;
        englishRatio?: number | null;
        winnerSource?: string;
        scoreGap?: number | null;
      };

      const finalLanguage: 'en' | 'hi' | 'te' =
        data.language === 'hi' || data.language === 'te' || data.language === 'en'
          ? data.language
          : 'en';

      const result: SttResponse = {
        text: (data.text ?? '').trim(),
        language: finalLanguage,
        rawLanguage: data.rawLanguage ?? null,
        retried: data.retried === true,
        candidates: Array.isArray(data.candidates)
          ? data.candidates.map((candidate) => ({
              lang: typeof candidate.lang === 'string' ? candidate.lang : '?',
              avgLogprob: typeof candidate.avgLogprob === 'number' && Number.isFinite(candidate.avgLogprob) ? candidate.avgLogprob : null,
              text: typeof candidate.text === 'string' ? candidate.text : '',
              source: candidate.source === 'auto' || candidate.source === 'en' || candidate.source === 'hi' || candidate.source === 'te'
                ? candidate.source
                : 'auto',
            }))
          : [],
        englishRatio: typeof data.englishRatio === 'number' && Number.isFinite(data.englishRatio) ? data.englishRatio : null,
        winnerSource: data.winnerSource === 'auto' || data.winnerSource === 'en' || data.winnerSource === 'hi' || data.winnerSource === 'te'
          ? data.winnerSource
          : 'auto',
        scoreGap: typeof data.scoreGap === 'number' && Number.isFinite(data.scoreGap) ? data.scoreGap : null,
        clientRetried,
        ms,
      };

      console.log(`[KAIRA voice] STT OK in ${ms}ms: raw=${result.rawLanguage ?? 'null'} final=${result.language} retried=${result.retried} candidates=${result.candidates.length} source=${result.winnerSource} gap=${result.scoreGap === null ? 'n/a' : result.scoreGap.toFixed(3)} enWords=${result.englishRatio === null ? 'n/a' : result.englishRatio.toFixed(2)} clientRetry=${clientRetried}`);
      return result;
    } catch (err) {
      const ms = Date.now() - startMs;
      if (err && typeof err === 'object' && 'status' in err) {
        throw err;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        console.error(`[KAIRA voice] STT timeout after ${ms}ms`);
        throw {
          status: 408,
          body: '',
          code: 'timeout',
          message: 'STT timeout',
        } as SttError;
      }
      const detail = err instanceof Error ? err.message : 'unknown error';
      console.error(`[KAIRA voice] STT network error after ${ms}ms: ${detail}`);
      throw {
        status: 0,
        body: detail,
        code: 'network_error',
        message: 'STT network error',
      } as SttError;
    }
  }
}

export const sttClient = new SttClient();
