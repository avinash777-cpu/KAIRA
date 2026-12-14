import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createBackendServer } from '../server';
import { FileFinder } from '../fileFinder';
import { ResponseService } from '../responseService';

const run = vi.fn(async (file: string) => (file === 'mdfind' ? '/Users/a/Documents/Resume.pdf\n' : ''));
const files = new FileFinder({
  platform: 'darwin',
  home: '/Users/a',
  run,
  stat: async () => ({ isDirectory: false, size: 5, mtimeMs: 1 }),
});
const server = createBackendServer(new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'k' }), { files });
let base = '';

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });

const post = (body: unknown, origin?: string) => fetch(`${base}/v1/files/open`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
  body: JSON.stringify(body),
});

describe('file routes', () => {
  it('refuses to open a file that was never found', async () => {
    expect((await post({ path: '/Users/a/Documents/Resume.pdf' })).status).toBe(404);
    expect(run).not.toHaveBeenCalled();
  });

  it('finds, then opens', async () => {
    const found = await (await fetch(`${base}/v1/files/find?q=resume`)).json() as { files: Array<{ name: string }> };
    expect(found.files[0].name).toBe('Resume.pdf');
    expect((await post({ path: '/Users/a/Documents/Resume.pdf' })).status).toBe(200);
  });

  it('rejects calls from other websites', async () => {
    expect((await post({ path: '/x' }, 'https://evil.example')).status).toBe(403);
  });
});
