import { beforeEach, describe, expect, it, vi } from 'vitest';

const events: string[] = [];
vi.mock('../../voice/tts', () => ({
  ttsController: {
    feed: (text: string) => { events.push(`say:${text}`); },
    finish: async () => { events.push('speech-finished'); },
  },
}));

import { handleOpenApp } from '../appLaunch';

function mockApi(known: string | null, openOk = true) {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/v1/apps/resolve')) {
      events.push('resolve');
      return known ? new Response(JSON.stringify({ name: known })) : new Response('{}', { status: 404 });
    }
    events.push('open-app');
    return new Response('{}', { status: openOk ? 200 : 502 });
  }));
}

describe('handleOpenApp', () => {
  beforeEach(() => { events.length = 0; });

  it('ignores text that is not an open request', async () => {
    mockApi('Spotify');
    expect(await handleOpenApp('what is the time', 'en', () => true)).toBe(false);
    expect(events).toEqual([]);
  });

  it('shows the pop-up, says it, then opens the app', async () => {
    mockApi('Spotify');
    expect(await handleOpenApp('kaira open spotify', 'en', () => true)).toBe(true);
    expect(events).toEqual(['resolve', 'say:Opening Spotify.', 'speech-finished', 'open-app']);
  });

  it('says so and opens nothing when the app is not installed', async () => {
    mockApi(null);
    await handleOpenApp('open nothingapp', 'en', () => true);
    expect(events).toEqual(['resolve', "say:I couldn't find an app called nothingapp. To look for a file, say find nothingapp.", 'speech-finished']);
  });

  it('does not open the app when the user interrupts during speech', async () => {
    mockApi('Spotify');
    let current = true;
    const run = handleOpenApp('open spotify', 'en', () => current);
    current = false;
    await run;
    expect(events).not.toContain('open-app');
  });

  it('reports a failed launch', async () => {
    mockApi('Spotify', false);
    await handleOpenApp('open spotify', 'en', () => true);
    expect(events[events.length - 2]).toBe("say:I couldn't open Spotify.");
  });

  it('speaks Hindi and Telugu confirmations', async () => {
    mockApi('Spotify');
    await handleOpenApp('spotify kholo', 'hi', () => true);
    expect(events).toContain('say:Spotify खोल रही हूँ।');
    events.length = 0;
    await handleOpenApp('spotify open cheyyi', 'te', () => true);
    expect(events).toContain('say:Spotify ఓపెన్ చేస్తున్నాను.');
  });
});
