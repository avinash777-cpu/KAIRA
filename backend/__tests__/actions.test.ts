import { describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { performAction, type Action } from '../actions';
import { ResponseService } from '../responseService';
import { createBackendServer } from '../server';

const mac = (action: unknown, out = 'done') => {
  const runner = vi.fn().mockResolvedValue(out);
  return performAction(action as Action, runner, 'darwin').then((result) => ({ result, runner }));
};

describe('performAction', () => {
  it('passes typed text as an argument, never inside the script', async () => {
    const text = 'a" & do shell script "rm -rf ~';
    const { result, runner } = await mac({ type: 'type', text });
    expect(result).toBe('done');
    const args = runner.mock.calls[0][1] as string[];
    expect(args[args.length - 1]).toBe(text);
    expect(args[1]).not.toContain('rm -rf');
  });

  it('opens an encoded search page', async () => {
    const url = 'https://www.youtube.com/results?search_query=lofi%20music';
    const { result, runner } = await mac({ type: 'url', url });
    expect(result).toBe('done');
    expect(runner).toHaveBeenCalledWith('open', [url]);
    expect((await mac({ type: 'url', url: 'https://evil.com/search?q=x' })).result).toBe('invalid');
  });

  it('scrolls down with a negative wheel value', async () => {
    const { runner } = await mac({ type: 'scroll', direction: 'down', pixels: 500 });
    expect((runner.mock.calls[0][1] as string[]).slice(-2)).toEqual(['scroll', '-500']);
  });

  it.each([
    { type: 'key', key: 'quit' },
    { type: 'key', key: 'toString' },
    { type: 'url', url: 'file:///etc/passwd' },
    { type: 'url', url: 'https://a.com/$(x)' },
    { type: 'type', text: 'line\nbreak' },
    { type: 'scroll', direction: 'down', pixels: 1e9 },
    { type: 'shell' },
  ])('refuses %o', async (action) => {
    const { result, runner } = await mac(action);
    expect(result).toBe('invalid');
    expect(runner).not.toHaveBeenCalled();
  });

  it('reports missing Accessibility access', async () => {
    expect((await mac({ type: 'click', kind: 'left' }, 'denied')).result).toBe('denied');
    const refused = vi.fn().mockRejectedValue(new Error('osascript is not allowed to send keystrokes. (1002)'));
    expect(await performAction({ type: 'key', key: 'copy' }, refused, 'darwin')).toBe('denied');
  });

  it('does nothing off the Mac', async () => {
    const runner = vi.fn();
    expect(await performAction({ type: 'key', key: 'copy' }, runner, 'linux')).toBe('unsupported');
    expect(runner).not.toHaveBeenCalled();
  });
});

describe('/v1/actions', () => {
  it('only accepts JSON from a page on this machine', async () => {
    const server = createBackendServer(new ResponseService({ assistantApiBase: 'http://x', assistantApiKey: 'k' }));
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/actions`;
    // An unknown action type, so nothing can run even when this test runs on a Mac.
    const send = async (headers: Record<string, string>) =>
      (await fetch(url, { method: 'POST', headers, body: '{"type":"shell"}' })).status;
    const local = { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' };
    expect(await send(local)).not.toBe(403); // 400 on a Mac, "unsupported" elsewhere
    expect(await send({ ...local, Origin: 'https://evil.example' })).toBe(403);
    expect(await send({ 'Content-Type': 'application/json' })).toBe(403);
    expect(await send({ ...local, 'Content-Type': 'text/plain' })).toBe(403);
    server.close();
  });
});
