/** Recognises "open Spotify" style requests in English, Hindi and Telugu. */

const FILLER = /^(?:hey\s+)?(?:kaira|kyra|kira|kara)[\s,]+/i;
const EN_PREFIX = /^(?:please\s+)?(?:can you\s+|could you\s+)?(?:open|launch|start|run)\s+(?:up\s+)?(?:the\s+)?(.+?)(?:\s+(?:app|application|please))*$/i;
// Speech recognition spells Hindi/Telugu in Latin letters in many ways
// (cheyyi, cheay, chey, karo, kar do), so verbs are matched by their stem.
const HI_SUFFIX = /^(.+?)\s+(?:ko\s+)?(?:खोल[\p{L}\p{M}]*(?:\s+(?:दो|दीजिए))?|ओपन\s+(?:कर|की)[\p{L}\p{M}]*(?:\s+(?:दो|दीजिए))?|khol[\p{L}\p{M}]*|(?:open|opan)\s+(?:kar|kr|kij)[\p{L}\p{M}]*(?:\s+do)?)$/iu;
const HI_PREFIX = /^(?:open|ओपन)\s+(.+?)\s+(?:kar|kr|kij|कर|की)[\p{L}\p{M}]*(?:\s+(?:do|दो|दीजिए))?$/iu;
const TE_SUFFIX = /^(.+?)\s+(?:ఓపెన్\s*(?:చే|చె)[\p{L}\p{M}]*|తెర[\p{L}\p{M}]*|(?:open|opan)\s+ch[\p{L}\p{M}]*)$/iu;
const BAD_NAME = /^(?:it|this|that|the|a|an|my|up|door|file|folder|window|tab|link|website)$/i;

export function parseOpenApp(text: string): string | null {
  const cleaned = text
    .trim()
    .replace(/\s+(?:for me|right now|now|again|up)$/i, '')
    .replace(/[.!?।,]+$/u, '')
    .replace(FILLER, '')
    .trim();
  if (!cleaned) return null;
  const match = HI_PREFIX.exec(cleaned) ?? EN_PREFIX.exec(cleaned) ?? HI_SUFFIX.exec(cleaned) ?? TE_SUFFIX.exec(cleaned);
  const name = match?.[1]?.replace(/\s+/g, ' ').trim();
  if (!name || name.length > 40 || name.split(' ').length > 4 || BAD_NAME.test(name)) return null;
  return name;
}
