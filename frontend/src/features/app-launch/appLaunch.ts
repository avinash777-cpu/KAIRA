import { useSyncExternalStore } from 'react';
import { ttsController } from '../voice/tts';
import { parseOpenApp } from './parseOpenApp';
import { siteUrl } from '../actions/openSite';

const API = (import.meta.env?.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');

const MIN_SHOW_MS = 1200;

export type AppLaunchPhase = 'showing' | 'opening' | 'done' | 'failed';

export interface AppLaunchSnapshot {
  readonly visible: boolean;
  readonly name: string;
  readonly phase: AppLaunchPhase;
  readonly iconUrl: string | null;
}

const HIDDEN: AppLaunchSnapshot = Object.freeze({ visible: false, name: '', phase: 'showing', iconUrl: null });
let snapshot: AppLaunchSnapshot = HIDDEN;
const listeners = new Set<() => void>();
let hideTimer: ReturnType<typeof setTimeout> | null = null;

function set(next: AppLaunchSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function hideLater(ms: number): void {
  if (hideTimer) clearTimeout(hideTimer);
  hideTimer = setTimeout(() => set(HIDDEN), ms);
}

export function useAppLaunch(): AppLaunchSnapshot {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => snapshot,
    () => snapshot,
  );
}

const SAY = {
  en: { opening: (n: string) => `Opening ${n}.`, missing: (n: string) => `I couldn't find an app called ${n}. To look for a file, say find ${n}.`, failed: (n: string) => `I couldn't open ${n}.` },
  hi: { opening: (n: string) => `${n} खोल रही हूँ।`, missing: (n: string) => `मुझे इस कंप्यूटर पर ${n} नहीं मिला।`, failed: (n: string) => `मैं ${n} नहीं खोल पाई।` },
  te: { opening: (n: string) => `${n} ఓపెన్ చేస్తున్నాను.`, missing: (n: string) => `ఈ కంప్యూటర్‌లో ${n} దొరకలేదు.`, failed: (n: string) => `${n} ఓపెన్ చేయలేకపోయాను.` },
} as const;

type Lang = keyof typeof SAY;

async function speak(text: string, lang: Lang): Promise<void> {
  ttsController.feed(text, lang);
  await ttsController.finish();
}

/**
 * Handles "open <app>". Returns false when the text is not an open request.
 * Order: icon pop-up, KAIRA says "Opening <app>", then the app opens.
 * `isCurrent` turns false when the user interrupts, which stops the launch.
 */
export async function handleOpenApp(
  text: string,
  lang: Lang,
  isCurrent: () => boolean,
): Promise<boolean> {
  const spoken = parseOpenApp(text);
  if (!spoken) return false;

  let name: string | null = null;
  // Only a clear "no such app" may turn into a website; a failed lookup may not.
  let noSuchApp = false;
  // "open the Amazon website" names a site even if an app is called Amazon.
  const wantsSite = /\s(?:website|web site|site)$/i.test(spoken);
  try {
    const res = await fetch(`${API}/v1/apps/resolve?name=${encodeURIComponent(spoken)}`);
    noSuchApp = res.status === 404;
    if (res.ok && !wantsSite) name = ((await res.json()) as { name?: string }).name ?? null;
  } catch {
    name = null;
  }
  if (!isCurrent()) return true;

  if (!name && (noSuchApp || wantsSite)) {
    console.log('[KAIRA voice] handled by: website');
    const announced = speak(SAY[lang].opening(spoken), lang);
    let shown = false;
    try {
      const res = await fetch(`${API}/v1/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'url', url: siteUrl(spoken) }),
      });
      shown = ((await res.json()) as { result?: string }).result === 'done';
    } catch {
      shown = false;
    }
    await announced;
    if (!shown && isCurrent()) await speak(SAY[lang].failed(spoken), lang);
    return true;
  }

  if (!name) {
    set({ visible: true, name: spoken, phase: 'failed', iconUrl: null });
    hideLater(2200);
    await speak(SAY[lang].missing(spoken), lang);
    return true;
  }

  const shownAt = Date.now();
  set({ visible: true, name, phase: 'showing', iconUrl: `${API}/v1/apps/icon?name=${encodeURIComponent(name)}` });
  const announced = speak(SAY[lang].opening(name), lang);
  // Let the build-up play out, without making the app wait for the voice.
  const wait = MIN_SHOW_MS - (Date.now() - shownAt);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (!isCurrent()) {
    set(HIDDEN);
    return true;
  }

  set({ ...snapshot, phase: 'opening' });
  let opened = false;
  try {
    const res = await fetch(`${API}/v1/apps/open`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    opened = res.ok;
  } catch {
    opened = false;
  }
  if (opened) {
    set({ ...snapshot, phase: 'done' });
    hideLater(1300);
  } else {
    set({ ...snapshot, phase: 'failed' });
    hideLater(2200);
    if (isCurrent()) await speak(SAY[lang].failed(name), lang);
  }
  await announced;
  return true;
}
