/** Spoken instant commands. Matched by pattern, so no model call and no waiting. */
import { ttsController } from '../voice/tts';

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

const SITES: Record<string, { home: string; search: string }> = {
  youtube: { home: 'https://www.youtube.com', search: 'https://www.youtube.com/results?search_query=' },
  google: { home: 'https://www.google.com', search: 'https://www.google.com/search?q=' },
};
const SITE = '(you ?tube|google)';

/** Searching a known site needs no screen reading: its results page has an address. */
export function siteSearch(said: string): Action | null {
  const text = said.replace(/,/g, '').replace(/^open (?:you ?tube|google) and /i, (lead) => `__${lead}`);
  const chained = /^__open (you ?tube|google) and (?:then )?(?:search|play)(?: for)? (.+)$/i.exec(text);
  const after = new RegExp(`^(?:search|play)(?: for)? (.+?) (?:on|in) ${SITE}$`, 'i').exec(text);
  const before = new RegExp(`^(?:search(?: (?:on|in))? ${SITE}|${SITE} search)(?: for)? (.+)$`, 'i').exec(text);
  const [site, query] = chained ? [chained[1], chained[2]]
    : after ? [after[2], after[1]]
      : before ? [before[1] ?? before[2], before[3]]
        : [undefined, undefined];
  if (!site || !query) return null;
  return { type: 'url', url: SITES[site.toLowerCase().replace(' ', '')].search + encodeURIComponent(query) };
}

let lastScroll: { action: Extract<Action, { type: 'scroll' }>; at: number } | null = null;

export function parseAction(spoken: string, now: number = Date.now()): Action | null {
  const said = spoken.trim()
    .replace(/^(?:hey\s+)?kaira[\s,]+/i, '')
    .replace(/^(?:please|can you|could you)\s+/i, '')
    .replace(/(?:\s+please)?[.!?]*$/i, '');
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
  const home = /^(?:open|go to|visit|search) (you ?tube|google|gmail)$/.exec(text)?.[1].replace(' ', '');
  if (home) return { type: 'url', url: home === 'gmail' ? 'https://mail.google.com' : SITES[home].home };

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
