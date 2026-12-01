import { describe, expect, it } from 'vitest';
import { speechLangFor } from '../speechText';

describe('speechLangFor', () => {
  it('uses the Hindi or Telugu voice for native script in an English turn', () => {
    expect(speechLangFor('एजेंटिक एआई खुद से फैसले ले सकती है।', 'en')).toBe('hi');
    expect(speechLangFor('సూర్యుడు మధ్యలో ఉంటాడు.', 'en')).toBe('te');
  });

  it('keeps the English voice when an English sentence quotes a native word', () => {
    expect(speechLangFor('The Hindi word for water is पानी.', 'en')).toBe('en');
  });

  it('follows the script when it differs from the turn language', () => {
    expect(speechLangFor('नमस्ते, आप कैसे हैं?', 'te')).toBe('hi');
  });

  it('keeps the turn language for sentences without native script', () => {
    expect(speechLangFor('WhatsApp Messenger.', 'hi')).toBe('hi');
    expect(speechLangFor('2026.', 'te')).toBe('te');
    expect(speechLangFor('Hello there.', null)).toBe('en');
  });

  it('keeps the Hindi voice for a Hindi sentence with English words', () => {
    expect(speechLangFor('आप WhatsApp Messenger Business इस्तेमाल करें।', 'hi')).toBe('hi');
  });
});
