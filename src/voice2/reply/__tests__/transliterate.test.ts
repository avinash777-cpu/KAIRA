import { describe, it, expect } from 'vitest';
import { polishLatinDisplay, transliterateToLatin } from '../transliterate';

describe('transliterateToLatin — Hindi', () => {
  it('romanizes a common greeting', () => {
    expect(transliterateToLatin('नमस्ते')).toBe('namaste');
  });

  it('drops the inherent word-final schwa', () => {
    expect(transliterateToLatin('धन्यवाद')).toBe('dhanyavaad');
  });

  it('handles matras and word boundaries', () => {
    expect(transliterateToLatin('आज मौसम कैसा है')).toBe('aaj mausam kaisaa hai');
  });

  it('keeps long vowels', () => {
    expect(transliterateToLatin('किताब')).toBe('kitaab');
  });

  it('romanizes conjuncts', () => {
    expect(transliterateToLatin('भारत')).toBe('bhaarat');
  });

  it('romanizes multiple words', () => {
    expect(transliterateToLatin('मेरा नाम')).toBe('meraa naam');
  });
});

describe('transliterateToLatin — Telugu', () => {
  it('romanizes a common greeting', () => {
    expect(transliterateToLatin('నమస్తే')).toBe('namaste');
  });

  it('keeps inherent vowels at word end', () => {
    expect(transliterateToLatin('ధన్యవాదాలు')).toBe('dhanyavaadaalu');
  });

  it('handles matras', () => {
    expect(transliterateToLatin('రాముడు')).toBe('raamudu');
  });

  it('romanizes a language name', () => {
    expect(transliterateToLatin('తెలుగు')).toBe('telugu');
  });

  it('romanizes a day word', () => {
    expect(transliterateToLatin('ఈరోజు')).toBe('iiroju');
  });

  it('romanizes a short sentence', () => {
    expect(transliterateToLatin('మీరు ఎలా ఉన్నారు')).toBe('miiru elaa unnaaru');
  });
});

describe('transliterateToLatin — passthrough', () => {
  it('leaves Latin text, digits, and punctuation unchanged', () => {
    expect(transliterateToLatin('Hello 123!')).toBe('Hello 123!');
  });

  it('transliterates only the Indic part of mixed text', () => {
    expect(transliterateToLatin('KAIRA: नमस्ते!')).toBe('KAIRA: namaste!');
  });
});

describe('transliterateToLatin — danda mapping', () => {
  it('maps a Devanagari danda to a full stop', () => {
    expect(transliterateToLatin('नमस्ते।')).toBe('namaste.');
    expect(transliterateToLatin('नमस्ते। नमस्ते')).toBe('namaste. namaste');
  });

  it('maps the double danda to a full stop', () => {
    expect(transliterateToLatin('नमस्ते॥')).toBe('namaste.');
  });

  it('maps danda in Telugu lines and never emits a pipe', () => {
    const latin = transliterateToLatin('నమస్తే। మళ్ళీ');
    expect(latin).not.toContain('|');
    expect(latin.startsWith('namaste. ')).toBe(true);
  });

  it('keeps ? ! , . ; : unchanged', () => {
    expect(transliterateToLatin('नमस्ते? हाँ!')).toBe('namaste? haan!');
  });
});

describe('polishLatinDisplay', () => {
  it('capitalizes sentence starts and closes the line with a full stop', () => {
    expect(polishLatinDisplay('hello world. this is kaira')).toBe('Hello world. This is kaira.');
  });

  it('keeps existing punctuation and capitalizes each sentence', () => {
    expect(polishLatinDisplay('hello, how are you? i am fine!')).toBe(
      'Hello, how are you? I am fine!',
    );
  });

  it('treats each line as its own sentence', () => {
    expect(polishLatinDisplay('first line\nsecond line')).toBe('First line.\nSecond line.');
  });

  it('detects Hindi questions from the marker list', () => {
    expect(polishLatinDisplay('aap kaise hain')).toBe('Aap kaise hain?');
    expect(polishLatinDisplay('kaam khatam. ab kya karein')).toBe(
      'Kaam khatam. Ab kya karein?',
    );
  });

  it('detects Telugu questions from the marker list', () => {
    expect(polishLatinDisplay('nuvvu ela unnaru')).toBe('Nuvvu ela unnaru?');
    expect(polishLatinDisplay('time entha')).toBe('Time entha?');
  });

  it('trusts a ? in the native text', () => {
    expect(polishLatinDisplay('mujhe kuch batao', true)).toBe('Mujhe kuch batao?');
  });

  it('does not turn plain statements into questions', () => {
    expect(polishLatinDisplay('what time is it')).toBe('What time is it.');
    expect(polishLatinDisplay('i am fine')).toBe('I am fine.');
  });
});
