import { describe, it, expect, vi } from 'vitest';
import { IntentRouter } from '../intentRouter';

const reply = (content: string) => vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }));
const ctx = { filesOnScreen: 0, screenPanelOpen: false };

describe('IntentRouter', () => {
  process.env.NVIDIA_API_KEY = 'test';
  it('understands tasks from the model reply', async () => {
    expect(await new IntentRouter(reply('{"intent":"open_app","app":"Spotify"}')).route('put on some music app', ctx)).toEqual({ intent: 'open_app', app: 'Spotify' });
    expect(await new IntentRouter(reply('{"intent":"find_file","query":"cv"}')).route('where is my cv', ctx)).toEqual({ intent: 'find_file', query: 'cv' });
    expect(await new IntentRouter(reply('{"intent":"screen","question":"which folders are shown"}')).route('x', ctx)).toEqual({ intent: 'screen', question: 'which folders are shown' });
  });
  it('ignores tasks that do not make sense right now', async () => {
    expect(await new IntentRouter(reply('{"intent":"pick_file","number":2}')).route('second one', ctx)).toEqual({ intent: 'chat' });
    expect(await new IntentRouter(reply('{"intent":"pick_file","number":2}')).route('second one', { ...ctx, filesOnScreen: 3 })).toEqual({ intent: 'pick_file', number: 2 });
  });
  it('falls back to chat on junk, unknown places or unknown intents', async () => {
    expect(await new IntentRouter(reply('sure!')).route('hi', ctx)).toEqual({ intent: 'chat' });
    expect(await new IntentRouter(reply('{"intent":"list_folder","place":"/etc"}')).route('x', ctx)).toEqual({ intent: 'chat' });
    expect(await new IntentRouter(reply('{"intent":"run_command","cmd":"rm -rf /"}')).route('x', ctx)).toEqual({ intent: 'chat' });
  });
});
