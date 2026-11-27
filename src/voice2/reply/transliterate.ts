/**
 * Display-only transliteration for Indic scripts.
 *
 * The HUD shows Latin letters so the conversation stays readable for users who
 * cannot read Devanagari or Telugu. Speech synthesis is unaffected: it keeps
 * using the native text. The mapping is deterministic and lossy — it is not a
 * scholarly IAST/ISO transliteration, only a consistent romanization.
 *
 * Latin letters, digits, and punctuation pass through unchanged. Hindi words
 * drop the inherent word-final schwa (so "नमस्ते" reads "namaste"); Telugu keeps
 * its inherent vowels.
 */

type ScriptKey = 'hi' | 'te';

const DEVANAGARI_VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ii', 'उ': 'u', 'ऊ': 'uu',
  'ऋ': 'ri', 'ॠ': 'rii', 'ऌ': 'li', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o',
  'औ': 'au', 'ऍ': 'e', 'ऑ': 'o', 'ऎ': 'e', 'ऒ': 'o',
};

const DEVANAGARI_CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l', 'ऱ': 'r', 'ऩ': 'n',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'r',
  'ढ़': 'rh', 'फ़': 'f', 'य़': 'y',
};

const DEVANAGARI_MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ii', 'ु': 'u', 'ू': 'uu', 'ृ': 'ri',
  'ॄ': 'rii', 'ॢ': 'li', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ॉ': 'o', 'ॅ': 'e', 'ॆ': 'e', 'ॊ': 'o',
};

const TELUGU_VOWELS: Record<string, string> = {
  'అ': 'a', 'ఆ': 'aa', 'ఇ': 'i', 'ఈ': 'ii', 'ఉ': 'u', 'ఊ': 'uu',
  'ఋ': 'ru', 'ౠ': 'ruu', 'ఌ': 'lu', 'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai',
  'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au',
};

const TELUGU_CONSONANTS: Record<string, string> = {
  'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'ng',
  'చ': 'ch', 'ఛ': 'chh', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'n',
  'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n',
  'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n',
  'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm',
  'య': 'y', 'ర': 'r', 'ల': 'l', 'వ': 'v', 'శ': 'sh',
  'ష': 'sh', 'స': 's', 'హ': 'h', 'ళ': 'l', 'ఱ': 'r',
};

const TELUGU_MATRAS: Record<string, string> = {
  'ా': 'aa', 'ి': 'i', 'ీ': 'ii', 'ు': 'u', 'ూ': 'uu', 'ృ': 'ru',
  'ౄ': 'ruu', 'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o',
  'ౌ': 'au', 'ౢ': 'lu', 'ౣ': 'luu',
};

interface ScriptTable {
  vowels: Record<string, string>;
  consonants: Record<string, string>;
  matras: Record<string, string>;
  virama: string;
  anusvara: string;
  candrabindu: string;
  visarga: string;
  nukta: string | null;
}

const TABLES: Record<ScriptKey, ScriptTable> = {
  hi: {
    vowels: DEVANAGARI_VOWELS,
    consonants: DEVANAGARI_CONSONANTS,
    matras: DEVANAGARI_MATRAS,
    virama: '्',
    anusvara: 'ं',
    candrabindu: 'ँ',
    visarga: 'ः',
    nukta: '़',
  },
  te: {
    vowels: TELUGU_VOWELS,
    consonants: TELUGU_CONSONANTS,
    matras: TELUGU_MATRAS,
    virama: '్',
    anusvara: 'ం',
    candrabindu: 'ఁ',
    visarga: 'ః',
    nukta: null,
  },
};

function scriptOf(ch: string): ScriptKey | null {
  const cp = ch.codePointAt(0) ?? 0;
  // Indic digits are digits; danda/double danda are handled as sentence stops
  // by transliterateToLatin before this function runs.
  if (cp >= 0x0964 && cp <= 0x096f) return null;
  if (cp >= 0x0900 && cp <= 0x097f) return 'hi';
  if (cp >= 0x0c66 && cp <= 0x0c6f) return null;
  if (cp >= 0x0c00 && cp <= 0x0c7f) return 'te';
  return null;
}

function transliterateRun(run: string[], script: ScriptKey): string {
  const table = TABLES[script];
  let out = '';
  let i = 0;

  while (i < run.length) {
    const ch = run[i];

    const vowel = table.vowels[ch];
    if (vowel !== undefined) {
      out += vowel;
      i += 1;
      continue;
    }

    const consonant = table.consonants[ch];
    if (consonant !== undefined) {
      out += consonant;
      i += 1;
      if (table.nukta !== null && run[i] === table.nukta) i += 1;
      const next = run[i];
      if (next === table.virama) {
        i += 1;
        continue;
      }
      const matra = next === undefined ? undefined : table.matras[next];
      if (matra !== undefined) {
        out += matra;
        i += 1;
        continue;
      }
      // Inherent vowel. Hindi drops it word-finally; Telugu keeps it.
      const atWordEnd = i >= run.length;
      if (!(script === 'hi' && atWordEnd)) out += 'a';
      continue;
    }

    if (ch === table.anusvara || ch === table.candrabindu) {
      out += 'n';
      i += 1;
      continue;
    }
    if (ch === table.visarga) {
      out += 'h';
      i += 1;
      continue;
    }
    // Virama, nukta, avagraha and unmapped marks carry no independent sound.
    i += 1;
  }

  return out;
}

export function transliterateToLatin(text: string): string {
  if (!text) return '';
  const codepoints = Array.from(text);
  let out = '';
  let i = 0;

  while (i < codepoints.length) {
    const ch = codepoints[i];
    // Devanagari danda and double danda become ordinary sentence stops.
    if (ch === '।' || ch === '॥') {
      out += '.';
      const next = codepoints[i + 1];
      if (next !== undefined && !/\s/.test(next)) out += ' ';
      i += 1;
      continue;
    }
    const script = scriptOf(ch);
    if (script === null) {
      out += ch;
      i += 1;
      continue;
    }
    const start = i;
    while (i < codepoints.length && scriptOf(codepoints[i]) === script) i += 1;
    out += transliterateRun(codepoints.slice(start, i), script);
  }

  return out;
}

const QUESTION_MARKERS: ReadonlySet<string> = new Set([
  'kya', 'kaise', 'kyun', 'kab', 'kahan', 'kaun', 'kitna',
  'enti', 'emi', 'ela', 'ekkada', 'eppudu', 'evaru', 'entha', 'enduku',
]);

const TERMINAL = /[.!?…]$/;
const SENTENCE_BREAK = /(^|[.!?…]\s+)([a-z])/g;

function isQuestionLine(line: string, nativeHadQuestion: boolean): boolean {
  if (nativeHadQuestion || line.includes('?') || line.includes('।')) return true;
  for (const token of line.toLowerCase().match(/[a-z]+/g) ?? []) {
    if (QUESTION_MARKERS.has(token)) return true;
  }
  return false;
}

function polishLine(line: string, nativeHadQuestion: boolean): string {
  if (!line.trim()) return line;
  const capitalized = line.replace(SENTENCE_BREAK, (_match, prefix: string, letter: string) =>
    `${prefix}${letter.toUpperCase()}`,
  );
  const question = isQuestionLine(capitalized, nativeHadQuestion);
  if (TERMINAL.test(capitalized)) {
    if (question && capitalized.endsWith('.')) {
      return `${capitalized.slice(0, -1)}?`;
    }
    return capitalized;
  }
  return `${capitalized}${question ? '?' : '.'}`;
}

/**
 * Display-only Latin polish for the HUD: capitalize sentence starts and close
 * each line with punctuation. Never applied to native text or TTS input.
 */
export function polishLatinDisplay(text: string, nativeHadQuestion = false): string {
  if (!text) return '';
  return text
    .split('\n')
    .map((line) => polishLine(line, nativeHadQuestion))
    .join('\n');
}
