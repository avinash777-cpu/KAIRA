import { TTS_MAX_SENTENCE_CHARS, TTS_MIN_SENTENCE_WORDS } from '../config';

const TERMINATORS = new Set(['.', '!', '?', '।']);
const ABBREVIATIONS = new Set([
  'dr', 'mr', 'mrs', 'ms', 'prof', 'sr', 'jr', 'st', 'vs', 'etc', 'eg', 'ie',
  'no', 'fig', 'approx', 'dept', 'est', 'inc', 'ltd', 'co', 'jan', 'feb',
  'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
]);

export interface SentenceSplitOptions {
  minWords?: number;
  maxChars?: number;
}

function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function lastWordBefore(text: string, index: number): string {
  const match = text.slice(0, index).match(/(\S+)$/);
  return match?.[1] ?? '';
}

function isAbbreviation(token: string): boolean {
  const lower = token.toLowerCase().replace(/[.!?।]+$/, '');
  if (ABBREVIATIONS.has(lower)) return true;
  if (/^\p{L}$/u.test(token)) return true;
  return /^(?:\p{L}\.)+\p{L}$/u.test(token);
}

function splitLongSentence(text: string, maxChars: number): string[] {
  if (Array.from(text).length <= maxChars) return [text];
  const parts: string[] = [];
  let current = '';
  for (const word of text.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word;
    if (Array.from(candidate).length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) parts.push(current);
    if (Array.from(word).length <= maxChars) {
      current = word;
      continue;
    }
    const chars = Array.from(word);
    for (let offset = 0; offset < chars.length; offset += maxChars) {
      parts.push(chars.slice(offset, offset + maxChars).join(''));
    }
    current = '';
  }
  if (current) parts.push(current);
  return parts.length > 0 ? parts : [text];
}

export function splitSentences(text: string, options: SentenceSplitOptions = {}): string[] {
  const minWords = options.minWords ?? TTS_MIN_SENTENCE_WORDS;
  const maxChars = options.maxChars ?? TTS_MAX_SENTENCE_CHARS;
  if (typeof text !== 'string') return [];

  const source = text.replace(/\r\n?/g, '\n').trim();
  if (!source) return [];

  const raw: string[] = [];
  let start = 0;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (char === '\n') {
      const piece = source.slice(start, index).trim();
      if (piece) raw.push(piece);
      start = index + 1;
      continue;
    }
    if (!TERMINATORS.has(char)) continue;

    let end = index + 1;
    while (end < source.length && TERMINATORS.has(source[end])) end += 1;
    const next = source[end];
    if (next !== undefined && !/\s/.test(next)) {
      index = end - 1;
      continue;
    }

    const token = lastWordBefore(source, index);
    if (char === '.' && isAbbreviation(token)) {
      index = end - 1;
      continue;
    }

    const piece = source.slice(start, end).trim();
    if (piece) raw.push(piece);
    start = end;
    index = end - 1;
  }

  const tail = source.slice(start).trim();
  if (tail) raw.push(tail);
  if (raw.length === 0) return [];

  const merged: string[] = [];
  let carry = '';
  for (const piece of raw) {
    const sentence = carry ? `${carry} ${piece}` : piece;
    carry = '';
    if (wordCount(sentence) < minWords) {
      carry = sentence;
      continue;
    }
    merged.push(sentence);
  }
  if (carry) {
    if (merged.length > 0) merged[merged.length - 1] = `${merged[merged.length - 1]} ${carry}`;
    else merged.push(carry);
  }

  return merged.flatMap((sentence) => splitLongSentence(sentence, maxChars)).filter(Boolean);
}

export interface CompleteSentenceSplit {
  sentences: string[];
  rest: string;
}

export function splitCompleteSentences(
  text: string,
  options: SentenceSplitOptions = {},
): CompleteSentenceSplit {
  const minWords = options.minWords ?? TTS_MIN_SENTENCE_WORDS;
  const source = typeof text === 'string' ? text.replace(/\r\n?/g, '\n') : '';
  if (!source) return { sentences: [], rest: '' };

  let boundary = -1;
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (!TERMINATORS.has(char)) continue;

    let end = index + 1;
    while (end < source.length && TERMINATORS.has(source[end])) end += 1;
    const next = source[end];
    if (next === undefined || !/\s/.test(next)) {
      index = end - 1;
      continue;
    }

    const token = lastWordBefore(source, index);
    if (char === '.' && isAbbreviation(token)) {
      index = end - 1;
      continue;
    }

    boundary = end;
    index = end - 1;
  }

  if (boundary < 0) return { sentences: [], rest: source };
  const head = source.slice(0, boundary).trim();
  if (!head || wordCount(head) < minWords) return { sentences: [], rest: source };

  return {
    sentences: splitSentences(head, options),
    rest: source.slice(boundary),
  };
}
