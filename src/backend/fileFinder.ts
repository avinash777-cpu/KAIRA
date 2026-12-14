/**
 * Finds files by spoken name with Spotlight (mdfind) and opens them. Everything
 * is run with execFile and fixed arguments, never a shell. Only files in the
 * home folder that a recent search returned can be opened, and anything that
 * could run code is shown in Finder instead of being launched.
 */

import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

export interface FileMatch {
  name: string;
  path: string;
  /** Folder that contains it, with the home folder shortened to "~". */
  dir: string;
  folder: boolean;
  modified: number;
  size: number;
}

export interface FileFinderDeps {
  platform: string;
  home: string;
  run: (file: string, args: string[]) => Promise<string>;
  stat: (file: string) => Promise<{ isDirectory: boolean; size: number; mtimeMs: number } | null>;
}

const defaultDeps: FileFinderDeps = {
  platform: process.platform,
  home: homedir(),
  run: (file, args) => new Promise((resolve, reject) => {
    execFile(file, args, { timeout: 8000, maxBuffer: 4_000_000 }, (error, stdout) => (error ? reject(error) : resolve(stdout)));
  }),
  stat: async (file) => {
    try {
      const s = await stat(file);
      return { isDirectory: s.isDirectory(), size: s.size, mtimeMs: s.mtimeMs };
    } catch {
      return null;
    }
  },
};

const MAX_RESULTS = 30;
const SCAN_LIMIT = 300;
const STAT_LIMIT = 40;
const RECENT_LIMIT = 200;
const SKIP = /(?:^|\/)(?:Library|node_modules|\.[^/]+)(?:\/|$)|\.app(?:\/|$)|\.photoslibrary(?:\/|$)/;
/** Opening these would run code, so they are only revealed in Finder. */
const RUNNABLE = /\.(?:app|command|sh|zsh|bash|pkg|dmg|workflow|scpt|scptd|jar|terminal|tool|action|saver|prefPane|webloc|url|js|py|pl|rb)$/i;

/** Letters, digits and a few separators only: the query is embedded in a Spotlight expression. */
export function cleanQuery(raw: string): string[] {
  return raw
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N}._ -]+/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
    .slice(0, 5);
}

export class FileFinder {
  private readonly recent = new Set<string>();

  constructor(private readonly deps: FileFinderDeps = defaultDeps) {}

  get supported(): boolean {
    return this.deps.platform === 'darwin';
  }

  private shorten(dir: string): string {
    return dir.startsWith(this.deps.home) ? `~${dir.slice(this.deps.home.length)}` : dir;
  }

  async find(query: string, limit = 5): Promise<FileMatch[]> {
    if (!this.supported) return [];
    const tokens = cleanQuery(query);
    if (tokens.length === 0 || tokens.join(' ').length > 80) return [];
    const expr = tokens.map((t) => `kMDItemDisplayName == "*${t}*"cd`).join(' && ');
    let out = '';
    try {
      out = await this.deps.run('mdfind', ['-onlyin', this.deps.home, expr]);
    } catch {
      return [];
    }
    const lines = out.split('\n').filter((l) => l.startsWith(this.deps.home + '/') && !SKIP.test(l.slice(this.deps.home.length)));
    const wanted = tokens.join(' ').toLowerCase();
    const ranked = lines
      .slice(0, SCAN_LIMIT)
      .map((file) => {
        const base = path.basename(file).toLowerCase();
        const stem = base.replace(/\.[^.]+$/, '');
        return { file, score: stem === wanted || base === wanted ? 0 : stem.startsWith(wanted) ? 1 : 2 };
      })
      .sort((a, b) => a.score - b.score || a.file.length - b.file.length)
      .slice(0, STAT_LIMIT);
    const found: FileMatch[] = [];
    for (const { file } of ranked) {
      const s = await this.deps.stat(file);
      if (s) {
        found.push({
          name: path.basename(file),
          path: file,
          dir: this.shorten(path.dirname(file)),
          folder: s.isDirectory,
          modified: s.mtimeMs,
          size: s.size,
        });
      }
    }
    // Best name match first, then the most recently changed file.
    const rank = new Map(ranked.map((r, i) => [r.file, r.score * 1000 + i] as const));
    found.sort((a, b) => Math.floor((rank.get(a.path) ?? 0) / 1000) - Math.floor((rank.get(b.path) ?? 0) / 1000) || b.modified - a.modified);
    const top = found.slice(0, Math.max(1, Math.min(MAX_RESULTS, limit)));
    for (const m of top) this.remember(m.path);
    return top;
  }

  private remember(file: string): void {
    this.recent.add(file);
    if (this.recent.size > RECENT_LIMIT) this.recent.delete(this.recent.values().next().value as string);
  }

  /** Opens a file a search returned. Returns how it was handled, or null when refused. */
  async open(file: string, reveal = false): Promise<'opened' | 'revealed' | null> {
    if (!this.supported || !this.recent.has(file) || !(await this.deps.stat(file))) return null;
    if (reveal || RUNNABLE.test(file)) {
      await this.deps.run('open', ['-R', file]);
      return 'revealed';
    }
    await this.deps.run('open', [file]);
    return 'opened';
  }
}
