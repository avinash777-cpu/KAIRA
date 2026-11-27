/** Local, user-driven persistence. Never fabricated — only what the user actually sets. */

const GOALS_KEY = 'study.goals.v1';
const SECONDS_KEY = 'study.seconds.v1';
const NOTES_KEY = 'notes.v1';

export interface StudyGoal { text: string; done: boolean }
export interface Note { id: string; text: string; at: number }

export function loadGoals(): StudyGoal[] {
  try {
    const raw = localStorage.getItem(GOALS_KEY);
    if (raw) return JSON.parse(raw) as StudyGoal[];
  } catch { /* corrupted → empty */ }
  return [];
}

export function saveGoals(goals: StudyGoal[]) {
  try { localStorage.setItem(GOALS_KEY, JSON.stringify(goals)); } catch { /* quota */ }
}

export function loadStudySeconds(): number {
  const n = Number(localStorage.getItem(SECONDS_KEY));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

export function saveStudySeconds(sec: number) {
  try { localStorage.setItem(SECONDS_KEY, String(Math.max(0, Math.floor(sec)))); } catch { /* quota */ }
}

export function loadNotes(): Note[] {
  try {
    const raw = localStorage.getItem(NOTES_KEY);
    if (raw) return JSON.parse(raw) as Note[];
  } catch { /* corrupted → empty */ }
  return [];
}

export function saveNotes(notes: Note[]) {
  try { localStorage.setItem(NOTES_KEY, JSON.stringify(notes)); } catch { /* quota */ }
}

export function clearAllLocalData() {
  try {
    localStorage.removeItem(GOALS_KEY);
    localStorage.removeItem(SECONDS_KEY);
    localStorage.removeItem(NOTES_KEY);
  } catch { /* noop */ }
}

/* Same-tab change notifications (storage events only fire across tabs). */
const bus = new EventTarget();
export function notifyLocal(key: string) {
  bus.dispatchEvent(new CustomEvent(key));
}
export function onLocal(key: string, fn: () => void): () => void {
  const handler = () => fn();
  bus.addEventListener(key, handler);
  return () => bus.removeEventListener(key, handler);
}

export function formatHMS(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
