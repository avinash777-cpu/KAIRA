/**
 * Very common English words used as a sanity check on forced-English Whisper
 * passes. A forced `language=en` transcription of non-English speech usually
 * yields Latin-script gibberish or transliteration, so a low hit ratio is
 * strong evidence that the English candidate should not win.
 */

const WORDS = [
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'allow', 'almost',
  'already', 'also', 'always', 'am', 'an', 'and', 'another', 'answer', 'any',
  'appointment', 'are', 'around', 'ask', 'at', 'away', 'back', 'be', 'because',
  'become', 'been', 'before', 'begin', 'being', 'believe', 'below', 'best',
  'better', 'between', 'big', 'both', 'bring', 'broken', 'build', 'but', 'buy',
  'by', 'call', 'came', 'can', "can't", 'carry', 'change', 'check', 'clean',
  'close', 'cloud', 'cloudy', 'come', 'consider', 'continue', 'cook', 'could',
  'create', 'cut', 'dance', 'date', 'day', 'decide', 'define', 'delete', 'did',
  "didn't", 'die', 'do', 'does', "doesn't", "don't", 'done', 'down', 'draw',
  'drink', 'drive', 'each', 'early', 'eat', 'email', 'english', 'even',
  'evening', 'every', 'everything', 'excuse', 'expect', 'explain', 'fall',
  'false', 'feel', 'few', 'find', 'fine', 'finish', 'finished', 'first',
  'follow', 'for', 'found', 'from', 'full', 'get', 'give', 'go', 'going',
  'gone', 'good', 'goodbye', 'got', 'great', 'grow', 'had', 'happen', 'has',
  'have', 'he', 'hear', 'hello', 'help', 'her', 'here', 'hers', 'hi', 'hide',
  'him', 'hindi', 'his', 'hold', 'home', 'hour', 'how', 'however', 'i',
  "i'd", "i'll", "i'm", "i've", 'if', 'in', 'include', 'into', 'is', 'it',
  "it's", 'its', 'jump', 'just', 'keep', 'kill', 'kind', 'know', 'language',
  'last', 'late', 'later', 'lead', 'learn', 'least', 'leave', 'less', 'let',
  "let's", 'let', 'light', 'lights', 'like', 'listen', 'little', 'live',
  'long', 'look', 'lose', 'lot', 'louder', 'love', 'made', 'make', 'many',
  'may', 'maybe', 'me', 'mean', 'meaning', 'meet', 'meeting', 'message',
  'might', 'minute', 'month', 'more', 'morning', 'most', 'move', 'much',
  'music', 'must', 'mute', 'my', 'name', 'near', 'need', 'never', 'new',
  'next', 'night', 'no', 'not', 'nothing', 'now', 'number', 'of', 'off',
  'offer', 'often', 'ok', 'okay', 'on', 'once', 'one', 'only', 'open', 'or',
  'other', 'our', 'out', 'over', 'own', 'pass', 'pause', 'pay', 'people',
  'phone', 'place', 'play', 'please', 'previous', 'provide', 'pull', 'push',
  'put', 'question', 'quiet', 'quieter', 'quite', 'rain', 'raise', 'rather',
  'reach', 'read', 'ready', 'really', 'remember', 'reminder', 'remove',
  'repeat', 'report', 'require', 'resume', 'right', 'run', 'said', 'same',
  'save', 'say', 'schedule', 'search', 'second', 'see', 'seem', 'sell',
  'send', 'serve', 'set', 'she', 'should', 'show', 'sing', 'sit', 'sleep',
  'so', 'some', 'something', 'sometimes', 'song', 'soon', 'sorry', 'speak',
  'spend', 'stand', 'start', 'stay', 'still', 'stop', 'study', 'such',
  'suggest', 'sunny', 'sure', 'take', 'talk', 'teach', 'telugu', 'tell',
  'temperature', 'test', 'than', 'thank', 'thanks', 'that', "that's", 'the',
  'their', 'them', 'then', 'there', 'these', 'they', 'thing', 'think', 'this',
  'those', 'though', 'through', 'time', 'timer', 'to', 'today', 'together',
  'tomorrow', 'too', 'took', 'top', 'toward', 'translate', 'true', 'try',
  'turn', 'two', 'under', 'understand', 'until', 'unmute', 'up', 'update',
  'us', 'use', 'very', 'visit', 'volume', 'wait', 'wake', 'walk', 'want',
  'was', 'wash', 'watch', 'way', 'we', 'weather', 'week', 'welcome', 'well',
  'went', 'were', 'what', "what's", 'when', 'where', 'whether', 'which',
  'while', 'who', 'why', 'will', 'win', 'with', 'within', 'without', "won't",
  'work', 'working', 'would', 'write', 'wrong', 'year', 'yes', 'yesterday',
  'yet', 'you', "you'll", "you're", 'your', 'yours',
] as const;

export const ENGLISH_COMMON_WORDS: ReadonlySet<string> = new Set(WORDS);

export interface EnglishWordStats {
  totalWords: number;
  hits: number;
  ratio: number;
}

function isCommonWord(token: string): boolean {
  if (ENGLISH_COMMON_WORDS.has(token)) return true;
  const apostrophe = token.indexOf("'");
  if (apostrophe > 0) return ENGLISH_COMMON_WORDS.has(token.slice(0, apostrophe));
  return false;
}

/** Fraction of Latin-alphabet words that appear in the common-word list. */
export function englishWordStats(text: string): EnglishWordStats {
  const tokens = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (tokens.length === 0) return { totalWords: 0, hits: 0, ratio: 0 };
  let hits = 0;
  for (const token of tokens) {
    if (isCommonWord(token)) hits += 1;
  }
  return { totalWords: tokens.length, hits, ratio: hits / tokens.length };
}
