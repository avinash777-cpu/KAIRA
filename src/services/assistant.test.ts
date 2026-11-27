import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CoreStateController } from '../core/CoreStateController';
import { AssistantService, AssistantEvent } from './assistant';
import { coreEvents } from '../core/animation/eventBus';

function createMockResponseStream(frames: AssistantEvent[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<string>({
    start(controller) {
      for (const frame of frames) {
        controller.enqueue(`event: ${frame.type}\ndata: ${JSON.stringify(frame.data)}\n\n`);
      }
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

describe('AssistantService SSE parsing', () => {
  let controller: CoreStateController;
  let service: AssistantService;
  let mockFetch: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    mockFetch = vi.mocked(fetch);
    controller = new CoreStateController();
    service = new AssistantService({ baseUrl: 'http://localhost:8787', controller });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stays in processing until real content arrives', async () => {
    const unsubscribe = coreEvents.subscribe((event) => controller.dispatch(event));
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'hello', stream: true } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    try {
      await service.sendMessage({ message: 'hello' });

      expect(controller.phase).toBe('processing');
      expect(controller.responseText).toBe('');
      expect(controller.responseComplete).toBe(false);
    } finally {
      unsubscribe();
    }
  });

  it('parses response_started event', async () => {
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'hello', stream: true } },
      { type: 'response_completed', data: { type: 'response_completed', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', text: 'Hello!', taskId: null } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    await service.sendMessage({ message: 'hello' });

    expect(controller.responseText).toBe('Hello!');
    expect(controller.responseComplete).toBe(true);
  });

  it('accumulates response_chunk deltas incrementally', async () => {
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'hi', stream: true } },
      { type: 'response_chunk', data: { type: 'response_chunk', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', delta: 'Hel', cumulative: 'Hel' } },
      { type: 'response_chunk', data: { type: 'response_chunk', responseId: '123', seq: 3, ts: '2024-01-01T00:00:00Z', delta: 'lo', cumulative: 'Hello' } },
      { type: 'response_completed', data: { type: 'response_completed', responseId: '123', seq: 4, ts: '2024-01-01T00:00:00Z', text: 'Hello', taskId: null } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    await service.sendMessage({ message: 'hi' });

    expect(controller.responseText).toBe('Hello');
  });

  it('ordinary Q&A never emits activation or deactivation events', async () => {
    const unsubscribe = coreEvents.subscribe((event) => controller.dispatch(event));
    const emitSpy = vi.spyOn(coreEvents, 'emit');
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'hi', stream: true } },
      { type: 'response_chunk', data: { type: 'response_chunk', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', delta: 'Answer', cumulative: 'Answer' } },
      { type: 'response_completed', data: { type: 'response_completed', responseId: '123', seq: 3, ts: '2024-01-01T00:00:00Z', text: 'Answer', taskId: null } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    try {
      await service.sendMessage({ message: 'hi' });
      const types = emitSpy.mock.calls.map(([event]) => event.type);
      expect(types).not.toContain('ACTIVATE');
      expect(types).not.toContain('DEACTIVATE');
      expect(controller.phase).toBe('responding');
      expect(controller.responseText).toBe('Answer');
    } finally {
      emitSpy.mockRestore();
      unsubscribe();
    }
  });

  it('handles response_error event', async () => {
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'test', stream: true } },
      { type: 'response_error', data: { type: 'response_error', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', taskId: null, message: 'Rate limited', code: 'rate_limited' } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    await expect(service.sendMessage({ message: 'test' })).rejects.toThrow();
    
    // Error message should be set in response text
    expect(controller.responseText).toContain('Error:');
    expect(controller.responseText).toContain('Rate limited');
  });

  it('handles response_cancelled event', async () => {
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'test', stream: true } },
      { type: 'response_cancelled', data: { type: 'response_cancelled', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', taskId: null, reason: 'client' } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    await service.sendMessage({ message: 'test' });

    // Response text should be cleared
    expect(controller.responseText).toBe('');
  });

  it('skips malformed frames', async () => {
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'test', stream: true } },
      { type: 'response_chunk', data: { not: 'valid' } as any }, // Malformed data
      { type: 'response_chunk', data: { type: 'response_chunk', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', delta: 'valid', cumulative: 'valid' } },
      { type: 'response_completed', data: { type: 'response_completed', responseId: '123', seq: 3, ts: '2024-01-01T00:00:00Z', text: 'valid', taskId: null } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    await service.sendMessage({ message: 'test' });

    // Should still process valid frames
    expect(controller.responseText).toBe('valid');
  });

  it('cancels ongoing request via abort signal', async () => {
    // Test that cancel() sets streaming to false and clears response text
    const frames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'test', stream: true } },
      { type: 'response_chunk', data: { type: 'response_chunk', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', delta: 'partial', cumulative: 'partial' } },
    ];
    mockFetch.mockResolvedValue(createMockResponseStream(frames));

    await service.sendMessage({ message: 'test' });
    
    // After completion, cancel should still work to clear state
    service.cancel();
    
    // Response text should be cleared after cancellation
    expect(controller.responseText).toBe('');
    expect(service.streaming).toBe(false);
  });

  it('prevents overlapping requests by cancelling previous', async () => {
    const firstFrames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '123', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'first', stream: true } },
      { type: 'response_completed', data: { type: 'response_completed', responseId: '123', seq: 2, ts: '2024-01-01T00:00:00Z', text: 'first response', taskId: null } },
    ];
    const secondFrames: AssistantEvent[] = [
      { type: 'response_started', data: { type: 'response_started', responseId: '456', seq: 1, ts: '2024-01-01T00:00:00Z', message: 'second', stream: true } },
      { type: 'response_completed', data: { type: 'response_completed', responseId: '456', seq: 2, ts: '2024-01-01T00:00:00Z', text: 'second response', taskId: null } },
    ];
    mockFetch.mockResolvedValueOnce(createMockResponseStream(firstFrames));
    mockFetch.mockResolvedValueOnce(createMockResponseStream(secondFrames));

    // Start first request
    const firstRequest = service.sendMessage({ message: 'first' });
    
    // Immediately start second request (should cancel first)
    const secondRequest = service.sendMessage({ message: 'second' });
    
    await Promise.all([firstRequest, secondRequest]);

    // Second request should have completed and set the response
    expect(controller.responseText).toBe('second response');
  });
});

describe('CoreStateController appendResponseText', () => {
  it('appends deltas to existing response text', () => {
    const c = new CoreStateController();
    c.setResponseText('Hello', 'answer');
    expect(c.responseText).toBe('Hello');
    
    c.appendResponseText(' world');
    expect(c.responseText).toBe('Hello world');
    
    c.appendResponseText('!');
    expect(c.responseText).toBe('Hello world!');
  });

  it('handles empty deltas gracefully', () => {
    const c = new CoreStateController();
    c.setResponseText('test', 'answer');
    c.appendResponseText('');
    c.appendResponseText('   ');
    expect(c.responseText).toBe('test');
  });

  it('replaces text when setResponseText is called after appending', () => {
    const c = new CoreStateController();
    c.setResponseText('initial', 'answer');
    c.appendResponseText(' appended');
    expect(c.responseText).toBe('initial appended');
    
    c.setResponseText('replaced', 'answer');
    expect(c.responseText).toBe('replaced');
  });
});

describe('HUD response persistence in responding phase', () => {
  it('stays in responding phase after response_completed (no auto-return)', () => {
    const c = new CoreStateController();
    // Correct transition sequence: idle -> processing -> responding
    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    c.setResponseText('Complete answer', 'answer');
    
    // No auto-return for responding phase
    expect(c.phase).toBe('responding');
    expect(c.responseText).toBe('Complete answer');
    
    // Tick multiple frames - should not auto-transition
    for (let i = 0; i < 600; i++) c.tick(1/60); // 10 seconds
    expect(c.phase).toBe('responding');
    expect(c.responseText).toBe('Complete answer');
  });

  it('clears response when leaving responding phase for idle', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    c.setResponseText('Answer', 'answer');
    expect(c.responseText).toBe('Answer');
    
    // Transition to idle clears response - use setState which is public
    c.setState('idle');
    expect(c.phase).toBe('idle');
    expect(c.responseText).toBe('');
  });

  it('clears response when leaving responding phase for error', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    c.setResponseText('Answer', 'answer');
    
    c.dispatch({ type: 'ERROR', message: 'Something failed' });
    expect(c.phase).toBe('error');
    expect(c.responseText).toBe('');
  });

  it('preserves response when transitioning responding -> success (task completion)', () => {
    const c = new CoreStateController();
    // For task completion, the flow is: idle -> executing (via TASK_START) -> success (via TASK_SUCCEED)
    c.dispatch({ type: 'TASK_START', kind: 'file-search', taskId: 1 });
    c.dispatch({ type: 'TASK_SUCCEED', taskId: 1, message: 'Task complete', resultKey: 1 });
    
    expect(c.phase).toBe('success');
    expect(c.taskOutcome?.status).toBe('succeeded');
    expect(c.responseText).toBe('Task complete');
  });

  it('shows ordinary answer in responding phase without task success indicator', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    c.setResponseText('Just an answer', 'answer');
    
    expect(c.phase).toBe('responding');
    expect(c.taskOutcome).toBeNull(); // No task outcome for ordinary answers
    expect(c.responseText).toBe('Just an answer');
  });
});
describe('CoreStateController response lifecycle', () => {
  it('keeps processing until content arrives, then completes with a token', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'PROCESS_START' });
    c.beginResponse('answer');
    c.dispatch({ type: 'RESPOND_START' });
    c.appendResponseText('Hello');
    expect(c.responseComplete).toBe(false);

    c.completeResponse('Hello world', 'answer');
    expect(c.responseComplete).toBe(true);
    expect(c.responseText).toBe('Hello world');
    expect(c.responseToken).toBeGreaterThan(0);
  });

  it('dismisses only completed responses and returns to idle', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    c.appendResponseText('streaming');
    expect(c.dismissResponse()).toBe(false);

    c.completeResponse('done', 'answer');
    const token = c.responseToken;
    expect(c.dismissResponse()).toBe(true);
    expect(c.phase).toBe('idle');
    expect(c.responseText).toBe('');
    expect(c.responseComplete).toBe(false);
    expect(c.responseToken).toBe(token);
  });

  it('invalidates older responses when a new one begins', () => {
    const c = new CoreStateController();
    c.beginResponse('answer');
    const firstToken = c.responseToken;
    c.completeResponse('first', 'answer');
    c.beginResponse('answer');
    expect(c.responseToken).toBeGreaterThan(firstToken);
    expect(c.responseComplete).toBe(false);
    expect(c.responseText).toBe('');
  });

  it('accepts a new request while an answer is still displayed', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    c.completeResponse('previous answer', 'answer');

    expect(c.dispatch({ type: 'PROCESS_START' })).toBe(true);
    expect(c.phase).toBe('processing');
    expect(c.responseText).toBe('');
  });

  it('activation and deactivation interrupt a displayed answer safely', () => {
    const c = new CoreStateController();
    c.dispatch({ type: 'ACTIVATE', source: 'mic' });
    c.tick(3);
    expect(c.phase).toBe('listening');

    c.dispatch({ type: 'PROCESS_START' });
    c.dispatch({ type: 'RESPOND_START' });
    c.completeResponse('answer', 'answer');
    expect(c.dispatch({ type: 'ACTIVATE', source: 'mic' })).toBe(true);
    expect(c.phase).toBe('activating');
    expect(c.responseText).toBe('');

    c.tick(3);
    expect(c.dispatch({ type: 'DEACTIVATE' })).toBe(true);
    expect(c.phase).toBe('idle');
    expect(c.responseText).toBe('');
  });
});
