/** Lets KAIRA look inside the user's own folders. Read-only: names only, never contents. */

import { readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

const PLACES: Readonly<Record<string, string>> = {
  desktop: 'Desktop',
  documents: 'Documents',
  downloads: 'Downloads',
  pictures: 'Pictures',
  music: 'Music',
  movies: 'Movies',
  applications: '/Applications',
  home: '',
};

export interface FolderListing {
  place: string;
  folders: string[];
  files: string[];
  totalFolders: number;
  totalFiles: number;
}

const LIMIT = 25;

export function resolvePlace(name: string, home: string = homedir()): { label: string; dir: string } | null {
  const key = name.toLowerCase().trim();
  if (!Object.prototype.hasOwnProperty.call(PLACES, key)) return null;
  const target = PLACES[key];
  return { label: key === 'home' ? 'Home folder' : key[0].toUpperCase() + key.slice(1), dir: path.isAbsolute(target) ? target : path.join(home, target) };
}

export async function listFolder(name: string, home?: string): Promise<FolderListing | null> {
  const place = resolvePlace(name, home);
  if (!place) return null;
  const entries = (await readdir(place.dir, { withFileTypes: true })).filter((e) => !e.name.startsWith('.'));
  const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  const folders = entries.filter((e) => e.isDirectory() && !e.name.endsWith('.app')).map((e) => e.name).sort(byName);
  const files = entries.filter((e) => !e.isDirectory() || e.name.endsWith('.app')).map((e) => e.name).sort(byName);
  return { place: place.label, folders: folders.slice(0, LIMIT), files: files.slice(0, LIMIT), totalFolders: folders.length, totalFiles: files.length };
}
