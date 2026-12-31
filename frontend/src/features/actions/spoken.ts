/** Strips what surrounds a command: the wake word as speech-to-text spells it, and politeness. */
export function spokenCommand(raw: string): string {
  return raw.trim()
    .replace(/^(?:(?:hey|hi|ok|okay)[\s,]+)?(?:kaira|kyra|kira|kara|kiara|cairo|कायरा|కైరా)(?=[\s,.!]|$)[\s,.!]*/iu, '')
    .replace(/^(?:(?:please|now|can you|could you|would you|i want you to|i want to)[\s,]+)+/i, '')
    .replace(/[.!?।]+$/u, '')
    .replace(/(?:[\s,]+(?:please|for me|right now|now))+$/i, '')
    .trim();
}
