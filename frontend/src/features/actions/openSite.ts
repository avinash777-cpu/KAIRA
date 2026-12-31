/**
 * "open <name>" when no app has that name. The table and its rule (a listed name
 * goes to that site's root, no address is ever guessed from a name) follow
 * Freefall's open_sites.py (MIT). An unlisted name is searched on Google.
 */
const SITES: Record<string, string> = {
  youtube: 'https://youtube.com',
  github: 'https://github.com',
  gmail: 'https://mail.google.com',
  'google drive': 'https://drive.google.com',
  'google docs': 'https://docs.google.com',
  'google maps': 'https://maps.google.com',
  wikipedia: 'https://wikipedia.org',
  reddit: 'https://reddit.com',
  linkedin: 'https://linkedin.com',
};

export function siteUrl(name: string): string {
  const key = name.trim().toLowerCase().replace(/^the\s+/, '').replace(/\s+(?:website|web\s+site|site)$/, '').replace(/\s+/g, ' ');
  return SITES[key] ?? `https://www.google.com/search?q=${encodeURIComponent(key)}`;
}
