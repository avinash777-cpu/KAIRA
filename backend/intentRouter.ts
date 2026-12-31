/**
 * Works out what a spoken sentence means ("pull up my CV", "what folders can you see")
 * so KAIRA is not tied to fixed phrases. It only chooses between a few known tasks;
 * it never produces a command, a path or code.
 */

import { INTENT_TARGETS } from './providers';

const DEFAULT_BASE = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_MODEL = 'nvidia/nemotron-3.5-lightning-30b-a3b';

export type Intent =
  | { intent: 'open_app'; app: string }
  | { intent: 'web'; site: 'youtube' | 'google'; query: string }
  | { intent: 'key'; key: string }
  | { intent: 'find_file'; query: string }
  | { intent: 'pick_file'; number: number }
  | { intent: 'file_panel'; action: 'next' | 'previous' | 'close' }
  | { intent: 'list_folder'; place: string }
  | { intent: 'screen'; question: string }
  | { intent: 'screen_panel'; action: 'read' | 'again' | 'close' }
  | { intent: 'chat' };

export interface IntentContext {
  filesOnScreen: number;
  screenPanelOpen: boolean;
}

const PLACES = ['desktop', 'documents', 'downloads', 'pictures', 'music', 'movies', 'applications', 'home'];
const CHAT: Intent = { intent: 'chat' };
const KEY_NAMES = ['new_tab', 'next_tab', 'previous_tab', 'refresh', 'zoom_in', 'zoom_out', 'page_up', 'page_down'];

const SYSTEM = `You route a voice command for a desktop assistant. Reply with ONE line of JSON and nothing else.
Choose the intent that matches what the user MEANS, however they phrase it, in any language.
Intents:
{"intent":"open_app","app":"<app name>"}  launch an application (Spotify, Chrome, WhatsApp, Notes...). Only for software, never for documents.
{"intent":"web","site":"youtube|google","query":"<what to search, empty to just open the site>"}  search or open YouTube or Google in the browser. A website is never an app or a file.
{"intent":"key","key":"new_tab|next_tab|previous_tab|refresh|zoom_in|zoom_out|page_up|page_down"}  control the browser.
{"intent":"find_file","query":"<words in the file name>"}  look for a document, PDF, photo, resume, invoice... on the computer.
{"intent":"pick_file","number":<n>}  choose result n from the file results already on screen (only if results are on screen).
{"intent":"file_panel","action":"next|previous|close"}  page through or dismiss the file results (only if results are on screen).
{"intent":"list_folder","place":"desktop|documents|downloads|pictures|music|movies|applications|home"}  list what is inside one of those folders on disk.
{"intent":"screen","question":"<the user's exact question about the screen>"}  anything about what is currently visible on the display: what is open, read or describe something shown, errors, names of things seen.
{"intent":"screen_panel","action":"read|again|close"}  read out, redo or dismiss the screen answer already shown (only if shown).
{"intent":"chat"}  everything else: questions, conversation, facts, advice, writing.
Rules: if unsure, choose chat. "open X" is always open_app, never find_file: files are only searched when the user says find, search, locate or asks where something is. Do not invent tasks.`;

function parse(raw: string, ctx: IntentContext): Intent {
  const found = /\{[\s\S]*?\}/.exec(raw.replace(/<think>[\s\S]*?<\/think>/g, ''));
  if (!found) return CHAT;
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(found[0]) as Record<string, unknown>;
  } catch {
    return CHAT;
  }
  const text = (v: unknown, max = 60): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  switch (data.intent) {
    case 'open_app': { const app = text(data.app, 40); return app ? { intent: 'open_app', app } : CHAT; }
    case 'web': return data.site === 'youtube' || data.site === 'google' ? { intent: 'web', site: data.site, query: text(data.query, 120) } : CHAT;
    case 'key': return KEY_NAMES.includes(String(data.key)) ? { intent: 'key', key: String(data.key) } : CHAT;
    case 'find_file': { const query = text(data.query); return query ? { intent: 'find_file', query } : CHAT; }
    case 'pick_file': {
      const n = Number(data.number);
      return ctx.filesOnScreen > 0 && Number.isInteger(n) && n >= 1 && n <= 60 ? { intent: 'pick_file', number: n } : CHAT;
    }
    case 'file_panel':
      return ctx.filesOnScreen > 0 && ['next', 'previous', 'close'].includes(String(data.action))
        ? { intent: 'file_panel', action: data.action as 'next' | 'previous' | 'close' } : CHAT;
    case 'list_folder': { const place = text(data.place, 20).toLowerCase(); return PLACES.includes(place) ? { intent: 'list_folder', place } : CHAT; }
    case 'screen': return { intent: 'screen', question: text(data.question, 200) };
    case 'screen_panel':
      return ctx.screenPanelOpen && ['read', 'again', 'close'].includes(String(data.action))
        ? { intent: 'screen_panel', action: data.action as 'read' | 'again' | 'close' } : CHAT;
    default: return CHAT;
  }
}

export class IntentRouter {
  constructor(private readonly fetcher: typeof fetch = fetch) {}

  get configured(): boolean {
    return Boolean(process.env.NVIDIA_API_KEY ?? process.env.ASSISTANT_API_KEY) || INTENT_TARGETS.some((t) => process.env[t.key]);
  }

  async route(text: string, ctx: IntentContext): Promise<Intent> {
    const fallbackKey = process.env.NVIDIA_API_KEY ?? process.env.ASSISTANT_API_KEY;
    const targets = [
      ...INTENT_TARGETS.map((t) => ({ ...t, apiKey: process.env[t.key], wait: 2000, limit: 400 })),
      {
        base: (process.env.ASSISTANT_API_BASE ?? DEFAULT_BASE).replace(/\/+$/, ''),
        model: process.env.INTENT_MODEL || DEFAULT_MODEL, extra: {}, apiKey: fallbackKey, wait: 4000, limit: 80,
      },
    ].filter((t) => t.apiKey);
    let status = 0;
    for (const target of targets) {
      const res = await this.fetcher(`${target.base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${target.apiKey}` },
        signal: AbortSignal.timeout(target.wait),
        body: JSON.stringify({
          model: target.model,
          ...target.extra,
          max_tokens: target.limit,
          temperature: 0,
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: `File results on screen: ${ctx.filesOnScreen}. Screen answer shown: ${ctx.screenPanelOpen ? 'yes' : 'no'}.\nUser said: ${text.slice(0, 300)}` },
          ],
        }),
      }).catch(() => null);
      if (!res?.ok) { status = res?.status ?? 408; continue; }
      const data = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
      return parse(data.choices?.[0]?.message?.content ?? '', ctx);
    }
    throw new Error(`intent_${status}`);
  }
}
