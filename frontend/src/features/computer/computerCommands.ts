import { ttsController } from '../voice/tts';

const API = (import.meta.env?.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');

const PLACE = /\b(desktop|documents|downloads|pictures|music|movies|home(?: folder)?|applications)\b/i;
const LIST = /\b(?:what(?:'s| is| are)|list|tell me|show me|name|names|read|which|how many|what all)\b/i;
const THINGS = /\b(?:folders?|files?|things|stuff|items|inside|on|in|contents?)\b/i;

/** "What are the folders on my desktop", "list my downloads", "what's on my desktop". */
export function parseListFolder(text: string): string | null {
  const t = text.trim();
  const place = PLACE.exec(t)?.[1]?.toLowerCase().replace(/ folder$/, '');
  if (!place || !LIST.test(t) || !THINGS.test(t)) return null;
  if (/\b(?:open|launch|start|find|search|delete|remove|move|rename)\b/i.test(t)) return null;
  return place;
}

const join = (names: string[]): string => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

async function speak(text: string, lang: 'en' | 'hi' | 'te'): Promise<void> {
  ttsController.feed(text, lang);
  await ttsController.finish();
}

export async function handleListFolder(text: string, lang: 'en' | 'hi' | 'te', isCurrent: () => boolean): Promise<boolean> {
  const place = parseListFolder(text);
  return place ? listFolderNow(place, lang, isCurrent) : false;
}

export async function listFolderNow(place: string, lang: 'en' | 'hi' | 'te', isCurrent: () => boolean): Promise<boolean> {
  let said: string;
  try {
    const res = await fetch(`${API}/v1/computer/list?where=${encodeURIComponent(place)}`);
    if (!res.ok) throw new Error(String(res.status));
    const l = (await res.json()) as { place: string; folders: string[]; files: string[]; totalFolders: number; totalFiles: number };
    const parts: string[] = [];
    if (l.totalFolders) parts.push(`${l.totalFolders} ${l.totalFolders === 1 ? 'folder' : 'folders'}: ${join(l.folders.slice(0, 12))}${l.totalFolders > 12 ? ' and more' : ''}`);
    if (l.totalFiles) parts.push(`${l.totalFiles} ${l.totalFiles === 1 ? 'file' : 'files'}${l.totalFolders ? '' : `: ${join(l.files.slice(0, 8))}`}`);
    said = parts.length ? `Your ${l.place} has ${parts.join(', and ')}.` : `Your ${l.place} is empty.`;
  } catch {
    said = `I couldn't read your ${place}. macOS may need to allow Terminal to access that folder.`;
  }
  if (isCurrent()) await speak(said, lang);
  return true;
}
