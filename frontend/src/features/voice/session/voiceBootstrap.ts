import { mic } from '../audio/mic';
import { voiceSession } from './VoiceController';

export type VoiceBootstrapStatus = 'idle' | 'starting' | 'running' | 'needs_gesture';

let status: VoiceBootstrapStatus = 'idle';
let cachedSnapshot: { readonly status: VoiceBootstrapStatus } = { status };
const subscribers = new Set<() => void>();
let bootstrapped = false;
let gestureBound = false;

function setStatus(next: VoiceBootstrapStatus): void {
  if (status === next) return;
  status = next;
  cachedSnapshot = { status };
  for (const callback of subscribers) callback();
}

export function subscribeVoiceBootstrap(callback: () => void): () => void {
  subscribers.add(callback);
  return () => subscribers.delete(callback);
}

export function getVoiceBootstrapSnapshot(): { readonly status: VoiceBootstrapStatus } {
  return cachedSnapshot;
}

function isHearing(): boolean {
  return mic.isRunning() && mic.isMicReady() && mic.getContext()?.state === 'running';
}

function armGestureRetry(): void {
  if (gestureBound || typeof window === 'undefined') return;
  gestureBound = true;

  const retry = async () => {
    window.removeEventListener('pointerdown', retry);
    window.removeEventListener('keydown', retry);
    window.removeEventListener('touchstart', retry);
    gestureBound = false;

    try {
      const started = await mic.start();
      if (started && isHearing()) {
        await voiceSession.startWakeWord();
        setStatus('running');
        return;
      }
    } catch (err) {
      console.error('[KAIRA voice] Voice enable failed:', err instanceof Error ? err.message : 'unknown');
    }

    setStatus('needs_gesture');
    armGestureRetry();
  };

  window.addEventListener('pointerdown', retry, { once: true, passive: true });
  window.addEventListener('keydown', retry, { once: true, passive: true });
  window.addEventListener('touchstart', retry, { once: true, passive: true });
}

export async function startVoiceBootstrap(): Promise<void> {
  if (bootstrapped) return;
  bootstrapped = true;
  setStatus('starting');

  try {
    const startPromise = voiceSession.startWakeWord();
    const gestureTimer = window.setTimeout(() => {
      if (isHearing()) return;
      setStatus('needs_gesture');
      armGestureRetry();
    }, 2000);

    try {
      await startPromise;
    } finally {
      window.clearTimeout(gestureTimer);
    }

    if (isHearing()) {
      setStatus('running');
      return;
    }
    setStatus('needs_gesture');
    armGestureRetry();
  } catch (err) {
    console.error('[KAIRA voice] Voice start failed:', err instanceof Error ? err.message : 'unknown');
    setStatus('needs_gesture');
    armGestureRetry();
  }
}
