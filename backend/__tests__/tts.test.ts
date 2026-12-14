import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { createBackendServer } from '../server';
import {
  TtsRateLimiter,
  TtsService,
  TtsValidationError,
  validateTtsRequest,
  type TtsSynthesizer,
} from '../ttsService';

const fakeResponseService = {
  isConfigured: true,
  activeCount: 0,
  handleResponseStream: vi.fn(),
} as any;

const silentSynthesizer: TtsSynthesizer = {
  synthesize: vi.fn(async () => Buffer.from([0xff, 0xf3, 0x44, 0xc4])),
};

async function startServer(options: Parameters<typeof createBackendServer>[1] = {}) {
  const server = createBackendServer(fakeResponseService, options);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { server, base: `http://127.0.0.1:${port}` };
}

function closeServer(server: Server): Promise<void> {
  return new Promise((resolve) => server.close(() => resolve()));
}

let active: Server | null = null;

afterEach(async () => {
  if (active) {
    await closeServer(active);
    active = null;
  }
  vi.restoreAllMocks();
});

describe('TTS request validation', () => {
  it('requires non-empty text', () => {
    expect(() => validateTtsRequest({})).toThrow(TtsValidationError);
    expect(() => validateTtsRequest({ text: '   ' })).toThrow(TtsValidationError);
    expect(() => validateTtsRequest(null)).toThrow(TtsValidationError);
  });

  it('trims text before synthesizing', () => {
    expect(validateTtsRequest({ text: '  hello  ' }).text).toBe('hello');
  });

  it('rejects text over 1500 characters with status 413', () => {
    try {
      validateTtsRequest({ text: 'x'.repeat(1501) });
      throw new Error('expected failure');
    } catch (err) {
      expect(err).toBeInstanceOf(TtsValidationError);
      expect((err as TtsValidationError).status).toBe(413);
      expect((err as TtsValidationError).code).toBe('text_too_long');
    }
  });

  it('rejects unsupported explicit languages', () => {
    expect(() => validateTtsRequest({ text: 'hi', lang: 'fr' })).toThrow(TtsValidationError);
  });

  it('maps each language to its verified female voice', () => {
    expect(validateTtsRequest({ text: 'నమస్కారం', lang: 'te' }).voice).toBe('te-IN-ShrutiNeural');
    expect(validateTtsRequest({ text: 'नमस्ते', lang: 'hi' }).voice).toBe('hi-IN-SwaraNeural');
    expect(validateTtsRequest({ text: 'Hello', lang: 'en' }).voice).toBe('en-US-JennyNeural');
  });

  it('resolves bright defaults for rate and pitch', () => {
    expect(validateTtsRequest({ text: 'Hello', lang: 'en' })).toMatchObject({
      rate: '+10%',
      pitch: '+6%',
    });
    expect(validateTtsRequest({ text: 'नमस्ते', lang: 'hi' })).toMatchObject({
      rate: '+10%',
      pitch: '-1Hz',
    });
    expect(validateTtsRequest({ text: 'నమస్కారం', lang: 'te' })).toMatchObject({
      rate: '+10%',
      pitch: '+3Hz',
    });
    expect(validateTtsRequest({ text: 'Hello', lang: 'en', rate: '+2%', pitch: '-4%' })).toMatchObject({
      rate: '+2%',
      pitch: '-4%',
    });
  });

  it('detects the language when omitted', () => {
    expect(validateTtsRequest({ text: 'నమస్కారం, నేను కైరా.' }).lang).toBe('te');
    expect(validateTtsRequest({ text: 'नमस्ते, मैं कैरा हूँ।' }).lang).toBe('hi');
    expect(validateTtsRequest({ text: 'Hello, I am Kaira.' }).lang).toBe('en');
  });

  it('accepts the UI ranges and rejects values outside them with 400', () => {
    expect(
      validateTtsRequest({ text: 'नमस्ते', lang: 'hi', rate: '-15%', pitch: '+6Hz' }),
    ).toMatchObject({ rate: '-15%', pitch: '+6Hz' });
    for (const body of [
      { text: 'Hello', rate: '+11%' },
      { text: 'Hello', rate: '-16%' },
      { text: 'Hello', rate: '+31%' },
      { text: 'Hello', rate: '10' },
      { text: 'Hello', pitch: '+7Hz' },
      { text: 'Hello', pitch: '--5%' },
    ]) {
      try {
        validateTtsRequest(body);
        throw new Error('expected failure');
      } catch (err) {
        expect(err).toBeInstanceOf(TtsValidationError);
        expect((err as TtsValidationError).status).toBe(400);
      }
    }
  });

  it('rejects voices outside the allowlist with 400', () => {
    expect(() => validateTtsRequest({ text: 'Hello', voice: 'evil' })).toThrow(TtsValidationError);
    expect(validateTtsRequest({ text: 'Hello', voice: 'hi-IN-SwaraNeural' }).voice).toBe(
      'hi-IN-SwaraNeural',
    );
  });
});

describe('TtsService', () => {
  it('delegates to the synthesizer with the resolved voice', async () => {
    const synth = { synthesize: vi.fn(async () => Buffer.from('audio')) };
    const service = new TtsService(synth);
    const input = validateTtsRequest({ text: 'Hello', lang: 'en' });
    const audio = await service.synthesize(input);

    expect(audio.toString()).toBe('audio');
    expect(synth.synthesize).toHaveBeenCalledWith(
      'Hello',
      'en',
      'en-US-JennyNeural',
      '+10%',
      '+6%',
      '+0%',
    );
  });
});

describe('POST /v1/tts', () => {
  it('returns audio/mpeg bytes with no-store', async () => {
    const synth = { synthesize: vi.fn(async () => Buffer.from([1, 2, 3])) };
    const started = await startServer({ tts: new TtsService(synth) });
    active = started.server;

    const res = await fetch(`${started.base}/v1/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello, I am Kaira.' }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('connection')).toBe('keep-alive');
    const bytes = Buffer.from(await res.arrayBuffer());
    expect(Array.from(bytes)).toEqual([1, 2, 3]);
  });

  it('returns 400 for missing text', async () => {
    const started = await startServer({ tts: new TtsService(silentSynthesizer) });
    active = started.server;

    const res = await fetch(`${started.base}/v1/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: '   ' }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: 'text_required' } });
  });

  it('returns 413 for text over 1500 characters', async () => {
    const started = await startServer({ tts: new TtsService(silentSynthesizer) });
    active = started.server;

    const res = await fetch(`${started.base}/v1/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'x'.repeat(1501) }),
    });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: { code: 'text_too_long' } });
  });

  it('returns 400 for prosody outside the allowed range', async () => {
    const started = await startServer({ tts: new TtsService(silentSynthesizer) });
    active = started.server;

    const res = await fetch(`${started.base}/v1/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: 'Hello', rate: '+55%' }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: 'invalid_rate' } });
  });

  it('returns 429 after the per-IP limit and sets Retry-After', async () => {
    const started = await startServer({
      tts: new TtsService(silentSynthesizer),
      ttsRateLimiter: new TtsRateLimiter(2, 60_000),
    });
    active = started.server;

    const send = () =>
      fetch(`${started.base}/v1/tts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: 'Hello' }),
      });

    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    const limited = await send();
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBeTruthy();
    expect(await limited.json()).toEqual({ error: { code: 'rate_limited' } });
  });

  it('returns 502 with no text echoed when synthesis fails', async () => {
    const synth = {
      synthesize: vi.fn(async () => {
        throw new Error('provider down for secret sentence');
      }),
    };
    const started = await startServer({ tts: new TtsService(synth) });
    active = started.server;

    const text = 'A very secret sentence that must not be echoed';
    const res = await fetch(`${started.base}/v1/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    expect(res.status).toBe(502);
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({ error: { code: 'tts_unavailable' } });
    expect(body).not.toContain('secret');
  });

  it('never logs the spoken text', async () => {
    const logs: string[] = [];
    for (const level of ['log', 'error', 'warn', 'info', 'debug'] as const) {
      vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logs.push(args.map(String).join(' '));
      });
    }
    const synth = {
      synthesize: vi.fn(async () => {
        throw new Error('boom');
      }),
    };
    const started = await startServer({ tts: new TtsService(synth) });
    active = started.server;

    const text = 'Do not print this private reply text';
    await fetch(`${started.base}/v1/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });

    expect(logs.join('\n')).not.toContain('private reply');
    expect(logs.join('\n')).not.toContain('Do not print');
  });

  it('keeps /v1/health behavior and reports TTS availability', async () => {
    const started = await startServer({ tts: new TtsService(silentSynthesizer) });
    active = started.server;

    const res = await fetch(`${started.base}/v1/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.configured).toBe(true);
    expect(body.service).toBe('holographic-response-backend');
    expect(body.tts).toEqual({ available: true });
  });
});
