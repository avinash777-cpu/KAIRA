import { describe, it, expect, vi, afterEach } from 'vitest';
import { SttService } from '../sttService';

// These tests exercise the multi-language retry, which is off by default to save quota.
process.env.STT_RETRY_LANGS = 'en,hi,te';

interface PassMock {
  language: string;
  text: string;
  logprob: number;
}

function languageFromBody(body: unknown): string | null {
  const text = Buffer.isBuffer(body) ? body.toString('utf8') : String(body);
  const match = text.match(/name="language"\r\n\r\n([^\r\n]+)/);
  return match ? match[1].trim() : null;
}

function mockFetch(responder: (language: string | null) => PassMock) {
  const calls: Array<string | null> = [];
  const fetchMock = vi.fn(async (_url: string, init?: { body?: unknown }) => {
    const language = languageFromBody(init?.body);
    calls.push(language);
    const pass = responder(language);
    return new Response(JSON.stringify({
      text: pass.text,
      language: pass.language,
      segments: [{ avg_logprob: pass.logprob }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

function service(): SttService {
  return new SttService({
    apiKey: 'test-key',
    apiUrl: 'http://stt.test/transcribe',
    timeoutMs: 5_000,
  });
}

const HINDI_TEXT = 'आज मौसम कैसा है';
const TELUGU_TEXT = 'ఈరోజు వాతావరణం ఎలా ఉంది';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SttService auto-language prior', () => {
  it('keeps the auto-detected Hindi winner when another language scores slightly higher', async () => {
    mockFetch((language) => {
      if (language === null) return { language: 'hi', text: HINDI_TEXT, logprob: -0.2 };
      if (language === 'hi') return { language: 'hi', text: HINDI_TEXT, logprob: -0.3 };
      if (language === 'te') return { language: 'te', text: TELUGU_TEXT, logprob: 0.0 };
      return { language: 'en', text: 'aaj mausam kaisa hai', logprob: -0.6 };
    });

    const result = await service().transcribe(Buffer.from('audio'), 'audio/wav');

    expect(result.language).toBe('hi');
    expect(result.text).toBe(HINDI_TEXT);
    expect(result.winnerSource).toBe('hi');
    expect(result.retried).toBe(true);
    expect(result.candidates[0]).toMatchObject({ lang: 'hi', source: 'auto', text: HINDI_TEXT });
    expect(result.scoreGap).not.toBeNull();
    expect(result.scoreGap as number).toBeLessThan(0);
  });

  it('lets another script-matching language win when it beats the prior by more than the gap', async () => {
    mockFetch((language) => {
      if (language === null) return { language: 'hi', text: HINDI_TEXT, logprob: -0.2 };
      if (language === 'hi') return { language: 'hi', text: HINDI_TEXT, logprob: -0.9 };
      if (language === 'te') return { language: 'te', text: TELUGU_TEXT, logprob: -0.2 };
      return { language: 'en', text: 'aaj mausam kaisa hai', logprob: -1.0 };
    });

    const result = await service().transcribe(Buffer.from('audio'), 'audio/wav');

    expect(result.language).toBe('te');
    expect(result.text).toBe(TELUGU_TEXT);
    expect(result.winnerSource).toBe('te');
  });

  it('applies the stricter English guard while the auto pass hears Hindi/Telugu', async () => {
    mockFetch((language) => {
      if (language === null) return { language: 'hi', text: HINDI_TEXT, logprob: -0.2 };
      // Forced Hindi comes back empty, so the prior cannot apply.
      if (language === 'hi') return { language: 'hi', text: '', logprob: -0.1 };
      if (language === 'te') return { language: 'te', text: TELUGU_TEXT, logprob: -0.3 };
      return { language: 'en', text: 'please tell me the weather today', logprob: -0.42 };
    });

    const result = await service().transcribe(Buffer.from('audio'), 'audio/wav');

    expect(result.language).toBe('te');
    expect(result.winnerSource).toBe('te');
  });
});

describe('SttService English fast path', () => {
  it('accepts clearly English speech on the first pass without extra requests', async () => {
    const { calls } = mockFetch((language) => {
      if (language === null) {
        return { language: 'en', text: 'what is the weather today', logprob: -0.1 };
      }
      throw new Error(`unexpected forced pass for ${language}`);
    });

    const result = await service().transcribe(Buffer.from('audio'), 'audio/wav');

    expect(calls).toEqual([null]);
    expect(result.language).toBe('en');
    expect(result.text).toBe('what is the weather today');
    expect(result.retried).toBe(false);
    expect(result.winnerSource).toBe('en');
    expect(result.scoreGap).toBeNull();
  });
});
