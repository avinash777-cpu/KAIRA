import { describe, expect, it, vi } from 'vitest';
import { FileFinder, cleanQuery } from '../fileFinder';

const HOME = '/Users/a';
const list = [
  `${HOME}/Documents/old/resume backup.pdf`,
  `${HOME}/Documents/Resume.pdf`,
  `${HOME}/Library/Caches/resume.cache`,
  `${HOME}/projects/x/node_modules/resume/index.js`,
  `${HOME}/.hidden/resume.txt`,
  '/Volumes/other/resume.pdf',
].join('\n');

function make(platform = 'darwin') {
  const run = vi.fn(async (file: string) => (file === 'mdfind' ? list : ''));
  const stat = vi.fn(async (f: string) => ({ isDirectory: false, size: 10, mtimeMs: f.includes('old') ? 1 : 2 }));
  return { run, finder: new FileFinder({ platform, home: HOME, run, stat }) };
}

describe('FileFinder', () => {
  it('strips risky characters from the query', () => {
    expect(cleanQuery('re"sume) || x*')).toEqual(['re', 'sume', 'x']);
  });

  it('skips Library, hidden, node_modules and files outside home, best name first', async () => {
    const { finder, run } = make();
    const found = await finder.find('resume');
    expect(found.map((f) => f.path)).toEqual([`${HOME}/Documents/Resume.pdf`, `${HOME}/Documents/old/resume backup.pdf`]);
    expect(found[0].dir).toBe('~/Documents');
    expect(run.mock.calls[0]).toEqual(['mdfind', ['-onlyin', HOME, 'kMDItemDisplayName == "*resume*"cd']]);
  });

  it('opens only files a search returned, and reveals runnable ones', async () => {
    const { finder, run } = make();
    expect(await finder.open(`${HOME}/Documents/Resume.pdf`)).toBeNull();
    await finder.find('resume');
    expect(await finder.open(`${HOME}/Documents/Resume.pdf`)).toBe('opened');
    expect(run).toHaveBeenLastCalledWith('open', [`${HOME}/Documents/Resume.pdf`]);
    expect(await finder.open(`${HOME}/Documents/Resume.pdf`, true)).toBe('revealed');
    expect(run).toHaveBeenLastCalledWith('open', ['-R', `${HOME}/Documents/Resume.pdf`]);
  });

  it('does nothing off macOS', async () => {
    expect(await make('linux').finder.find('resume')).toEqual([]);
  });
});
