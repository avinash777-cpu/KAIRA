import { useSyncExternalStore } from 'react';
import { ttsController } from '../voice/tts';
import { parseFindFile, parsePanelCommand, parseResultCommand } from './parseFindFile';

const API = (import.meta.env?.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');

export interface FoundFile {
  readonly name: string;
  readonly path: string;
  readonly dir: string;
  readonly folder: boolean;
  readonly modified: number;
  readonly size: number;
}

export interface FileFindSnapshot {
  readonly visible: boolean;
  readonly query: string;
  readonly files: readonly FoundFile[];
  /** Index of the file being opened, or -1. */
  readonly opening: number;
  /** Zero-based page of results on screen. */
  readonly page: number;
  /** True while the closing animation plays. */
  readonly closing: boolean;
}

const HIDDEN: FileFindSnapshot = Object.freeze({ visible: false, query: '', files: [], opening: -1, page: 0, closing: false });
let snapshot: FileFindSnapshot = HIDDEN;
const listeners = new Set<() => void>();
let hideTimer: ReturnType<typeof setTimeout> | null = null;
const SHOW_MS = 60_000;
export const PAGE_SIZE = 6;
export const CLOSE_MS = 1400;

function set(next: FileFindSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function clearTimer(): void {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = null;
}

function hideLater(ms: number): void {
  clearTimer();
  hideTimer = setTimeout(dismissFileFind, ms);
}

/** Plays the closing animation, then removes the panel. */
export function dismissFileFind(): void {
  if (!snapshot.visible || snapshot.closing) return;
  clearTimer();
  set({ ...snapshot, closing: true });
  hideTimer = setTimeout(() => set(HIDDEN), CLOSE_MS);
}

export const getFileFindSnapshot = (): FileFindSnapshot => snapshot;

export function useFileFind(): FileFindSnapshot {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => snapshot,
    () => snapshot,
  );
}

/** How much of the file name the search words cover: an exact name is 100. */
export function matchScore(name: string, query: string): number {
  const stem = name.toLowerCase().replace(/\.[a-z0-9]{1,5}$/, '');
  const cover = Math.min(1, query.trim().length / Math.max(1, stem.length));
  return Math.round(50 + 50 * cover);
}

const SAY = {
  en: {
    finding: 'Finding the file.',
    only: (c: number) => `There are only ${c} files.`,
    none: (q: string) => `I couldn't find any file called ${q}.`,
    one: (n: string) => `I found one file, ${n}. Should I open it? Say open it.`,
    many: (c: number, q: string) => `I found ${c} files with ${q} in the name. Which one do you want me to open? Say the number.`,
    opening: (n: string) => `Opening ${n}.`,
    revealed: (n: string) => `Showing ${n} in Finder.`,
    failed: (n: string) => `I couldn't open ${n}.`,
    unsupported: 'I can only search files on a Mac.',
  },
  hi: {
    finding: 'फ़ाइल ढूँढ रही हूँ।',
    only: (c: number) => `सिर्फ़ ${c} फ़ाइलें हैं।`,
    none: (q: string) => `मुझे ${q} नाम की कोई फ़ाइल नहीं मिली।`,
    one: (n: string) => `मुझे ${n} मिली। खोलने के लिए कहिए, इसे खोलो।`,
    many: (c: number, q: string) => `नाम में ${q} वाली ${c} फ़ाइलें मिलीं। कौन सी खोलूँ? नंबर बताइए।`,
    opening: (n: string) => `${n} खोल रही हूँ।`,
    revealed: (n: string) => `${n} को फ़ाइंडर में दिखा रही हूँ।`,
    failed: (n: string) => `मैं ${n} नहीं खोल पाई।`,
    unsupported: 'मैं फ़ाइलें सिर्फ़ Mac पर खोज सकती हूँ।',
  },
  te: {
    finding: 'ఫైల్ వెతుకుతున్నాను.',
    only: (c: number) => `${c} ఫైల్స్ మాత్రమే ఉన్నాయి.`,
    none: (q: string) => `${q} అనే ఫైల్ దొరకలేదు.`,
    one: (n: string) => `${n} దొరికింది. ఓపెన్ ఇట్ అని చెప్పండి.`,
    many: (c: number, q: string) => `పేరులో ${q} ఉన్న ${c} ఫైల్స్ దొరికాయి. ఏది ఓపెన్ చేయాలి? నంబర్ చెప్పండి.`,
    opening: (n: string) => `${n} ఓపెన్ చేస్తున్నాను.`,
    revealed: (n: string) => `${n} ను ఫైండర్‌లో చూపిస్తున్నాను.`,
    failed: (n: string) => `${n} ఓపెన్ చేయలేకపోయాను.`,
    unsupported: 'నేను ఫైల్స్‌ను Mac లో మాత్రమే వెతకగలను.',
  },
} as const;

type Lang = keyof typeof SAY;

async function speak(text: string, lang: Lang): Promise<void> {
  ttsController.feed(text, lang);
  await ttsController.finish();
}

/** Handles "find my <file>". Returns false when the text is not a file search. */
export async function handleFindFile(text: string, lang: Lang, isCurrent: () => boolean): Promise<boolean> {
  const query = parseFindFile(text);
  if (!query) return false;
  await searchFiles(query, lang, isCurrent, true);
  return true;
}

/** "my resume file" searches for "resume": these words are rarely part of a file name. */
export function searchTerm(spoken: string): string {
  const kept = spoken.split(/\s+/).filter((w) => !/^(?:my|the|a|an|all|files?|documents?|docs?|pdfs?)$/i.test(w));
  return kept.join(' ') || spoken;
}

/**
 * Looks for files with `query` in the name and shows them. With `reportNone`
 * false it stays silent when nothing matches, so the caller can say it instead.
 * Returns true when it handled the request.
 */
export async function searchFiles(spoken: string, lang: Lang, isCurrent: () => boolean, reportNone = false): Promise<boolean> {
  const query = searchTerm(spoken);
  // She says she is looking while the search runs.
  clearTimer();
  set(HIDDEN);
  const announced = speak(SAY[lang].finding, lang);
  let files: FoundFile[] = [];
  let unsupported = false;
  try {
    const res = await fetch(`${API}/v1/files/find?q=${encodeURIComponent(query)}&limit=30`);
    if (res.status === 501) unsupported = true;
    else if (res.ok) files = ((await res.json()) as { files?: FoundFile[] }).files ?? [];
  } catch {
    files = [];
  }
  await announced;
  if (!isCurrent()) return true;

  if (unsupported) {
    if (reportNone) await speak(SAY[lang].unsupported, lang);
    return reportNone;
  }
  if (files.length === 0) {
    if (!reportNone) return false;
    await speak(SAY[lang].none(query), lang);
    return true;
  }
  // Closest name first; files that tie stay in the order the search gave.
  files = [...files].sort((x, y) => matchScore(y.name, query) - matchScore(x.name, query));
  set({ visible: true, query, files, opening: -1, page: 0, closing: false });
  hideLater(SHOW_MS);
  await speak(files.length === 1 ? SAY[lang].one(files[0].name) : SAY[lang].many(files.length, query), lang);
  return true;
}

/** "Avinash resume" picks the one listed file whose name has all those words. */
function pickByName(text: string): { index: number; reveal: boolean } | null {
  const words = text.toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').split(/\s+/)
    .filter((w) => w && !['open', 'the', 'file', 'please', 'kaira', 'show', 'one', 'a', 'my', 'it'].includes(w));
  if (words.length === 0 || words.length > 5) return null;
  const hits = snapshot.files
    .map((f, i) => ({ i, name: f.name.toLowerCase() }))
    .filter((f) => words.every((w) => f.name.includes(w)));
  return hits.length === 1 ? { index: hits[0].i + 1, reveal: false } : null;
}

/** Handles "open file number 4", "next" and "close" while results are on screen. */
export async function handleResultCommand(text: string, lang: Lang, isCurrent: () => boolean): Promise<boolean> {
  if (!snapshot.visible || snapshot.closing || snapshot.files.length === 0) return false;

  const action = parsePanelCommand(text);
  if (action === 'close') {
    dismissFileFind();
    return true;
  }
  if (action) {
    const pages = Math.ceil(snapshot.files.length / PAGE_SIZE);
    const page = Math.max(0, Math.min(pages - 1, snapshot.page + (action === 'next' ? 1 : -1)));
    set({ ...snapshot, page });
    hideLater(SHOW_MS);
    return true;
  }

  const cmd = parseResultCommand(text) ?? pickByName(text);
  if (!cmd) return false;
  const file = snapshot.files[cmd.index - 1];
  if (!file) {
    await speak(SAY[lang].only(snapshot.files.length), lang);
    return true;
  }

  // Highlight the card, say the name, close the panel, then open the file, so the
  // closing animation is seen before another window takes the screen.
  clearTimer();
  const files = snapshot.files;
  set({ ...snapshot, opening: cmd.index - 1, page: Math.floor((cmd.index - 1) / PAGE_SIZE) });
  // The file must not wait for a slow voice.
  await Promise.race([
    speak(cmd.reveal ? SAY[lang].revealed(file.name) : SAY[lang].opening(file.name), lang),
    new Promise<void>((resolve) => setTimeout(resolve, 1200)),
  ]);
  // A newer search replaced these results.
  if (snapshot.files !== files) return true;
  if (!isCurrent()) {
    set({ ...snapshot, opening: -1 });
    hideLater(SHOW_MS);
    return true;
  }
  dismissFileFind();
  await new Promise((resolve) => setTimeout(resolve, CLOSE_MS));

  let opened = false;
  try {
    const res = await fetch(`${API}/v1/files/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: file.path, reveal: cmd.reveal }),
    });
    opened = res.ok;
  } catch {
    opened = false;
  }
  if (!opened && isCurrent()) await speak(SAY[lang].failed(file.name), lang);
  return true;
}
