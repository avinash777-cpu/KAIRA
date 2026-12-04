import { useSyncExternalStore } from 'react';
import { ttsController } from '../voice2/tts';
import { parseShutdown } from './parseShutdown';

/**
 * boot -> dark -> lights -> on, then shutdown -> off.
 * The phase is mirrored to <html data-boot> so CSS can switch the dashboard on.
 */
export type PowerPhase = 'boot' | 'dark' | 'lights' | 'on' | 'shutdown' | 'off';

const canAnimate = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.WebGL2RenderingContext !== 'undefined' &&
  new URLSearchParams(window.location.search).get('boot') !== 'off';

let phase: PowerPhase = canAnimate() ? 'boot' : 'on';
const listeners = new Set<() => void>();

function mirror(): void {
  if (typeof document !== 'undefined') document.documentElement.dataset.boot = phase;
}
mirror();

export function setPowerPhase(next: PowerPhase): void {
  phase = next;
  mirror();
  for (const listener of listeners) listener();
}

export function usePowerPhase(): PowerPhase {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => phase,
    () => phase,
  );
}

const SAY = { en: 'Shutting down. Goodbye.', hi: 'बंद हो रही हूँ। अलविदा।', te: 'షట్ డౌన్ అవుతున్నాను. బై.' } as const;

/** Handles "shut down". Closes only the KAIRA screen; the servers keep running. */
export async function handleShutdown(
  text: string,
  lang: keyof typeof SAY,
  isCurrent: () => boolean,
): Promise<boolean> {
  if (!parseShutdown(text)) return false;
  if (phase === 'shutdown' || phase === 'off') return true;
  ttsController.feed(SAY[lang], lang);
  await ttsController.finish();
  if (isCurrent()) setPowerPhase(canAnimate() ? 'shutdown' : 'off');
  return true;
}
