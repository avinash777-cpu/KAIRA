/** Recognises "open Spotify" style requests in English, Hindi and Telugu. */

const FILLER = /^(?:hey\s+)?(?:kaira|kyra|kira|kara)[\s,]+/i;
const EN_PREFIX = /^(?:please\s+)?(?:can you\s+|could you\s+)?(?:open|launch|start|run)\s+(?:up\s+)?(?:the\s+)?(.+?)(?:\s+(?:app|application|please))*$/i;
const HI_SUFFIX = /^(.+?)\s+(?:ko\s+)?(?:खोलो|खोलिए|खोलना|खोल दो|खोल दीजिए|ओपन करो|ओपन कीजिए|ओपन कर दो|kholo|kholiye|open karo|open kijiye|open kar do)$/iu;
const HI_PREFIX = /^(?:open|ओपन)\s+(.+?)\s+(?:karo|kijiye|करो|कीजिए)$/iu;
const TE_SUFFIX = /^(.+?)\s+(?:ఓపెన్ చేయి|ఓపెన్ చెయ్యి|ఓపెన్ చేయండి|తెరవండి|తెరువు|open cheyyi|open cheyandi|open chey)$/iu;
const BAD_NAME = /^(?:it|this|that|the|a|an|my|up|door|file|folder|window|tab|link|website)$/i;

export function parseOpenApp(text: string): string | null {
  const cleaned = text
    .trim()
    .replace(/[.!?।,]+$/u, '')
    .replace(FILLER, '')
    .trim();
  if (!cleaned) return null;
  const match = HI_PREFIX.exec(cleaned) ?? EN_PREFIX.exec(cleaned) ?? HI_SUFFIX.exec(cleaned) ?? TE_SUFFIX.exec(cleaned);
  const name = match?.[1]?.replace(/\s+/g, ' ').trim();
  if (!name || name.length > 40 || name.split(' ').length > 4 || BAD_NAME.test(name)) return null;
  return name;
}
