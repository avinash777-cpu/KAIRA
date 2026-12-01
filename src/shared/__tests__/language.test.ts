import { describe, expect, it } from 'vitest';
import {
  countScriptChars,
  detectLanguage,
  isLang,
  localeForLang,
} from '../language';
import {
  isValidProsody,
  isValidVoice,
  parseVoiceOverrides,
  resolveVoice,
  TTS_SAMPLE_SENTENCES,
  VOICE_ALLOWLIST,
  VOICE_CONFIGS,
  VOICE_MAP,
  voiceConfigFor,
  voiceLocale,
} from '../voices';

describe('detectLanguage', () => {
  it('detects Telugu script', () => {
    expect(detectLanguage('నమస్కారం, నేను కైరా.')).toBe('te');
  });

  it('detects Devanagari script', () => {
    expect(detectLanguage('नमस्ते, मैं कैरा हूँ।')).toBe('hi');
  });

  it('defaults Latin text to English', () => {
    expect(detectLanguage('Hello, I am Kaira.')).toBe('en');
  });

  it('picks the dominant script in a mixed reply', () => {
    expect(detectLanguage('Hello नमस्ते नमस्ते')).toBe('hi');
    expect(detectLanguage('Hello hello నమస్కారం')).toBe('en');
  });

  it('treats punctuation and emoji as neutral', () => {
    expect(detectLanguage('!? 123 ... 😀')).toBe('en');
    expect(countScriptChars('!? 123 ... 😀')).toEqual({ te: 0, hi: 0 });
  });

  it('detects romanized Telugu typed in Latin letters', () => {
    expect(detectLanguage('naku bore ga vundhi em anna pani cheppu')).toBe('te');
    expect(detectLanguage('naku bore ga vundhi naku em anna pani cheppu')).toBe('te');
    expect(detectLanguage('naku bore ga undi')).toBe('te');
    expect(detectLanguage('Solar system gurunchi neeku telisina facts cheappu.')).toBe('te');
    expect(detectLanguage('Hyderabad gurinchi rendu vaakyalalu cheppandi')).toBe('te');
  });

  it('detects romanized Telugu words by their common endings', () => {
    expect(detectLanguage('aa vishayam gurunchi cheppu')).toBe('te');
    expect(detectLanguage('nuvvu em chestunnanu')).toBe('te');
  });

  it('detects romanized Hindi typed in Latin letters', () => {
    expect(detectLanguage('mujhe bahut bore ho raha hai, kuch kaam batao')).toBe('hi');
    expect(detectLanguage('mera kaam batao')).toBe('hi');
  });

  it('detects short romanized Hindi requests', () => {
    expect(detectLanguage('agentic ai ke barame 5 facts batavo')).toBe('hi');
    expect(detectLanguage('solar system ke baare mein btao')).toBe('hi');
  });

  it('ignores Hindi/Telugu shared words so they carry no signal', () => {
    expect(detectLanguage('pani ga ki ka ko se lo ni')).toBe('en');
  });

  it('keeps plain English English', () => {
    expect(detectLanguage('what time is it')).toBe('en');
    expect(detectLanguage('I am bored, give me some tasks')).toBe('en');
  });

  it('validates language tags', () => {
    expect(isLang('te')).toBe(true);
    expect(isLang('hi')).toBe(true);
    expect(isLang('en')).toBe(true);
    expect(isLang('fr')).toBe(false);
    expect(isLang(undefined)).toBe(false);
  });

  it('maps languages to locales', () => {
    expect(localeForLang('te')).toBe('te-IN');
    expect(localeForLang('hi')).toBe('hi-IN');
    expect(localeForLang('en')).toBe('en-IN');
  });
});

describe('voice mapping', () => {
  it('maps each language to the bright young-adult female voice', () => {
    expect(VOICE_MAP.te).toBe('te-IN-ShrutiNeural');
    expect(VOICE_MAP.hi).toBe('hi-IN-SwaraNeural');
    expect(VOICE_MAP.en).toBe('en-US-JennyNeural');
    expect(VOICE_CONFIGS.en).toEqual({
      voice: 'en-US-JennyNeural',
      rate: '+10%',
      pitch: '+6%',
      volume: '+0%',
    });
    expect(VOICE_CONFIGS.hi).toMatchObject({ rate: '+10%', pitch: '-1Hz' });
    expect(VOICE_CONFIGS.te).toMatchObject({ rate: '+10%', pitch: '+3Hz' });
    expect(VOICE_CONFIGS.en.voice).not.toBe('en-US-AnaNeural');
  });

  it('only exposes allowlisted voices', () => {
    expect(VOICE_ALLOWLIST.size).toBe(12);
    expect(isValidVoice('en-US-AnaNeural')).toBe(false);
    expect(isValidVoice('te-IN-ShrutiNeural')).toBe(true);
    expect(isValidVoice('te-IN-MohanNeural')).toBe(true);
    expect(isValidVoice('hi-IN-MadhurNeural')).toBe(true);
  });

  it('falls back for unknown voices but accepts allowlisted ones', () => {
    expect(resolveVoice('en', 'en-US-AriaNeural')).toBe('en-US-AriaNeural');
    expect(resolveVoice('en', 'evil-voice')).toBe('en-US-JennyNeural');
    expect(resolveVoice('te', 'hi-IN-SwaraNeural')).toBe('hi-IN-SwaraNeural');
  });

  it('validates prosody overrides in the -30%..+30% range', () => {
    expect(isValidProsody('+10%')).toBe(true);
    expect(isValidProsody('-30%')).toBe(true);
    expect(isValidProsody('+31%')).toBe(false);
    expect(isValidProsody('10')).toBe(false);
    expect(isValidProsody('default')).toBe(true);
  });

  it('parses overrides defensively and merges them with defaults', () => {
    expect(parseVoiceOverrides('not json')).toEqual({});
    expect(
      parseVoiceOverrides(
        JSON.stringify({ en: { voice: 'en-GB-SoniaNeural', rate: '+4%', pitch: '+99%' } }),
      ),
    ).toEqual({ en: { voice: 'en-GB-SoniaNeural', rate: '+4%' } });
    expect(
      voiceConfigFor('en', { en: { voice: 'en-GB-LibbyNeural', rate: '+2%' } }),
    ).toEqual({
      voice: 'en-GB-LibbyNeural',
      rate: '+2%',
      pitch: '+6%',
      volume: '+0%',
    });
  });

  it('uses the voice locale for Edge', () => {
    expect(voiceLocale('en-US-JennyNeural', 'en')).toBe('en-US');
    expect(voiceLocale('te-IN-ShrutiNeural', 'te')).toBe('te-IN');
    expect(voiceLocale('bogus', 'hi')).toBe('hi-IN');
  });

  it('keeps a natural sample sentence per language', () => {
    expect(TTS_SAMPLE_SENTENCES.en).toContain("I'm so happy");
    expect(TTS_SAMPLE_SENTENCES.hi).toContain('नमस्ते');
    expect(TTS_SAMPLE_SENTENCES.te).toContain('నమస్కారం');
  });
});
