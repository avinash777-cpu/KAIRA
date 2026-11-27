import { HALLUCINATION_PHRASES } from '../config';

function normalize(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isHallucinatedText(text: string): boolean {
  const normalized = normalize(text);
  if (!normalized) return true;
  if (!/[\p{L}\p{N}]/u.test(normalized)) return true;

  for (const candidate of HALLUCINATION_PHRASES) {
    const phrase = normalize(candidate);
    if (!phrase) continue;
    if (normalized === phrase) return true;
    if (phrase.includes(' ') && normalized.startsWith(`${phrase} `)) return true;
  }

  return false;
}
