import { useSyncExternalStore } from 'react';
import { ttsController } from '../voice/tts';

const API = (import.meta.env?.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');
export const SCREEN_CLOSE_MS = 700;

export interface ScreenSnapshot {
  readonly phase: 'hidden' | 'reading' | 'done' | 'closing';
  readonly image: string;
  readonly size: string;
  readonly title: string;
  readonly summary: string;
  readonly app: string;
  readonly windows: string;
  readonly flagged: string;
}

interface Reading { title: string; summary: string; app?: string; windows?: string; flagged?: string }

const HIDDEN: ScreenSnapshot = Object.freeze({ phase: 'hidden', image: '', size: '', title: '', summary: '', app: '', windows: '', flagged: '' });
let snapshot: ScreenSnapshot = HIDDEN;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(next: ScreenSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

export function useScreenView(): ScreenSnapshot {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => snapshot,
    () => snapshot,
  );
}

export const getScreenSnapshot = (): ScreenSnapshot => snapshot;

export function dismissScreen(): void {
  if (snapshot.phase === 'hidden' || snapshot.phase === 'closing') return;
  if (timer) clearTimeout(timer);
  set({ ...snapshot, phase: 'closing' });
  timer = setTimeout(() => set(HIDDEN), SCREEN_CLOSE_MS);
}

const ASK = [
  /\bwhat(?:'?s| is| do you see)\b.*\b(?:on )?(?:my |the )?screen\b/i,
  /\b(?:tell me|describe|read|look at|check|see)\b.*\b(?:my|the) screen\b/i,
  /\bscreen\s+(?:pe|par|lo)\b.*(?:kya|em|enti)/i,
  /स्क्रीन.*(?:क्या|बताओ)/u,
  /స్క్రీన్.*(?:ఏం|ఏమి|చెప్పు)/u,
];

// Any sentence about what is "on my screen" is a question for the screen reader,
// e.g. "names of folders on my screen" or "is there an error on screen".
// "read screen", "what is in screen", "screen padho", with or without "my".
const LOOSE = /\b(?:read|describe|check|see|look at|explain|summari[sz]e|what(?:'?s| is))\b[^.?!]{0,20}\bscreen\b|\bscreen\b.{0,12}\b(?:padh[a-z]*|chadu[a-z]*|read)\b/i;
const ON_SCREEN = /\b(?:on|in|at|from)\s+(?:my\s+|the\s+|this\s+|your\s+)?screen\b|\bmy screen\b/i;
const NOT_A_QUESTION = /\b(?:brightness|lock|saver|record(?:ing)?|share|sharing|timeout|resolution|mirror|off|sleep)\b/i;

export const isScreenQuestion = (text: string): boolean =>
  ASK.some((re) => re.test(text)) || ([LOOSE, ON_SCREEN].some((re) => re.test(text)) && !NOT_A_QUESTION.test(text));

const SAY = {
  en: { looking: 'Let me look.', desktop: 'I can only see your screen from the desktop app.', failed: "I couldn't read your screen.", busy: 'The screen reader is busy right now. Please ask again in a minute.', permission: 'I need Screen Recording permission in System Settings.' },
  hi: { looking: 'देखती हूँ।', desktop: 'मैं आपकी स्क्रीन सिर्फ़ डेस्कटॉप ऐप से देख सकती हूँ।', failed: 'मैं आपकी स्क्रीन नहीं पढ़ पाई।', busy: 'स्क्रीन रीडर अभी व्यस्त है, थोड़ी देर बाद पूछिए।', permission: 'मुझे स्क्रीन रिकॉर्डिंग की अनुमति चाहिए।' },
  te: { looking: 'చూస్తున్నాను.', desktop: 'డెస్క్‌టాప్ యాప్ నుంచే మీ స్క్రీన్ చూడగలను.', failed: 'మీ స్క్రీన్ చదవలేకపోయాను.', busy: 'స్క్రీన్ రీడర్ ఇప్పుడు బిజీగా ఉంది, కాసేపటి తర్వాత అడగండి.', permission: 'నాకు స్క్రీన్ రికార్డింగ్ అనుమతి కావాలి.' },
} as const;

type Lang = keyof typeof SAY;

async function speak(text: string, lang: Lang): Promise<void> {
  ttsController.feed(text, lang);
  await ttsController.finish();
}

/** Takes a screenshot and answers `asked` about it (or describes it when empty). */
export async function lookAtScreen(lang: Lang, isCurrent: () => boolean, asked: string): Promise<void> {
  const desktop = window.kairaDesktop;
  if (!desktop) return speak(SAY[lang].desktop, lang);
  if (timer) clearTimeout(timer);
  set(HIDDEN);
  const shot = await desktop.captureScreen().catch(() => null);
  if (!isCurrent()) return undefined;
  if (!shot) return speak(SAY[lang].permission, lang);

  const size = `${shot.width}×${shot.height}`;
  set({ ...HIDDEN, phase: 'reading', image: shot.image, size });
  const announced = speak(SAY[lang].looking, lang);
  let reading: Reading | null = null;
  let busy = false;
  try {
    const res = await fetch(`${API}/v1/screen`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: shot.image, lang, question: asked }),
    });
    if (res.ok) reading = await res.json();
    else busy = ((await res.json().catch(() => null)) as { error?: { code?: string } } | null)?.error?.code === 'screen_busy';
  } catch {
    reading = null;
  }
  await announced;
  if (!isCurrent()) { dismissScreen(); return undefined; }
  if (!reading) {
    dismissScreen();
    return speak(busy ? SAY[lang].busy : SAY[lang].failed, lang);
  }
  const { title, summary, app = '', windows = '', flagged = '' } = reading;
  set({ phase: 'done', image: shot.image, size, title, summary, app, windows, flagged });
  await speak(reading.summary, lang);
  if (snapshot.summary === reading.summary) timer = setTimeout(dismissScreen, 15_000);
  return undefined;
}

/** "What's on my screen", and "read it", "look again", "close" while the panel is up. */
export async function handleScreen(text: string, lang: Lang, isCurrent: () => boolean): Promise<boolean> {
  const open = snapshot.phase === 'done';
  const short = text.trim().toLowerCase().replace(/^(?:hey\s+)?kaira[\s,]+/, '').replace(/[.!?]+$/, '');
  if (open && /^(?:close(?: it)?|cancel|never ?mind)$/.test(short)) { dismissScreen(); return true; }
  if (open && /^(?:read (?:it|that)(?: aloud| again)?|say (?:it|that) again)$/.test(short)) {
    await speak(snapshot.summary, lang);
    return true;
  }
  if (!isScreenQuestion(text) && !(open && /^look again$/.test(short))) return false;
  await lookAtScreen(lang, isCurrent, open && /^look again$/.test(short) ? '' : text);
  return true;
}
