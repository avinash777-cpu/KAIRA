import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskPlanner, parseStep } from '../taskPlanner';

afterEach(() => { vi.unstubAllEnvs(); });
const reply = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }));

describe('task planner', () => {
  it('reads a step and rejects bad ones', () => {
    expect(parseStep('```json\n{"action":"click","x":10,"y":20,"label":"box"}\n```')).toMatchObject({ x: 10, y: 20, risky: false });
    for (const bad of ['no', '{"action":"click","x":5000,"y":1}', '{"action":"shell"}', '{bad}']) expect(parseStep(bad)).toBeNull();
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
