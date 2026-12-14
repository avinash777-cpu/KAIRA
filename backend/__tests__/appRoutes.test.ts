import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createBackendServer } from '../server';
import { AppLauncher } from '../appLauncher';
import { ResponseService } from '../responseService';

const run = vi.fn(async (file: string) => (file === 'plutil' ? 'AppIcon' : ''));
const launcher = new AppLauncher({
  platform: 'darwin',
  listDirs: async () => ['/Applications'],
  listApps: async () => ['Spotify.app'],
  run,
  readFile: async () => Buffer.from([137, 80, 78, 71]),
  removeFile: async () => {},
  now: () => 0,
});
const server = createBackendServer(new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'k' }), { apps: launcher });
let base = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });

describe('app routes', () => {
  it('resolves, serves the icon and opens', async () => {
    expect(await (await fetch(`${base}/v1/apps/resolve?name=spotify`)).json()).toEqual({ name: 'Spotify' });
    const icon = await fetch(`${base}/v1/apps/icon?name=spotify`);
    expect(icon.headers.get('content-type')).toBe('image/png');
    const open = await fetch(`${base}/v1/apps/open`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Spotify' }),
    });
    expect(open.status).toBe(200);
    expect(run).toHaveBeenCalledWith('open', ['-a', '/Applications/Spotify.app']);
  });

  it('returns 404 for an unknown app and opens nothing', async () => {
    run.mockClear();
    const res = await fetch(`${base}/v1/apps/open`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'nope' }),
    });
    expect(res.status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });

  it('rejects calls from other websites', async () => {
    const res = await fetch(`${base}/v1/apps/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
      body: JSON.stringify({ name: 'Spotify' }),
    });
    expect(res.status).toBe(403);
  });
});
