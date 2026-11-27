import { useSyncExternalStore } from 'react';
import { voiceSession } from './VoiceController';
import { getVoiceBootstrapSnapshot, subscribeVoiceBootstrap } from './voiceBootstrap';
import { STATE_LABELS, STATE_COLORS } from '../config';

let cachedLabel: { label: string; color: string; error: string | null } | null = null;
let cachedSnapRef: ReturnType<typeof voiceSession.getSnapshot> | null = null;
let cachedBootstrapStatus: string | null = null;

function subscribe(callback: () => void): () => void {
  const unsubscribeVoice = voiceSession.subscribe(callback);
  const unsubscribeBootstrap = subscribeVoiceBootstrap(callback);
  return () => {
    unsubscribeVoice();
    unsubscribeBootstrap();
  };
}

function getLabelSnapshot(): { label: string; color: string; error: string | null } {
  const snap = voiceSession.getSnapshot();
  const bootstrapStatus = getVoiceBootstrapSnapshot().status;
  if (cachedLabel && snap === cachedSnapRef && bootstrapStatus === cachedBootstrapStatus) {
    return cachedLabel;
  }

  const label = bootstrapStatus === 'needs_gesture'
    ? 'CLICK TO ENABLE VOICE'
    : STATE_LABELS[snap.state] ?? snap.state;
  const color = bootstrapStatus === 'needs_gesture'
    ? '#FFA11F'
    : STATE_COLORS[snap.state] ?? STATE_COLORS.SLEEPING;
  const error = snap.sttError ?? snap.captureError;
  cachedLabel = { label, color, error };
  cachedSnapRef = snap;
  cachedBootstrapStatus = bootstrapStatus;
  return cachedLabel;
}

export function useVoiceStateLabel(): { label: string; color: string; error: string | null } {
  return useSyncExternalStore(subscribe, getLabelSnapshot, getLabelSnapshot);
}
