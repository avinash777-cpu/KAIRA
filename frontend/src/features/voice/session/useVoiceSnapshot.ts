import { useSyncExternalStore } from 'react';
import { voiceSession } from './VoiceController';
import type { VoiceSnapshot } from './types';

export function useVoiceSnapshot(): VoiceSnapshot {
  return useSyncExternalStore(
    voiceSession.subscribe.bind(voiceSession),
    voiceSession.getSnapshot.bind(voiceSession),
    voiceSession.getSnapshot.bind(voiceSession)
  );
}