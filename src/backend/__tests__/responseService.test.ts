import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import {
  ResponseService,
  ExternalAssistantProvider,
  AssistantError,
  REPLY_MODEL_DEFAULT,
  REPLY_MODEL_INDIC,
  buildKairaSystemPrompt,
  isRomanizedIndicInput,
  isValidReplyForLanguage,
  resolveReplyLanguage,
} from '../responseService';
import { ValidationError } from '../responseService';
import type { ResponseRequest } from '../types';

// Captures SSE frames written to a mock response.
function captureStream() {
  const frames: string[] = [];
  const socket = { closed: false, once: (_: string, cb: () => void) => {}, removeListener: vi.fn(), on: vi.fn() };
  const res: any = {
    writeHead: vi.fn(),
    flushHeaders: vi.fn(),
    write: vi.fn((chunk: string) => { frames.push(chunk); return true; }),
    end: vi.fn(),
    socket,
  };
  return { res, frames };
}

function streamingResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<string>({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
      }
      controller.enqueue('data: [DONE]\n\n');
      controller.close();
    },
  });
  // Convert string stream to bytes.
  const byteStream = new ReadableStream<Uint8Array>({
    start(controller) {
      const reader = stream.getReader();
      function pump() {
        return reader.read().then(({ done, value }) => {
          if (done) { controller.close(); return; }
          controller.enqueue(encoder.encode(value));
          return pump();
        });
      }
      pump();
    },
  });
  return new Response(byteStream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

function streamingResponseWithFinish(chunks: Array<{ content: string; finishReason?: string }>): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<string>({
    start(controller) {
      for (const c of chunks) {
        const payload: any = { choices: [{ delta: { content: c.content } }] };
        if (c.finishReason !== undefined) {
          payload.choices[0].finish_reason = c.finishReason;
        }
        controller.enqueue(`data: ${JSON.stringify(payload)}\n\n`);
      }
      controller.enqueue('data: [DONE]\n\n');
      controller.close();
    },
  });
  const byteStream = new ReadableStream<Uint8Array>({
    start(controller) {
      const reader = stream.getReader();
      function pump() {
        return reader.read().then(({ done, value }) => {
          if (done) { controller.close(); return; }
          controller.enqueue(encoder.encode(value));
          return pump();
        });
      }
      pump();
    },
  });
  return new Response(byteStream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ResponseService validation', () => {
  it('rejects an empty message', () => {
    const svc = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });
    expect(() => svc.validateRequest({ message: '' } as any)).toThrow(ValidationError);
    expect(() => svc.validateRequest({ message: '   ' } as any)).toThrow(ValidationError);
  });

  it('rejects missing message', () => {
    const svc = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });
    expect(() => svc.validateRequest({} as any)).toThrow(ValidationError);
  });

  it('accepts a valid request', () => {
    const svc = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });
    expect(() => svc.validateRequest({ message: 'hello', stream: true })).not.toThrow();
  });
});

describe('ResponseService not configured (missing API key)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('emits a not_configured error and never fabricates text', async () => {
    // A real key in .env or the shell must not leak into this test.
    vi.stubEnv('NVIDIA_API_KEY', '');
    vi.stubEnv('ASSISTANT_API_KEY', '');
    const svc = new ResponseService({ assistantApiBase: 'http://x' }); // no assistantApiKey
    expect(svc.isConfigured).toBe(false);

    const { res, frames } = captureStream();
    await svc.handleResponseStream(res, { message: 'what is 2+2?' });

    const payloads = frames.map((f) => {
      const [, dataLine] = f.split('\n');
      return JSON.parse(dataLine!.replace(/^data: /, ''));
    });
    const types = payloads.map((p) => p.type);
    expect(types).toContain('response_started');
    expect(types).toContain('response_error');
    expect(types).not.toContain('response_chunk');
    expect(types).not.toContain('response_completed');

    const err = payloads.find((p) => p.type === 'response_error');
    expect(err.code).toBe('not_configured');
    expect(err.message).toContain('API key');
    // No response text was fabricated.
    const completed = payloads.find((p) => p.type === 'response_completed');
    expect(completed).toBeUndefined();
  });
});

describe('ExternalAssistantProvider NVIDIA integration', () => {
  it('throws missing_key error when no API key provided', async () => {
    const provider = new ExternalAssistantProvider('https://api.example.com/v1', undefined, 'model', 5000);
    await expect(provider.complete('hello', { signal: new AbortController().signal, onChunk: () => {} }))
      .rejects.toThrow(AssistantError);
    try {
      await provider.complete('hello', { signal: new AbortController().signal, onChunk: () => {} });
    } catch (err) {
      expect(err).toBeInstanceOf(AssistantError);
      expect((err as AssistantError).code).toBe('missing_key');
      expect((err as AssistantError).status).toBe(401);
    }
  });

  it('streams chunks correctly with NVIDIA SSE format and finish_reason', async () => {
    const fetched = vi.fn(() => Promise.resolve(streamingResponseWithFinish([
      { content: 'Hel' },
      { content: 'lo ' },
      { content: 'world', finishReason: 'stop' },
    ])));
    vi.stubGlobal('fetch', fetched);

    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'test-key', 'test-model', 5000);
    const chunks: string[] = [];
    const result = await provider.complete('say hi', {
      signal: new AbortController().signal,
      onChunk: (c) => chunks.push(c),
    });

    expect(fetched).toHaveBeenCalledTimes(1);
    const init = (fetched as any).mock.calls[0][1] as { body: string };
    const body = JSON.parse(init.body);
    expect(body.model).toBe('test-model');
    expect(body.messages.filter((m: { role: string }) => m.role === 'system')).toHaveLength(1);
    const system = body.messages[0].content as string;
    expect(body.messages[0].role).toBe('system');
    expect(system).toContain('You are KAIRA');
    expect(system).toContain('female personal AI desktop assistant');
    expect(system).toContain('Never say you are Nemotron, NVIDIA, or any underlying model');
    expect(system).toContain('if asked about the underlying technology, say you are KAIRA');
    expect(system).toMatch(/English, Hindi or Telugu/);
    expect(system).toContain('SPOKEN STYLE');
    expect(system).toContain('short sentences, everyday words');
    expect(system).toContain('Never rely on Markdown, tables, emoji, URLs or code blocks');
    expect(system).not.toContain('test-model');
    expect(body.messages[1]).toEqual({ role: 'user', content: 'say hi' });
    expect(body.stream).toBe(true);

    expect(chunks).toEqual(['Hel', 'lo ', 'world']);
    expect(result).toBe('Hello world');
  });

  it('keeps the authoritative KAIRA identity prompt on every request', async () => {
    const fetched = vi.fn(() => Promise.resolve(streamingResponseWithFinish([
      { content: 'I am KAIRA.', finishReason: 'stop' },
    ])));
    vi.stubGlobal('fetch', fetched);

    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'test-key', 'test-model', 5000);
    await provider.complete('who are you?', {
      signal: new AbortController().signal,
      onChunk: () => {},
    });

    const init = (fetched as any).mock.calls[0][1] as { body: string };
    const body = JSON.parse(init.body);
    const systemMessages = body.messages.filter((m: { role: string }) => m.role === 'system');
    expect(systemMessages).toHaveLength(1);
    expect(systemMessages[0].content).toContain('KAIRA');
    expect(systemMessages[0].content).toContain('Never say you are Nemotron, NVIDIA');
    expect(systemMessages[0].content).not.toContain('test-model');
    expect(body.messages.at(-1)).toEqual({ role: 'user', content: 'who are you?' });
  });

  it('handles auth_error (401) without retry', async () => {
    const fetched = vi.fn(() => Promise.resolve(errorResponse(401, 'Unauthorized')));
    vi.stubGlobal('fetch', fetched);

    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'bad-key', 'model', 5000, 3, 10);
    let err: AssistantError | null = null;
    try {
      await provider.complete('hello', { signal: new AbortController().signal, onChunk: () => {} });
    } catch (e) {
      err = e as AssistantError;
    }
    expect(err).toBeInstanceOf(AssistantError);
    expect(err!.code).toBe('auth_error');
    expect(err!.status).toBe(401);
    // No retry for auth errors
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it('retries on rate_limited (429) before first chunk', async () => {
    let callCount = 0;
    const fetched = vi.fn(() => {
      callCount++;
      if (callCount === 1) return Promise.resolve(errorResponse(429, 'Rate limited'));
      return Promise.resolve(streamingResponse(['ok']));
    });
    vi.stubGlobal('fetch', fetched);

    // Use very short backoff for fast test
    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'key', 'model', 5000, 3, 1);
    const chunks: string[] = [];
    const result = await provider.complete('hello', {
      signal: new AbortController().signal,
      onChunk: (c) => chunks.push(c),
    });

    expect(callCount).toBe(2);
    expect(chunks).toEqual(['ok']);
    expect(result).toBe('ok');
  });

  it('retries on server_error (500) before first chunk', async () => {
    let callCount = 0;
    const fetched = vi.fn(() => {
      callCount++;
      if (callCount <= 2) return Promise.resolve(errorResponse(500, 'Internal server error'));
      return Promise.resolve(streamingResponse(['recovered']));
    });
    vi.stubGlobal('fetch', fetched);

    // Use very short backoff for fast test
    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'key', 'model', 5000, 3, 1);
    const chunks: string[] = [];
    const result = await provider.complete('hello', {
      signal: new AbortController().signal,
      onChunk: (c) => chunks.push(c),
    });

    expect(callCount).toBe(3);
    expect(chunks).toEqual(['recovered']);
    expect(result).toBe('recovered');
  });

  it('does not retry after first chunk is delivered', async () => {
    let callCount = 0;
    const fetched = vi.fn(() => {
      callCount++;
      if (callCount === 1) {
        return Promise.resolve(streamingResponseWithFinish([
          { content: 'first' },
          { content: 'chunk' },
        ]));
      }
      return Promise.resolve(streamingResponse(['never']));
    });
    vi.stubGlobal('fetch', fetched);

    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'key', 'model', 5000, 3, 10);
    const chunks: string[] = [];
    const result = await provider.complete('hello', {
      signal: new AbortController().signal,
      onChunk: (c) => chunks.push(c),
    });

    expect(callCount).toBe(1);
    expect(chunks.join('')).toBe('firstchunk');
    expect(result).toBe('firstchunk');
  });

  it('handles timeout with retry before first chunk', async () => {
    let callCount = 0;
    const fetched = vi.fn(() => {
      callCount++;
      if (callCount === 1) {
        // Simulate timeout by rejecting with AbortError
        const err = new DOMException('Timeout', 'AbortError');
        return Promise.reject(err);
      }
      return Promise.resolve(streamingResponse(['after timeout']));
    });
    vi.stubGlobal('fetch', fetched);

    // Use very short timeout and backoff for fast test
    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'key', 'model', 10, 2, 1);
    const chunks: string[] = [];
    const result = await provider.complete('hello', {
      signal: new AbortController().signal,
      onChunk: (c) => chunks.push(c),
    });

    expect(callCount).toBe(2);
    expect(chunks).toEqual(['after timeout']);
    expect(result).toBe('after timeout');
  });

  it('respects client cancellation', async () => {
    const controller = new AbortController();
    let fetchReject: (reason: Error) => void;
    const fetchPromise = new Promise<Response>((_, reject) => {
      fetchReject = reject;
    });
    const fetched = vi.fn(() => fetchPromise);
    vi.stubGlobal('fetch', fetched);

    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'key', 'model', 5000);
    const chunks: string[] = [];

    const promise = provider.complete('slow', {
      signal: controller.signal,
      onChunk: (c) => chunks.push(c),
    });

    // Cancel immediately - this should cause fetch to reject with AbortError
    controller.abort();
    // Simulate fetch being aborted
    fetchReject!(new DOMException('Aborted', 'AbortError'));

    await expect(promise).rejects.toThrow(AssistantError);
    let err: AssistantError | null = null;
    try {
      await promise;
    } catch (e) {
      err = e as AssistantError;
    }
    expect(err).toBeInstanceOf(AssistantError);
    expect(err!.code).toBe('cancelled');
    expect(chunks).toEqual([]);
  });

  it('skips malformed SSE lines', async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<string>({
      start(controller) {
        controller.enqueue('data: not valid json\n\n');
        controller.enqueue(`data: ${JSON.stringify({ choices: [{ delta: { content: 'valid' } }] })}\n\n`);
        controller.enqueue('data: [DONE]\n\n');
        controller.close();
      },
    });
    const byteStream = new ReadableStream<Uint8Array>({
      start(controller) {
        const reader = stream.getReader();
        function pump() {
          return reader.read().then(({ done, value }) => {
            if (done) { controller.close(); return; }
            controller.enqueue(encoder.encode(value));
            return pump();
          });
        }
        pump();
      },
    });
    const fetched = vi.fn(() => Promise.resolve(new Response(byteStream, { status: 200 })));
    vi.stubGlobal('fetch', fetched);

    const provider = new ExternalAssistantProvider('https://api.example.com/v1', 'key', 'model', 5000);
    const chunks: string[] = [];
    const result = await provider.complete('hello', {
      signal: new AbortController().signal,
      onChunk: (c) => chunks.push(c),
    });

    expect(chunks).toEqual(['valid']);
    expect(result).toBe('valid');
  });
});

describe('ResponseService streaming with NVIDIA provider', () => {
  it('emits ordered start → chunks → completed with real provider content', async () => {
    const fetched = vi.fn(() => Promise.resolve(streamingResponse(['Hel', 'lo ', 'world'])));
    vi.stubGlobal('fetch', fetched);

    const svc = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });
    expect(svc.isConfigured).toBe(true);

    const { res, frames } = captureStream();
    await svc.handleResponseStream(res, { message: 'say hi', stream: true });

    expect(fetched).toHaveBeenCalledTimes(1);
    const init = (fetched as any).mock.calls[0][1] as { body: string };
    const body = JSON.parse(init.body);
    expect(body.messages[0].role).toBe('system');
    expect(body.messages[0].content).toContain('You are KAIRA');
    expect(body.messages[1]).toEqual({ role: 'user', content: 'say hi' });

    const payloads = frames.map((f) => {
      const [, dataLine] = f.split('\n');
      return JSON.parse(dataLine!.replace(/^data: /, ''));
    });
    const types = payloads.map((p) => p.type);
    expect(types[0]).toBe('response_started');
    expect(types[types.length - 1]).toBe('response_completed');

    const chunks = payloads.filter((p) => p.type === 'response_chunk');
    expect(chunks.map((c) => c.delta).join('')).toBe('Hello world');
    const last = chunks[chunks.length - 1];
    expect(last.cumulative).toBe('Hello world');

    const completed = payloads.find((p) => p.type === 'response_completed');
    expect(completed.text).toBe('Hello world');
    expect(completed.taskId).toBeNull();
  });

  it('respects cancellation and emits response_cancelled', async () => {
    let release: (() => void) | null = null;
    const fetched = vi.fn(() => new Promise<Response>((resolve) => {
      release = () => resolve(streamingResponse(['never', ' arrives']));
    }));
    vi.stubGlobal('fetch', fetched);

    const svc = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });
    const { res, frames } = captureStream();

    const promise = svc.handleResponseStream(res, { message: 'slow', stream: true });

    while (frames.length === 0) await new Promise((r) => setTimeout(r, 5));

    const started = JSON.parse(frames[0].split('\n')[1]!.replace(/^data: /, ''));
    const responseId = started.responseId;

    const cancelled = svc.cancelResponse(responseId, 'client');
    expect(cancelled).toBe(true);

    await release!();
    await promise;

    const payloads = frames.map((f) => {
      const [, dataLine] = f.split('\n');
      return JSON.parse(dataLine!.replace(/^data: /, ''));
    });
    expect(payloads.map((p) => p.type)).toContain('response_cancelled');
    expect(payloads.map((p) => p.type)).not.toContain('response_completed');
    expect(payloads.filter((p) => p.type === 'response_chunk').length).toBe(0);
  });

  it('includes a genuine task id without fabricating success', async () => {
    const fetched = vi.fn(() => Promise.resolve(streamingResponse(['done'])));
    vi.stubGlobal('fetch', fetched);

    const svc = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });
    const { res, frames } = captureStream();
    await svc.handleResponseStream(res, { message: 'run task', taskId: 't1', taskKind: 'file-search', stream: true });

    const payloads = frames.map((f) => {
      const [, dataLine] = f.split('\n');
      return JSON.parse(dataLine!.replace(/^data: /, ''));
    });
    const started = payloads.find((p) => p.type === 'task_started');
    expect(started).toBeDefined();
    expect(started.taskId).toBe('t1');
    expect(started.taskKind).toBe('file-search');

    expect(payloads.map((p) => p.type)).not.toContain('task_succeeded');
  });

  it('emits auth_error when provider returns 401', async () => {
    const fetched = vi.fn(() => Promise.resolve(errorResponse(401, 'Invalid API key')));
    vi.stubGlobal('fetch', fetched);

    const svc = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'bad-key' });
    const { res, frames } = captureStream();
    await svc.handleResponseStream(res, { message: 'hello' });

    const payloads = frames.map((f) => {
      const [, dataLine] = f.split('\n');
      return JSON.parse(dataLine!.replace(/^data: /, ''));
    });
    const error = payloads.find((p) => p.type === 'response_error');
    expect(error).toBeDefined();
    expect(error.code).toBe('auth_error');
    expect(payloads.map((p) => p.type)).not.toContain('response_completed');
  });

  it('retries on 429 and succeeds on second attempt', async () => {
    let callCount = 0;
    const fetched = vi.fn(() => {
      callCount++;
      if (callCount === 1) return Promise.resolve(errorResponse(429, 'Rate limited'));
      return Promise.resolve(streamingResponse(['ok']));
    });
    vi.stubGlobal('fetch', fetched);

    const svc = new ResponseService({
      assistantApiBase: 'http://x',
      assistantApiKey: 'key',
      assistantModel: 'retry-model',
      requestTimeoutMs: 5000,
    });
    const { res, frames } = captureStream();
    await svc.handleResponseStream(res, { message: 'hello' });

    expect(callCount).toBe(2);
    for (const call of (fetched as any).mock.calls) {
      const body = JSON.parse(call[1].body);
      const systemMessages = body.messages.filter((m: { role: string }) => m.role === 'system');
      expect(systemMessages).toHaveLength(1);
      expect(systemMessages[0].content).toContain('You are KAIRA');
      expect(systemMessages[0].content).not.toContain('retry-model');
    }
    const payloads = frames.map((f) => {
      const [, dataLine] = f.split('\n');
      return JSON.parse(dataLine!.replace(/^data: /, ''));
    });
    const completed = payloads.find((p) => p.type === 'response_completed');
    expect(completed).toBeDefined();
    expect(completed.text).toBe('ok');
  });
});
describe('reply language routing', () => {
  it('uses the Bolt model for Hindi and Telugu replies', () => {
    expect(REPLY_MODEL_DEFAULT).not.toBe(REPLY_MODEL_INDIC);
    expect(REPLY_MODEL_INDIC).toBe('nvidia/nemotron-3.5-bolt-e4b');
  });

  it('resolves romanized Telugu even when the client sent English', () => {
    expect(
      resolveReplyLanguage('Solar system gurunchi neeku telisina facts cheappu.', 'en'),
    ).toBe('te');
    expect(resolveReplyLanguage('mujhe kuch kaam batao', 'en')).toBe('hi');
    expect(isRomanizedIndicInput('Solar system gurunchi neeku telisina facts cheappu.')).toBe(true);
  });

  it('keeps English for plain English input', () => {
    expect(resolveReplyLanguage('what time is it', 'en')).toBe('en');
  });

  it('accepts only the expected native script', () => {
    expect(isValidReplyForLanguage('సౌర వ్యవస్థలో ఎనిమిది గ్రహాలు ఉన్నాయి.', 'te')).toBe(true);
    expect(isValidReplyForLanguage('సౌర వ్యవస్థ 8 గ్రహాలు, 7:21!', 'te')).toBe(true);
    expect(isValidReplyForLanguage('सूर्य के आठ ग्रह हैं।', 'hi')).toBe(true);
    expect(isValidReplyForLanguage('సౌర వ్యవస్థలో नमस्ते గ్రహాలు', 'te')).toBe(false);
    expect(isValidReplyForLanguage('Solar system has eight planets', 'te')).toBe(false);
    expect(isValidReplyForLanguage('Solar system has eight planets', 'hi')).toBe(false);
    expect(isValidReplyForLanguage('', 'te')).toBe(false);
    expect(isValidReplyForLanguage('Telugu is great', 'en')).toBe(true);
  });

  it('tells the model the romanized input language and forbids romanized replies', () => {
    const context = { timezone: 'Asia/Kolkata', locale: 'en-IN', nowIso: new Date().toISOString() };
    const teluguPrompt = buildKairaSystemPrompt(
      { ...context, detectedLanguage: 'te' },
      { romanizedInput: true },
    );
    expect(teluguPrompt).toContain('The user message is typed in English letters (romanized).');
    expect(teluguPrompt).toContain('Never reply in romanized Telugu or English letters.');
    const hindiPrompt = buildKairaSystemPrompt(
      { ...context, detectedLanguage: 'hi' },
      { romanizedInput: true },
    );
    expect(hindiPrompt).toContain('Never reply in romanized Hindi or English letters.');
  });
});
