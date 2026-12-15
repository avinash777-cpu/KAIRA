import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { listFolder } from '../computer';

describe('listFolder', () => {
  it('lists folders and files, hides dotfiles, refuses unknown places', async () => {
    const home = await mkdtemp(path.join(tmpdir(), 'kaira-'));
    await mkdir(path.join(home, 'Desktop', 'Work'), { recursive: true });
    await mkdir(path.join(home, 'Desktop', 'Alpha'));
    await writeFile(path.join(home, 'Desktop', 'a.txt'), 'x');
    await writeFile(path.join(home, 'Desktop', '.hidden'), 'x');
    const l = await listFolder('desktop', home);
    expect(l?.folders).toEqual(['Alpha', 'Work']);
    expect(l?.files).toEqual(['a.txt']);
    expect(await listFolder('/etc', home)).toBeNull();
  });
});
