/** Recognises "find my resume" style requests, and "open the second one" follow-ups. */

const FILLER = /^(?:hey\s+)?(?:kaira|kyra|kira|kara)[\s,]+/i;
const POLITE = /^(?:please\s+)?(?:can you\s+|could you\s+)?/i;
const MARKER = '(?:files?|documents?|docs?|pdfs?|folders?|spreadsheets?|presentations?|photos?|images?|pictures?|videos?|sheets?)';
const EN_VERB = new RegExp(
  `^(?:find|locate|search\\s+for|look\\s+for|show\\s+(?:me\\s+)?all|list(?:\\s+all)?|where(?:'s|\\s+is|\\s+are))\\s+(?:me\\s+)?(?:(?:my|the|a|an)\\s+)?(.+?)$`,
  'i',
);
const TAIL_MARKER = new RegExp(`\\s+${MARKER}(?:\\s+(?:named|called)\\s+.+)?$`, 'i');
const HEAD_MARKER = new RegExp(`^${MARKER}\\s+(?:named|called)\\s+`, 'i');
const HI = /^(?:(?:meri|mera|मेरी|मेरा)\s+)?(.+?)\s+(?:(?:file|folder|फाइल|फ़ाइल|फोल्डर)\s+)?(?:dhund|dhoond|khoj|ढूं|ढूँ|खोज)[\p{L}\p{M}]*(?:\s+(?:do|दो|karo|कर[\p{L}\p{M}]*|दीजिए))?$/iu;
const TE = /^(.+?)\s+(?:(?:file|folder|ఫైల్)\s+)?(?:వెతుక[\p{L}\p{M}]*|(?:find|search)\s+ch[\p{L}\p{M}]*)$/iu;
const BAD = /^(?:it|this|that|out|me|something|anything|answer|way|time)$/i;

function clean(raw: string): string | null {
  const q = raw
    .replace(HEAD_MARKER, '')
    .replace(/^(?:(?:my|the|a|an)\s+)/i, '')
    .replace(TAIL_MARKER, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!q || q.length > 60 || q.split(' ').length > 5 || BAD.test(q)) return null;
  return q;
}

/** The file name to search for, or null when the text is not a file search. */
export function parseFindFile(text: string): string | null {
  const t = text.trim().replace(/[.!?।,]+$/u, '').replace(FILLER, '').replace(POLITE, '').trim();
  if (!t) return null;

  const en = EN_VERB.exec(t);
  if (en) {
    const body = en[1];
    const verb = /^where/i.test(t);
    const hasMy = /^(?:find|locate|search\s+for|look\s+for|where(?:'s|\s+is|\s+are))\s+(?:me\s+)?my\s+/i.test(t);
    const hasMarker = new RegExp(`(?:^|\\s)${MARKER}(?:\\s|$)`, 'i').test(body);
    // "find the capital of France" is a question; a file search names a file or says "my".
    if ((hasMarker || (hasMy && !verb)) && !/\b(?:capital|weather|news|price|meaning|recipe|restaurant|near me)\b/i.test(body)) {
      return clean(body);
    }
    if (hasMarker || /^(?:(?:my|the)\s+)?(?:resume|cv|biodata)$/i.test(body)) return clean(body);
    return null;
  }
  const other = HI.exec(t) ?? TE.exec(t);
  if (other) {
    const myPrefix = /^(?:meri|mera|मेरी|मेरा)\s/i.test(t);
    const marker = /(?:\s|^)(?:file|folder|फाइल|फ़ाइल|फोल्डर|ఫైల్)(?:\s|$)/iu.test(t);
    if (myPrefix || marker) return clean(other[1]);
  }
  return null;
}

const ORDINALS: Readonly<Record<string, number>> = {
  it: 1, that: 1, this: 1, first: 1, '1st': 1, one: 1, second: 2, '2nd': 2, two: 2, third: 3, '3rd': 3, three: 3,
  fourth: 4, '4th': 4, four: 4, fifth: 5, '5th': 5, five: 5,
  sixth: 6, six: 6, seventh: 7, seven: 7, eighth: 8, eight: 8, ninth: 9, nine: 9, tenth: 10, ten: 10,
  eleventh: 11, eleven: 11, twelfth: 12, twelve: 12,
};

export interface ResultCommand {
  /** 1-based position in the results list. */
  index: number;
  reveal: boolean;
}

/** "Open it", "open the second one", "show number 3 in Finder". */
export function parseResultCommand(text: string): ResultCommand | null {
  const t = text.trim().toLowerCase().replace(/[.!?।,]+$/u, '').replace(FILLER, '').replace(POLITE, '').trim();
  const m = /^(open|show|reveal|select|choose|pick|number|no\.?)?\s*(?:the\s+)?(?:(?:number|no\.?|result)\s*)?(it|that|this|first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|1[0-2]|[1-9])(?:\s+(?:one|file|result))?(\s+in\s+finder)?$/.exec(t);
  if (!m) return null;
  const index = ORDINALS[m[2]] ?? Number(m[2]);
  if (!index) return null;
  // Without a verb only a clear number or position counts: "it", "this" or "one" alone is just talk.
  if (!m[1] && /^(?:it|that|this|one)$/.test(m[2])) return null;
  return { index, reveal: m[1] === 'reveal' || Boolean(m[3]) };
}
