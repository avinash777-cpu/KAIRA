import { describe, expect, it } from 'vitest';
import { siteUrl } from './openSite';
import { parseAction } from './actions';

describe('websites by name', () => {
  it('uses the listed address, otherwise searches', () => {
    expect(siteUrl('the GitHub website')).toBe('https://github.com');
    expect(siteUrl('Flipkart')).toBe('https://www.google.com/search?q=flipkart');
    expect(siteUrl('evil.com/a b')).toBe('https://www.google.com/search?q=evil.com%2Fa%20b');
  });

  it('keeps web search and file search apart', () => {
    expect(parseAction('search for cricket score')).toEqual({ type: 'url', url: 'https://www.google.com/search?q=cricket%20score' });
    for (const said of ['search for my resume', 'search for the tax documents', 'find resume', 'search this page']) {
      expect(parseAction(said)).toBeNull();
    }
  });
});
