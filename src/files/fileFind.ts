import { useSyncExternalStore } from 'react';
import { ttsController } from '../voice2/tts';
import { parseFindFile, parseResultCommand } from './parseFindFile';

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
}

const HIDDEN: FileFindSnapshot = Object.freeze({ visible: false, query: '', files: [], opening: -1 });
let snapshot: FileFindSnapshot = HIDDEN;
const listeners = new Set<() => void>();
let hideTimer: ReturnType<typeof setTimeout> | null = null;
const SHOW_MS = 30_000;

function set(next: FileFindSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function hideLater(ms: number): void {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => set(HIDDEN), ms);
}

export function dismissFileFind(): void {
  if (hideTimer) clearTimeout(hideTimer);
  set(HIDDEN);
}

export function useFileFind(): FileFindSnapshot {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => snapshot,
    () => snapshot,
  );
}

const SAY = {
  en: {
    none: (q: string) => `I couldn't find any file called ${q}.`,
    one: (n: string) => `I found ${n}. Say open it.`,
    many: (c: number, q: string) => `I found ${c} files for ${q}. Say open first, or open number two.`,
    opening: (n: string) => `Opening ${n}.`,
    revealed: (n: string) => `Showing ${n} in Finder.`,
    failed: (n: string) => `I couldn't open ${n}.`,
    unsupported: 'I can only search files on a Mac.',
  },
  hi: {
    none: (q: string) => `मुझे ${q} नाम की कोई फ़ाइल नहीं मिली।`,
    one: (n: string) => `मुझे ${n} मिली। खोलने के लिए कहिए, इसे खोलो।`,
    many: (c: number, q: string) => `${q} के लिए ${c} फ़ाइलें मिलीं। कहिए, पहली खोलो, या दूसरी खोलो।`,
    opening: (n: string) => `${n} खोल रही हूँ।`,
    revealed: (n: string) => `${n} को फ़ाइंडर में दिखा रही हूँ।`,
    failed: (n: string) => `मैं ${n} नहीं खोल पाई।`,
    unsupported: 'मैं फ़ाइलें सिर्फ़ Mac पर खोज सकती हूँ।',
  },
  te: {
    none: (q: string) => `${q} అనే ఫైల్ దొరకలేదు.`,
    one: (n: string) => `${n} దొరికింది. ఓపెన్ ఇట్ అని చెప్పండి.`,
    many: (c: number, q: string) => `${q} కోసం ${c} ఫైల్స్ దొరికాయి. ఫస్ట్ ఓపెన్ అని చెప్పండి.`,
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

  let files: FoundFile[] = [];
  let unsupported = false;
  try {
    const res = await fetch(`${API}/v1/files/find?q=${encodeURIComponent(query)}&limit=5`);
    if (res.status === 501) unsupported = true;
    else if (res.ok) files = ((await res.json()) as { files?: FoundFile[] }).files ?? [];
  } catch {
    files = [];
  }
  if (!isCurrent()) return true;

  if (unsupported) {
    await speak(SAY[lang].unsupported, lang);
    return true;
  }
  if (files.length === 0) {
    set({ visible: true, query, files: [], opening: -1 });
    hideLater(3500);
    await speak(SAY[lang].none(query), lang);
    return true;
  }
  set({ visible: true, query, files, opening: -1 });
  hideLater(SHOW_MS);
  await speak(files.length === 1 ? SAY[lang].one(files[0].name) : SAY[lang].many(files.length, query), lang);
  return true;
}

/** Handles "open it" / "open the second one" while results are on screen. */
export async function handleResultCommand(text: string, lang: Lang, isCurrent: () => boolean): Promise<boolean> {
  if (!snapshot.visible || snapshot.files.length === 0) return false;
  const cmd = parseResultCommand(text);
  if (!cmd) return false;
  const file = snapshot.files[cmd.index - 1];
  if (!file) return false;

  set({ ...snapshot, opening: cmd.index - 1 });
  hideLater(SHOW_MS);
  let how: 'opened' | 'revealed' | null = null;
  try {
    const res = await fetch(`${API}/v1/files/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: file.path, reveal: cmd.reveal }),
    });
    if (res.ok) how = ((await res.json()) as { how?: 'opened' | 'revealed' }).how ?? 'opened';
  } catch {
    how = null;
  }
  if (!isCurrent()) return true;
  if (how) hideLater(1800);
  else set({ ...snapshot, opening: -1 });
  await speak(how === 'revealed' ? SAY[lang].revealed(file.name) : how ? SAY[lang].opening(file.name) : SAY[lang].failed(file.name), lang);
  return true;
}
