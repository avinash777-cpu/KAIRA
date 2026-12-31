/** Spoken instant commands. Matched by pattern, so no model call and no waiting. */
import { ttsController } from '../voice/tts';
import { parseOpenApp } from '../app-launch/parseOpenApp';
import { spokenCommand } from './spoken';

const API = (import.meta.env?.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');

export type Action =
  | { type: 'scroll'; direction: 'up' | 'down'; pixels: number }
  | { type: 'key'; key: string }
  | { type: 'click'; kind: 'left' | 'double' | 'right' | 'move'; at?: { x: number; y: number } }
  | { type: 'type'; text: string }
  | { type: 'url'; url: string };

const PHRASES: [RegExp, string][] = [
  [/^(?:go to (?:the )?)?next tab$/, 'next_tab'],
  [/^(?:go to (?:the )?)?previous tab$/, 'previous_tab'],
  // Speech-to-text also writes "newtab" and "new tap".
  [/^(?:(?:open|create|make) )?(?:(?:a|the|one|another) )?(?:new[ -]?ta[bp]|another tab)(?: (?:in|on) (?:my |the )?(?:browser|chrome|safari))?$/, 'new_tab'],
  [/^(?:refresh|reload)(?: (?:the )?page)?$/, 'refresh'],
  [/^zoom in$/, 'zoom_in'],
  [/^zoom out$/, 'zoom_out'],
  [/^(?:copy|copy (?:it|that|this))$/, 'copy'],
  [/^(?:paste|paste (?:it|that))$/, 'paste'],
  [/^undo(?: that)?$/, 'undo'],
  [/^redo(?: that)?$/, 'redo'],
  [/^select all$/, 'select_all'],
  [/^(?:save|save (?:it|this|the file))$/, 'save'],
  [/^(?:press |hit )(?:enter|return)$/, 'return'],
  [/^(?:press |hit )escape$/, 'escape'],
  [/^(?:press |hit )tab$/, 'tab'],
  [/^(?:press |hit )space(?: ?bar)?$/, 'space'],
  [/^page up$/, 'page_up'],
  [/^page down$/, 'page_down'],
];

const SITES: Record<string, { home: string; search?: string }> = {
  youtube: { home: 'https://www.youtube.com', search: 'https://www.youtube.com/results?search_query=' },
  google: { home: 'https://www.google.com', search: 'https://www.google.com/search?q=' },
  gmail: { home: 'https://mail.google.com' },
};
const NAMES: [RegExp, string][] = [
  [/you[ -]?tube|यूट्यूब|యూట్యూబ్/giu, 'youtube'],
  [/गूगल|గూగుల్/gu, 'google'],
];
const BROWSER = /[\s,]+(?:in|on) (?:my |the )?(?:google )?(?:chrome|safari|browser)$/i;

/**
 * A request about a website, however it is worded. It must come before app launch
 * and file search, which would otherwise take "youtube" for an app or a file.
 */
export function siteSearch(spoken: string): Action | null {
  let text = spokenCommand(spoken).replace(BROWSER, '').replace(/,/g, '');
  for (const [pattern, name] of NAMES) text = text.replace(pattern, name);
  // "google chrome" and "google drive" are not the search site; a file is a file.
  if (/\bgoogle (?:chrome|drive|docs?|maps|meet|sheets|slides|earth)\b|\b(?:file|folder|document|resume|pdf)\b/i.test(text)) return null;

  // A spoken address ("youtube dot com") is opened as typed, further down.
  if (/(?:\.| dot )(?:com|org|net|in)\b/i.test(text)) return null;

  // "youtube open karo", "यूट्यूब खोलो": the app parser already knows these verbs.
  const named = parseOpenApp(text)?.toLowerCase();
  if (named && SITES[named]) return { type: 'url', url: SITES[named].home };

  const verb = '(?:search|open|play|find|look up|go to|visit|show(?: me)?|watch)';
  const site = '(youtube|google|gmail)';
  const home = new RegExp(`^(?:${verb}(?: for)?(?: the)? )?${site}(?: (?:search|website|page|app))?$`, 'i').exec(text);
  if (home) return { type: 'url', url: SITES[home[1].toLowerCase()].home };

  const chained = new RegExp(`^(?:open|go to) ${site}(?: and)?(?: then)? (?:search|play|find|look up)(?: for)? (.+)$`, 'i').exec(text);
  const after = new RegExp(`^${verb}(?: for)? (.+?) (?:on|in) ${site}$`, 'i').exec(text);
  const before = new RegExp(`^(?:(?:search|play|find|look up)(?: (?:on|in))? ${site}|${site}(?: search)?)(?: (?:and )?(?:search|play))?(?: for)? (.+)$`, 'i').exec(text);
  const starts = new RegExp(`^(?:search|play|find|look up|open|${site})\\b`, 'i').test(text);
  const [where, query] = chained ? [chained[1], chained[2]]
    : after ? [after[2], after[1]]
      : before && starts ? [before[1] ?? before[2], before[3]]
        : [undefined, undefined];
  const search = where && SITES[where.toLowerCase()].search;
  if (search && query) return { type: 'url', url: search + encodeURIComponent(query) };
  // A bare "search for X" is the web. "my", "file" or "find" mean this Mac.
  const web = /^(?:search(?: for)?|look up) (?!my\b|(?:on |in )?(?:this|the) page\b)(.+)$/i.exec(text)?.[1];
  return web && !/\b(?:my|files?|folders?|documents?|resume|pdfs?|photos?|page|screen|desktop|downloads)\b/i.test(web)
    ? { type: 'url', url: SITES.google.search + encodeURIComponent(web) } : null;
}

let lastScroll: { action: Extract<Action, { type: 'scroll' }>; at: number } | null = null;

export function parseAction(spoken: string, now: number = Date.now()): Action | null {
  const said = spokenCommand(spoken);
  const text = said.toLowerCase().replace(/,/g, '');

  const typed = /^type\s+(?!of\b)(.+)$/i.exec(said);
  if (typed) return { type: 'type', text: typed[1].replace(/^"(.*)"$/, '$1') };

  const scroll = /^scroll (up|down)(?: (a (?:little )?bit|a little|more|a lot))?$/.exec(text);
  if (scroll) {
    const pixels = scroll[2] === 'a lot' ? 1500 : scroll[2]?.startsWith('a ') ? 200 : 500;
    return { type: 'scroll', direction: scroll[1] as 'up' | 'down', pixels };
  }
  if (lastScroll && now - lastScroll.at < 15_000 && /^(?:again|more|a little more)$/.test(text)) {
    const { action } = lastScroll;
    return text === 'a little more' ? { ...action, pixels: Math.round(action.pixels / 2) } : action;
  }

  if (/^(?:click|click (?:here|this|that))$/.test(text)) return { type: 'click', kind: 'left' };
  if (/^double[ -]click$/.test(text)) return { type: 'click', kind: 'double' };
  if (/^right[ -]click$/.test(text)) return { type: 'click', kind: 'right' };

  const search = siteSearch(said);
  if (search) return search;
  // "new tab" in any wording, Hindi and Telugu included. Questions about tabs are left to chat.
  if (/(?:\bnew[ -]?ta[bp]\b|न्यू टैब|नया टैब|కొత్త ట్యాబ్)/iu.test(text)
    && !/^(?:what|why|how|who|when|is|does|find|search|type)\b/.test(text) && !/\b(?:and|then)\b/.test(text) && text.split(/\s+/).length <= 9
    && !/\b(?:close|don't|do not)\b/.test(text)) return { type: 'key', key: 'new_tab' };

  const key = PHRASES.find(([pattern]) => pattern.test(text))?.[1];
  if (key) return { type: 'key', key };

  const site = /^(?:open|go to|visit)\s+([a-z0-9-]+(?:(?:\.| dot )[a-z0-9-]+)*(?:\.| dot )(?:com|org|net|in|io|ai|dev|co|edu|gov)(?:\/[\w\-./%]*)?)$/.exec(text);
  if (site) return { type: 'url', url: `https://${site[1].replace(/ dot /g, '.')}` };
  return null;
}

const FAILED = {
  denied: 'I need Accessibility access for that. Turn it on for Terminal in Privacy and Security.',
  other: "I couldn't do that.",
};

export async function handleAction(text: string, lang: 'en' | 'hi' | 'te', isCurrent: () => boolean): Promise<boolean> {
  const action = parseAction(text);
  if (!action) return false;
  if (action.type === 'scroll') lastScroll = { action, at: Date.now() };
  // Which command ran, never the words that were said.
  console.log(`[KAIRA voice] handled by: action ${action.type}${action.type === 'key' ? ` ${action.key}` : ''}`);
  let result = 'failed';
  try {
    const res = await fetch(`${API}/v1/actions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
      signal: AbortSignal.timeout(6000),
    });
    result = ((await res.json()) as { result?: string }).result ?? 'failed';
  } catch {
    result = 'failed';
  }
  // Silent when it works: the screen shows the result.
  if (result !== 'done' && isCurrent()) {
    ttsController.feed(result === 'denied' ? FAILED.denied : FAILED.other, 'en');
    await ttsController.finish();
  }
  return true;
}
