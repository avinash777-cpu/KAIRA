/**
 * Finds and opens installed Mac apps by spoken name. Apps are only ever
 * launched from the standard application folders, by bundle path, with no
 * shell involved, so a spoken name can never become a command.
 */

import { execFile } from 'node:child_process';
import { readdir, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';

export interface AppMatch {
  /** Name shown to the user, e.g. "Spotify". */
  name: string;
  /** Absolute path of the .app bundle. */
  path: string;
}

export interface AppLauncherDeps {
  platform: string;
  listDirs: () => Promise<string[]>;
  listApps: (dir: string) => Promise<string[]>;
  run: (file: string, args: string[]) => Promise<string>;
  readFile: (file: string) => Promise<Buffer>;
  removeFile: (file: string) => Promise<void>;
  now: () => number;
}

const ALIASES: Readonly<Record<string, string>> = {
  chrome: 'google chrome',
  vscode: 'visual studio code',
  code: 'visual studio code',
  word: 'microsoft word',
  excel: 'microsoft excel',
  powerpoint: 'microsoft powerpoint',
  outlook: 'microsoft outlook',
  teams: 'microsoft teams',
  settings: 'system settings',
  preferences: 'system settings',
  systempreferences: 'system settings',
  appstore: 'app store',
  whatsapp: 'whatsapp',
  zoom: 'zoom.us',
  telegram: 'telegram',
};

const CACHE_MS = 30_000;

function normalize(value: string): string {
  return value.toLowerCase().replace(/\.app$/, '').replace(/[^\p{L}\p{N}]+/gu, '');
}

const defaultDeps: AppLauncherDeps = {
  platform: process.platform,
  listDirs: async () => [
    '/Applications',
    '/System/Applications',
    '/System/Applications/Utilities',
    path.join(homedir(), 'Applications'),
  ],
  listApps: async (dir) => {
    try {
      return (await readdir(dir)).filter((entry) => entry.endsWith('.app'));
    } catch {
      return [];
    }
  },
  run: (file, args) => new Promise((resolve, reject) => {
    execFile(file, args, { timeout: 8000 }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
  }),
  readFile: (file) => readFile(file),
  removeFile: (file) => rm(file, { force: true }),
  now: () => Date.now(),
};

export class AppLauncher {
  private apps: Array<AppMatch & { key: string }> = [];
  private scannedAt = 0;
  private readonly icons = new Map<string, Buffer | null>();

  constructor(private readonly deps: AppLauncherDeps = defaultDeps) {}

  get supported(): boolean {
    return this.deps.platform === 'darwin';
  }

  private async scan(): Promise<void> {
    if (this.apps.length > 0 && this.deps.now() - this.scannedAt < CACHE_MS) return;
    const found: Array<AppMatch & { key: string }> = [];
    for (const dir of await this.deps.listDirs()) {
      for (const entry of await this.deps.listApps(dir)) {
        const name = entry.replace(/\.app$/, '');
        found.push({ name, path: path.join(dir, entry), key: normalize(name) });
      }
    }
    this.apps = found;
    this.scannedAt = this.deps.now();
  }

  /** Best installed match for a spoken name, or null. */
  async find(spoken: string): Promise<AppMatch | null> {
    if (!this.supported) return null;
    const wanted = normalize(spoken);
    if (!wanted || wanted.length > 60) return null;
    await this.scan();
    const target = normalize(ALIASES[wanted] ?? spoken);
    const pick = this.apps.find((app) => app.key === target)
      ?? this.apps.find((app) => app.key.startsWith(target))
      ?? (target.length >= 4 ? this.apps.find((app) => app.key.includes(target)) : undefined);
    return pick ? { name: pick.name, path: pick.path } : null;
  }

  async open(app: AppMatch): Promise<void> {
    await this.deps.run('open', ['-a', app.path]);
  }

  /** The app's own icon as PNG, or null when it cannot be read. */
  async icon(app: AppMatch): Promise<Buffer | null> {
    if (this.icons.has(app.path)) return this.icons.get(app.path) ?? null;
    let png: Buffer | null = null;
    const out = path.join(tmpdir(), `kaira-icon-${process.pid}-${this.deps.now()}.png`);
    try {
      const plist = path.join(app.path, 'Contents', 'Info.plist');
      let iconName = (await this.deps.run('plutil', ['-extract', 'CFBundleIconFile', 'raw', '-o', '-', plist])).trim();
      if (!iconName) throw new Error('no icon');
      if (!iconName.endsWith('.icns')) iconName += '.icns';
      const source = path.join(app.path, 'Contents', 'Resources', path.basename(iconName));
      await this.deps.run('sips', ['-s', 'format', 'png', '-Z', '256', source, '--out', out]);
      png = await this.deps.readFile(out);
    } catch {
      png = null;
    } finally {
      await this.deps.removeFile(out).catch(() => {});
    }
    this.icons.set(app.path, png);
    return png;
  }
}
