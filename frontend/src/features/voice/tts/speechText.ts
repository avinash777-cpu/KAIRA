import { countScriptChars } from '../../../../../backend/shared/language';

export type SpeechLang = 'en' | 'hi' | 'te';

/**
 * Picks the voice language for one sentence. A voice cannot read another
 * language's script, so Hindi/Telugu script decides the voice even when the
 * turn was classed differently. An English turn keeps the English voice for a
 * mostly Latin sentence that only quotes a few native words.
 */
export function speechLangFor(sentence: string, replyLang: SpeechLang | null): SpeechLang {
  const { te, hi } = countScriptChars(sentence);
  if (te === 0 && hi === 0) return replyLang ?? 'en';
  const script: SpeechLang = te >= hi ? 'te' : 'hi';
  if (replyLang !== 'en') return script;
  const latin = (sentence.match(/[A-Za-z]/g) ?? []).length;
  return te + hi >= latin ? script : 'en';
}

const CONNECTORS: Readonly<Record<SpeechLang, ReadonlySet<string>>> = {
  en: new Set(['but', 'because', 'while', 'although', 'though', 'so', 'if', 'when', 'which', 'who']),
  hi: new Set(['लेकिन', 'क्योंकि', 'इसलिए', 'अगर', 'तो', 'जब', 'फिर', 'पर']),
  te: new Set(['కానీ', 'ఎందుకంటే', 'అందుకే', 'అయితే', 'తర్వాత', 'ముందు', 'లేదా']),
};

const TERMINAL_RE = /[.!?।…](?:["'”’)\]]*)$/;
const SUFFIX_RE = /([.!?।…]+(?:["'”’)\]]*))$/;

function replaceUrls(text: string): string {
  return text.replace(/\b(?:https?:\/\/|www\.)[^\s<>()]+/gi, (match) => {
    const trailing = /[.,;:!?]+$/.exec(match)?.[0] ?? '';
    return `link${trailing}`;
  });
}

export function sanitizeSpeechText(text: string): string {
  if (typeof text !== 'string' || !text) return '';
  let output = text;
  output = output.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  output = output.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1 link');
  output = replaceUrls(output);
  output = output.replace(/&amp;/gi, ' and ');
  output = output.replace(/&/g, ' and ');
  output = output.replace(/[`*#]/g, '');
  output = output.replace(/^[ \t]*[-–—•]\s+/gm, '');
  output = output.replace(/[ \t]+/g, ' ');
  output = output.replace(/\s*\n\s*/g, ' ');
  output = output.replace(/\s+([,.;:!?।])/g, '$1');
  return output.trim();
}

function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function bareWord(token: string): string {
  return token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

export function addClauseCommas(sentence: string, lang: SpeechLang): string {
  if (wordCount(sentence) <= 14) return sentence;
  const suffix = SUFFIX_RE.exec(sentence)?.[1] ?? '';
  const core = suffix ? sentence.slice(0, -suffix.length) : sentence;
  const words = core.split(/\s+/);
  const connectors = CONNECTORS[lang];
  let added = 0;

  for (let index = 1; index < words.length && added < 2; index += 1) {
    const token = words[index];
    if (/[,;:–—-]$/.test(token)) continue;
    const bare = bareWord(token);
    const key = lang === 'en' ? bare.toLowerCase() : bare;
    if (!connectors.has(key)) continue;
    const previous = words[index - 1];
    if (/[,;:–—-]$/.test(previous)) continue;
    words[index - 1] = `${previous},`;
    added += 1;
  }

  return `${words.join(' ')}${suffix}`;
}

export function ensureSentencePunctuation(sentence: string, lang: SpeechLang): string {
  const trimmed = sentence.trim();
  if (!trimmed) return '';
  if (TERMINAL_RE.test(trimmed)) return trimmed;
  return `${trimmed}${lang === 'en' ? '.' : '।'}`;
}

export function finalizeSpeechSentence(sentence: string, lang: SpeechLang): string {
  return ensureSentencePunctuation(addClauseCommas(sentence.trim(), lang), lang);
}
