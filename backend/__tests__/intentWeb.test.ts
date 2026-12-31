import { afterEach, describe, expect, it, vi } from 'vitest';
import { IntentRouter } from '../intentRouter';

afterEach(() => { vi.unstubAllEnvs(); });
const route = (content: string) => {
  vi.stubEnv('GROQ_API_KEY', 'k');
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content } }] })));
  return new IntentRouter(fetcher).route('x', { filesOnScreen: 0, screenPanelOpen: false });
};

describe('web and key intents', () => {
  it('accepts the known ones only', async () => {
    expect(await route('{"intent":"web","site":"youtube","query":"lofi"}')).toEqual({ intent: 'web', site: 'youtube', query: 'lofi' });
    expect(await route('{"intent":"key","key":"new_tab"}')).toEqual({ intent: 'key', key: 'new_tab' });
    expect(await route('{"intent":"key","key":"quit"}')).toEqual({ intent: 'chat' });
    expect(await route('{"intent":"web","site":"evil.com","query":"a"}')).toEqual({ intent: 'chat' });
  });
});
