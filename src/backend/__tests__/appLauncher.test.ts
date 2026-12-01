import { describe, expect, it, vi } from 'vitest';
import { AppLauncher, type AppLauncherDeps } from '../appLauncher';

function make(overrides: Partial<AppLauncherDeps> = {}) {
  const run = vi.fn(async (file: string) => (file === 'plutil' ? 'AppIcon\n' : ''));
  const deps: AppLauncherDeps = {
    platform: 'darwin',
    listDirs: async () => ['/Applications', '/System/Applications'],
    listApps: async (dir) => (dir === '/Applications'
      ? ['Spotify.app', 'Google Chrome.app', 'Visual Studio Code.app', 'WhatsApp.app']
      : ['System Settings.app', 'Notes.app']),
    run,
    readFile: async () => Buffer.from([137, 80, 78, 71]),
    removeFile: async () => {},
    now: () => 0,
    ...overrides,
  };
  return { launcher: new AppLauncher(deps), run };
}

describe('AppLauncher', () => {
  it('finds apps by spoken name, ignoring case and spacing', async () => {
    const { launcher } = make();
    expect((await launcher.find('spotify'))?.path).toBe('/Applications/Spotify.app');
    expect((await launcher.find('Google  Chrome'))?.name).toBe('Google Chrome');
    expect((await launcher.find('chrome'))?.name).toBe('Google Chrome');
    expect((await launcher.find('vs code'))?.name).toBe('Visual Studio Code');
    expect((await launcher.find('settings'))?.name).toBe('System Settings');
  });

  it('returns null for unknown or empty names', async () => {
    const { launcher } = make();
    expect(await launcher.find('nonexistent app')).toBeNull();
    expect(await launcher.find('   ')).toBeNull();
    expect(await launcher.find('x'.repeat(80))).toBeNull();
  });

  it('never treats a spoken name as a path or command', async () => {
    const { launcher } = make();
    expect(await launcher.find('../../bin/sh')).toBeNull();
    expect(await launcher.find('spotify; rm -rf ~')).toBeNull();
  });

  it('opens by bundle path without a shell', async () => {
    const { launcher, run } = make();
    await launcher.open({ name: 'Spotify', path: '/Applications/Spotify.app' });
    expect(run).toHaveBeenCalledWith('open', ['-a', '/Applications/Spotify.app']);
  });

  it('reads the app icon as PNG and caches it', async () => {
    const { launcher, run } = make();
    const app = { name: 'Spotify', path: '/Applications/Spotify.app' };
    expect(await launcher.icon(app)).toEqual(Buffer.from([137, 80, 78, 71]));
    await launcher.icon(app);
    expect(run.mock.calls.filter(([file]) => file === 'sips')).toHaveLength(1);
  });

  it('reports no icon when it cannot be read', async () => {
    const { launcher } = make({ run: async () => { throw new Error('no'); } });
    expect(await launcher.icon({ name: 'X', path: '/Applications/X.app' })).toBeNull();
  });

  it('does nothing off macOS', async () => {
    const { launcher } = make({ platform: 'linux' });
    expect(launcher.supported).toBe(false);
    expect(await launcher.find('spotify')).toBeNull();
  });
});
