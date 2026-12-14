/** Recognises "Kaira shut down" in English, Hindi and Telugu. */
const FILLER = /^(?:(?:hey|ok|okay)\s+)?(?:(?:kaira|kyra|kira|kara|kyrah|cairo|kiara|keira|kayra|kyla|tara)[\s,.!]+)?(?:(?:please|can you|could you)\s+)*/i;
const TRAILING = /[\s,]+(?:(?:kaira|kyra|kira|kara)|please|now)$/i;
const COMMAND =
  /^(?:(?:shut|shot)\s*(?:down|town|done|dawn)(?:[\s,.]+shut\s*down)*(?:\s+the\s+system)?|power\s+off|go\s+offline)(?:\s+(?:yourself|ho\s+ja(?:o|iye)?|kar(?:o|\s+do)?|ch[a-z]*))?$|^band\s+ho\s+ja(?:o|iye)?$|^(?:शटडाउन|शट\s*डाउन|बंद)(?:\s+[\p{L}\p{M}]+){0,2}$|^(?:షట్\s*డౌన్)(?:\s+[\p{L}\p{M}]+)?$/iu;

export function parseShutdown(text: string): boolean {
  const cleaned = text
    .replace(/[\u200b-\u200d]/g, '')
    .replace(/-/g, ' ')
    .trim()
    .replace(/[.!?।,]+$/u, '')
    .replace(FILLER, '')
    .replace(TRAILING, '')
    .trim();
  return COMMAND.test(cleaned);
}
