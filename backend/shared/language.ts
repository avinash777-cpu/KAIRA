/**
 * Shared language detection for speech synthesis. Used by both the backend
 * (to pick a default voice) and the frontend (to chunk mixed-language replies).
 *
 * Detection is script-first: Telugu and Devanagari are unambiguous Unicode
 * blocks. Latin-only text is checked against a small set of high-signal
 * romanized Hindi/Telugu function words so a typed question can reach the same
 * language as the same question spoken through STT (which transcribes to the
 * native script). Everything else is treated as English.
 */

export type Lang = 'te' | 'hi' | 'en';

export const LANGS: readonly Lang[] = ['te', 'hi', 'en'];

const TELUGU_MIN = 0x0c00;
const TELUGU_MAX = 0x0c7f;
const DEVANAGARI_MIN = 0x0900;
const DEVANAGARI_MAX = 0x097f;

/** High-signal romanized Telugu function words (no ambiguous English lookalikes). */
const TELUGU_ROMAN_MARKERS: ReadonlySet<string> = new Set([
  'meeru', 'miru', 'nuvvu', 'nuvu', 'nenu', 'memu', 'manam', 'vaallu', 'vallu',
  'naaku', 'naku', 'mee', 'unnanu', 'unnaru', 'unnavu', 'unnava', 'unna', 'undi', 'vundi',
  'unnadi', 'unnadu', 'enti', 'emi', 'emiti', 'ento', 'ela', 'ekkada', 'ekkadiki',
  'eppudu', 'enduku', 'endhuku', 'evaru', 'ledu', 'ledhu', 'kaadu', 'avunu',
  'kavali', 'kavale', 'ravali', 'povali', 'cheppu', 'cheappu', 'cheppandi', 'chepandi',
  'cheyyi', 'cheyandi', 'cheyyandi', 'neeku', 'nikku', 'telisina', 'thelisina', 'telisi',
  'gurunchi', 'gurichi',
  'chalu', 'chaalu', 'chala', 'chaala', 'bagunna', 'bagunnara', 'baagunna',
  'telusu', 'teliyadu', 'matladu', 'matladandi', 'vinandi', 'chudandi', 'chudu',
  'ayindi', 'ayyindi', 'avutundi', 'vachindi', 'kaani', 'kani', 'emaina', 'emayina',
  'ikkada', 'akkada', 'konchem', 'koncham', 'tappakunda', 'ippudu', 'ipudu',
  'manchi', 'gurinchi', 'kosam', 'ichchandi', 'ivvandi', 'pettandi', 'teesukondi',
  'chesi', 'chesadu', 'chesaru', 'chesindi', 'ayipoyindi', 'vasthundi', 'veluthundi',
  'roju', 'ninna', 'reepu', 'abbai', 'ammai', 'garu', 'andi', 'kuda', 'kooda',
]);

/** High-signal romanized Hindi function words (no ambiguous English lookalikes). */
const HINDI_ROMAN_MARKERS: ReadonlySet<string> = new Set([
  'hai', 'hain', 'hoon', 'nahi', 'nahin', 'kya', 'kyaa', 'kaise', 'kaisa', 'kaisi',
  'kaun', 'kahan', 'kahaan', 'mujhe', 'mujhko', 'mujhse', 'aap', 'aapka', 'aapki',
  'aapke', 'aapse', 'tum', 'tumhara', 'tumhari', 'tumse', 'mera', 'meri', 'main',
  'hum', 'humara', 'hamara', 'hamari',
  'karna', 'karo', 'kijiye', 'kiya', 'kiye', 'raha', 'rahi', 'rahe', 'aur', 'lekin',
  'kyun', 'kyon', 'kyunki', 'achha', 'accha', 'bahut', 'thoda', 'chahiye', 'chaiye',
  'batao', 'bataiye', 'bataao', 'samjho', 'samjhao', 'samajh', 'samjha', 'theek', 'thik',
  'bilkul', 'matlab', 'muje', 'krna', 'kro', 'pooch', 'puchh',
  'yahan', 'wahan', 'koi', 'koyi', 'zaroori', 'zaruri', 'kaam', 'baat', 'waqt',
  'samay', 'paise', 'paisa', 'khana', 'ghar', 'iska', 'uska', 'inka', 'unka',
  'isko', 'usko', 'jaise', 'jaisa', 'jaisi', 'wala', 'wali', 'wale', 'bhi', 'sirf',
  'kuchh', 'kuch', 'abhi', 'liye', 'saath', 'bina', 'baje', 'bajay',
  'barame', 'baare', 'baarein', 'batavo', 'btao', 'batado', 'batana', 'bataen',
  'bataye', 'sunao', 'samjhaiye', 'dijiye', 'dedo',
]);

/** Words shared by romanized Hindi and Telugu; they carry no signal. */
const ROMANIZED_SHARED: ReadonlySet<string> = new Set([
  'pani', 'ga', 'ki', 'ka', 'ko', 'se', 'lo', 'ni',
]);

export interface ScriptCounts {
  te: number;
  hi: number;
}

export function countScriptChars(text: string): ScriptCounts {
  let te = 0;
  let hi = 0;
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp >= TELUGU_MIN && cp <= TELUGU_MAX) te += 1;
    else if (cp >= DEVANAGARI_MIN && cp <= DEVANAGARI_MAX) hi += 1;
  }
  return { te, hi };
}

/** Common Telugu romanization endings that are rare in English. */
const TELUGU_ROMAN_SUFFIXES: readonly string[] = [
  'nchi', 'nchu', 'tundi', 'tunnanu', 'tunnaru', 'tunnadi', 'pudu', 'uthundi',
];

function hasTeluguRomanSuffix(token: string): boolean {
  return token.length >= 5 && TELUGU_ROMAN_SUFFIXES.some((suffix) => token.endsWith(suffix));
}

/** Count romanized Hindi/Telugu function words in Latin-only text. */
function countRomanMarkers(text: string): ScriptCounts {
  let te = 0;
  let hi = 0;
  for (const token of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    if (ROMANIZED_SHARED.has(token)) continue;
    if (TELUGU_ROMAN_MARKERS.has(token) || hasTeluguRomanSuffix(token)) te += 1;
    if (HINDI_ROMAN_MARKERS.has(token)) hi += 1;
  }
  return { te, hi };
}

/**
 * Dominant script wins. Latin letters count toward English. When the text has
 * no Indic script at all, romanized Hindi/Telugu markers can still resolve the
 * turn so typed input matches the voice path (which transcribes native script).
 */
export function detectLanguage(text: string): Lang {
  const { te, hi } = countScriptChars(text);
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  if (te > hi && te > latin) return 'te';
  if (hi > te && hi > latin) return 'hi';
  if (te === 0 && hi === 0) {
    const roman = countRomanMarkers(text);
    if (roman.te > roman.hi) return 'te';
    if (roman.hi > roman.te) return 'hi';
  }
  return 'en';
}

export function localeForLang(lang: Lang): string {
  return `${lang}-IN`;
}

export function isLang(value: unknown): value is Lang {
  return value === 'te' || value === 'hi' || value === 'en';
}
