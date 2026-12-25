/** Fast free providers, tried in order. Keys are read when used, after .env has loaded. */

export interface Target {
  key: string;
  base: string;
  model: string;
  extra: Record<string, unknown>;
}

const GROQ = 'https://api.groq.com/openai/v1';
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta/openai';
const quickReasoning = { reasoning_effort: 'low', include_reasoning: false };

export const CHAT_TARGETS: readonly Target[] = [
  { key: 'GROQ_API_KEY', base: GROQ, model: 'openai/gpt-oss-120b', extra: quickReasoning },
  { key: 'GEMINI_API_KEY', base: GEMINI, model: 'gemini-3.8-flash', extra: { reasoning_effort: 'low' } },
];

export const INTENT_TARGETS: readonly Target[] = [
  { key: 'GROQ_API_KEY', base: GROQ, model: 'openai/gpt-oss-20b', extra: quickReasoning },
  { key: 'GEMINI_API_KEY', base: GEMINI, model: 'gemini-3.8-flash', extra: { reasoning_effort: 'low' } },
];

/** Questions whose answer changes with time, so a web search is worth the wait. */
const CURRENT = /\b(?:today|tonight|tomorrow|yesterday|latest|current(?:ly)?|right now|news|price|score|weather|who won|release date|search (?:the )?(?:web|internet)|google)\b/i;

export const needsWeb = (message: string): boolean => Boolean(process.env.TAVILY_API_KEY) && CURRENT.test(message);

/** Web results to answer from, or '' when the question does not need them or search is unavailable. */
export async function webContext(message: string, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<string> {
  const key = process.env.TAVILY_API_KEY;
  if (!key || !needsWeb(message)) return '';
  try {
    const res = await fetcher('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
      body: JSON.stringify({ query: message.slice(0, 300), max_results: 3, search_depth: 'basic' }),
    });
    if (!res.ok) { console.log(`[backend] web search -> ${res.status}`); return ''; }
    const data = (await res.json()) as { results?: { title?: string; content?: string }[] };
    return (data.results ?? []).map((r) => `- ${r.title ?? ''}: ${(r.content ?? '').slice(0, 500)}`).join('\n');
  } catch {
    return '';
  }
}
