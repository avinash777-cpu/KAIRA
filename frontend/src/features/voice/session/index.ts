export { VOICE_STATES } from './types';
export { voiceSession } from './VoiceController';

import { voiceSession } from './VoiceController';
import type { CommandLang } from './types';

export function setVoiceCommandHandler(handler: (text: string, lang?: CommandLang) => void): void {
  voiceSession.setCommandHandler(handler);
}

export function useVoiceSession(): { state: string } {
  return { state: voiceSession.getSnapshot().state };
}