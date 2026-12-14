import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ConversationMemory,
  MEMORY_IDLE_MS,
  MEMORY_MAX_CHARS,
  MEMORY_MAX_TURNS,
} from '../conversationMemory';
import { ResponseService } from '../responseService';

describe('ConversationMemory', () => {
  it('returns earlier turns in order', () => {
    const memory = new ConversationMemory();
    memory.add('first', 'one');
    memory.add('second', 'two');
    expect(memory.history().map((m) => `${m.role}:${m.content}`))
      .toEqual(['user:first', 'assistant:one', 'user:second', 'assistant:two']);
  });

  it('ignores a turn without a reply', () => {
    const memory = new ConversationMemory();
    memory.add('hello', '   ');
    expect(memory.history()).toEqual([]);
  });

  it('keeps only the most recent turns', () => {
    const memory = new ConversationMemory();
    for (let i = 0; i < MEMORY_MAX_TURNS + 3; i += 1) memory.add(`q${i}`, `a${i}`);
    expect(memory.history()).toHaveLength(MEMORY_MAX_TURNS * 2);
    expect(memory.history()[0].content).toBe('q3');
  });

  it('limits the total size', () => {
    const memory = new ConversationMemory();
    for (let i = 0; i < 6; i += 1) memory.add(`q${i}`, 'x'.repeat(5000));
    const size = memory.history().reduce((sum, m) => sum + m.content.length, 0);
    expect(size).toBeLessThanOrEqual(MEMORY_MAX_CHARS);
    expect(memory.history().slice(-2)[0]?.content).toBe('q5');
  });

  it('forgets after a long quiet period', () => {
    let time = 0;
    const memory = new ConversationMemory(() => time);
    memory.add('q', 'a');
    time = MEMORY_IDLE_MS + 1;
    expect(memory.history()).toEqual([]);
  });
});

describe('ResponseService conversation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const reply = (text: string) => new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`,
  );
  const stream = () => ({
    writeHead: vi.fn(),
    write: vi.fn(() => true),
    end: vi.fn(),
    socket: { once: vi.fn(), removeListener: vi.fn() },
  }) as any;

  it('sends the earlier exchange with a follow-up', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(reply('Mercury is first. Venus is second.'))
      .mockResolvedValueOnce(reply('Venus is very hot.'));
    vi.stubGlobal('fetch', fetchMock);
    const service = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });

    await service.handleResponseStream(stream(), { message: 'name two planets' });
    await service.handleResponseStream(stream(), { message: 'explain the second one' });

    const sent = JSON.parse(fetchMock.mock.calls[1][1].body).messages;
    expect(sent.map((m: { role: string }) => m.role))
      .toEqual(['system', 'user', 'assistant', 'user']);
    expect(sent[2].content).toBe('Mercury is first. Venus is second.');
    expect(sent[3].content).toBe('explain the second one');
  });

  it('keeps the part already given when an answer is interrupted', async () => {
    const encoder = new TextEncoder();
    let close: () => void = () => {};
    const fetchMock = vi.fn()
      .mockImplementationOnce(async () => new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(
            `data: ${JSON.stringify({ choices: [{ delta: { content: 'Partial answer.' } }] })}\n\n`,
          ));
          setTimeout(() => {
            close();
            controller.close();
          }, 20);
        },
      })))
      .mockResolvedValueOnce(reply('Continuing.'));
    vi.stubGlobal('fetch', fetchMock);
    const service = new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'key' });
    const res = stream();
    res.socket.once = vi.fn((event: string, handler: () => void) => {
      if (event === 'close') close = handler;
    });

    await service.handleResponseStream(res, { message: 'tell me a story' });
    await service.handleResponseStream(stream(), { message: 'go on' });

    const sent = JSON.parse(fetchMock.mock.calls[1][1].body).messages;
    expect(sent[2]).toEqual({ role: 'assistant', content: 'Partial answer.' });
  });
});
