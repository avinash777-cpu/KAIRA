import { afterEach, describe, expect, it, vi } from 'vitest';
import { isScreenQuestion } from '../screen-view/screenView';
import { handleTask, parseTask } from './task';

vi.mock('../voice/tts', () => ({ ttsController: { feed: vi.fn(), finish: vi.fn(async () => {}) } }));

const shot = { image: 'data:image/jpeg;base64,AA', width: 2880, height: 1800, bounds: { x: 0, y: 0, width: 1440, height: 900 } };

function setup(steps: object[]) {
  const actions: unknown[] = [];
  vi.stubGlobal('window', { kairaDesktop: { captureScreen: vi.fn(async () => shot) } });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string }) => {
    if (url.endsWith('/v1/actions')) { actions.push(JSON.parse(init.body)); return { json: async () => ({ result: 'done' }) }; }
    return { json: async () => steps.shift() };
  }));
  return actions;
}
afterEach(() => { vi.unstubAllGlobals(); });

describe('parseTask', () => {
  it('knows a single click from a longer task', () => {
    expect(parseTask('Kaira, click the search box.')).toEqual({ goal: 'click the search box', single: true });
    expect(parseTask('find the search box and click it')?.single).toBe(true);
    expect(parseTask('search for cats on this page')?.single).toBe(false);
    expect(parseTask('click the search box and type lofi')?.single).toBe(false);
  });
  it.each(['click', 'click here', 'double click', 'type click the button', 'open Spotify', 'find my resume', 'search for the meaning of life', 'search for lofi on YouTube', 'open YouTube and search for lofi'])(
    'leaves "%s" alone', (said) => { expect(parseTask(said)).toBeNull(); },
  );
});

describe('handleTask', () => {
  it('clicks where the model saw the target, in screen points', async () => {
    const actions = setup([{ action: 'click', x: 500, y: 100, label: 'search box', risky: false }]);
    expect(await handleTask('click the search box', () => true, 0)).toBe(true);
    expect(actions).toEqual([{ type: 'click', kind: 'left', at: { x: 720, y: 90 } }]);
  });

  it('runs steps until the model says done', async () => {
    const actions = setup([
      { action: 'click', x: 500, y: 100, label: 'search box', risky: false },
      { action: 'type', text: 'lofi', label: '', risky: false },
      { action: 'key', key: 'return', label: '', risky: false },
      { action: 'done', label: 'Searched.', risky: false },
    ]);
    await handleTask('search for lofi on this page', () => true, 0);
    expect(actions.map((a) => (a as { type: string }).type)).toEqual(['click', 'type', 'key']);
  });

  it.each([
    { action: 'click', x: 1, y: 1, label: 'Send button', risky: false },
    { action: 'click', x: 1, y: 1, label: 'blue button', risky: true },
  ])('only points at a risky target: $label', async (step) => {
    const actions = setup([step]);
    await handleTask('click the button', () => true, 0);
    expect(actions).toEqual([expect.objectContaining({ kind: 'move' })]);
  });

  it('does nothing once stopped', async () => {
    const actions = setup([{ action: 'click', x: 1, y: 1, label: 'x', risky: false }]);
    let checks = 0;
    await handleTask('click the thing', () => (checks += 1) < 3, 0);
    expect(actions).toEqual([]);
  });
});

describe('screen questions', () => {
  it('are understood without "my"', () => {
    for (const said of ['Kyra, read screen', 'what is in the screen', 'screen padho', 'read my screen']) expect(isScreenQuestion(said)).toBe(true);
    for (const said of ['turn the screen off', 'increase screen brightness', 'open Spotify']) expect(isScreenQuestion(said)).toBe(false);
  });
});
