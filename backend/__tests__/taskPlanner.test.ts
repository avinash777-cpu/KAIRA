import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TaskPlanner, parseStep } from '../taskPlanner';

// A key in the developer's own environment must not change which model a test expects.
beforeEach(() => { vi.stubEnv('OPENROUTER_API_KEY', ''); vi.stubEnv('OPENROUTER_MODEL', ''); });
afterEach(() => { vi.unstubAllEnvs(); });
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

describe('task planner', () => {
  it('reads a step and rejects bad ones', () => {
    expect(parseStep('```json\n{"action":"click","x":10,"y":20,"label":"box"}\n```')).toMatchObject({ x: 10, y: 20, risky: false });
    for (const bad of ['no', '{"action":"click","x":5000,"y":1}', '{"action":"shell"}', '{bad}']) expect(parseStep(bad)).toBeNull();
  });

  it('uses a free OpenRouter model unless another is named', async () => {
    vi.stubEnv('OPENROUTER_API_KEY', 'o');
    vi.stubEnv('GEMINI_API_KEY', 'a');
    const fetcher = vi.fn().mockResolvedValue(reply('{"action":"done"}'));
    await new TaskPlanner(fetcher).next('data:image/jpeg;base64,AA', 'g', []);
    expect(fetcher.mock.calls[0][0]).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(JSON.parse(fetcher.mock.calls[0][1].body).model).toBe('google/gemma-4-31b-it:free');
    vi.stubEnv('OPENROUTER_MODEL', 'openai/gpt-6.1-terra');
    fetcher.mockResolvedValue(reply('{"action":"done"}'));
    await new TaskPlanner(fetcher).next('data:image/jpeg;base64,AA', 'g', []);
    expect(JSON.parse(fetcher.mock.calls[1][1].body).model).toBe('openai/gpt-6.1-terra');
  });

  it('falls back to the second model when the first is busy', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'a');
    vi.stubEnv('GROQ_API_KEY', 'b');
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response('', { status: 429 }))
      .mockResolvedValueOnce(reply('{"action":"done"}'));
    expect((await new TaskPlanner(fetcher).next('data:image/jpeg;base64,AA', 'g', [])).action).toBe('done');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
