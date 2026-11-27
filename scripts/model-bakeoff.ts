/**
 * Standalone model bake-off. Run from the project root with:
 *   npx tsx scripts/model-bakeoff.ts
 *
 * Fetches candidate models, runs Telugu + Hindi prompts against each,
 * and writes full results to model-bakeoff-output.txt. The API key is
 * never printed or written anywhere.
 */
import 'dotenv/config';
import { appendFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildKairaSystemPrompt } from '../src/backend/responseService';

const DEFAULT_BASE = 'https://integrate.api.nvidia.com/v1';
const TIMEOUT_MS = 60_000;
const PAUSE_MS = 1_500;
const OUTPUT_PATH = fileURLToPath(new URL('../model-bakeoff-output.txt', import.meta.url));

const INCLUDE_RE = /llama|gemma|mistral|mixtral|qwen|deepseek|glm|kimi|nemotron|sarvam|phi/i;
const EXCLUDE_RE = /embed|guard|reward|vision|vlm|code|rerank|safety|clip|parse|retriev/i;
const LARGE_TOKENS = ['70b', '72b', '405b', 'large', '27b', '32b'];

type Lang = 'te' | 'hi';

interface PromptSet {
  lang: Lang;
  prompts: string[];
}

const PROMPT_SETS: PromptSet[] = [
  {
    lang: 'te',
    prompts: [
      'నాకు బోర్ గా ఉంది, నాకు కొన్ని పనులు చెప్పు',
      'ఆరోగ్యంగా ఉండటానికి మూడు చిట్కాలు చెప్పు',
      'చదువుకోవడానికి ఒక చిన్న ప్లాన్ ఇవ్వు',
      'హైదరాబాద్ గురించి రెండు వాక్యాలు చెప్పు',
      'ఇప్పుడు సమయం ఎంత?',
    ],
  },
  {
    lang: 'hi',
    prompts: [
      'मुझे बोरियत हो रही है, कुछ काम बताओ',
      'स्वस्थ रहने के तीन टिप्स बताओ',
      'पढ़ाई के लिए छोटा सा प्लान दो',
    ],
  },
];

const base = (process.env.ASSISTANT_API_BASE ?? DEFAULT_BASE).replace(/\/+$/, '');
const apiKey = process.env.NVIDIA_API_KEY ?? process.env.ASSISTANT_API_KEY;

async function fetchJson(url: string, init: RequestInit): Promise<{ status: number; json: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const json = await res.json().catch(() => null);
    return { status: res.status, json };
  } finally {
    clearTimeout(timer);
  }
}

async function listModels(): Promise<string[]> {
  const { status, json } = await fetchJson(`${base}/models`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (status !== 200) throw new Error(`GET /models failed with status ${status}`);
  const data = (json as { data?: Array<{ id?: string }> } | null)?.data;
  if (!Array.isArray(data)) throw new Error('GET /models returned an unexpected shape');
  return data.map((m) => m.id ?? '').filter(Boolean);
}

function pickModels(ids: string[]): string[] {
  const eligible = ids.filter((id) => INCLUDE_RE.test(id) && !EXCLUDE_RE.test(id));
  const priority = (id: string): number => {
    const lower = id.toLowerCase();
    const idx = LARGE_TOKENS.findIndex((token) => lower.includes(token));
    return idx === -1 ? LARGE_TOKENS.length : idx;
  };
  return eligible
    .map((id, order) => ({ id, order, rank: priority(id) }))
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, 8)
    .map((entry) => entry.id);
}

function stripThink(text: string): string {
  return text
    .replace(/<think[\s\S]*?<\/think\s*>/gi, '')
    .replace(/<think[\s\S]*$/i, '')
    .trim();
}

interface CallResult {
  ok: boolean;
  latencySec: number;
  reply: string;
}

async function runCall(model: string, lang: Lang, prompt: string): Promise<CallResult> {
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: false,
        temperature: 0.3,
        max_tokens: 400,
        messages: [
          { role: 'system', content: buildKairaSystemPrompt({ detectedLanguage: lang }) },
          { role: 'user', content: prompt },
        ],
      }),
      signal: controller.signal,
    });
    const latencySec = (performance.now() - started) / 1000;
    if (!res.ok) {
      return { ok: false, latencySec, reply: `ERROR: HTTP ${res.status}` };
    }
    const json = (await res.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
    } | null;
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') {
      return { ok: false, latencySec, reply: 'ERROR: no message content in response' };
    }
    return { ok: true, latencySec, reply: stripThink(content) };
  } catch (err) {
    const latencySec = (performance.now() - started) / 1000;
    const name = err instanceof Error ? err.name : 'Error';
    const message = err instanceof Error ? err.message : String(err);
    const note = name === 'AbortError' ? 'ERROR: timed out after 60s' : `ERROR: ${name}: ${message}`;
    return { ok: false, latencySec, reply: note };
  } finally {
    clearTimeout(timer);
  }
}

function record(entry: string): void {
  appendFileSync(OUTPUT_PATH, entry, 'utf8');
}

async function main(): Promise<void> {
  if (!apiKey) {
    console.error('No API key found (NVIDIA_API_KEY / ASSISTANT_API_KEY).');
    process.exitCode = 1;
    return;
  }

  let ids: string[];
  try {
    ids = await listModels();
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
    return;
  }

  const chosen = pickModels(ids);
  console.log(`Chosen models (${chosen.length}):`);
  for (const id of chosen) console.log(`  ${id}`);

  writeFileSync(
    OUTPUT_PATH,
    `model-bakeoff — ${new Date().toISOString()}\nmodels: ${chosen.join(', ')}\n`,
    'utf8',
  );

  const totalCalls = chosen.length * PROMPT_SETS.reduce((n, set) => n + set.prompts.length, 0);
  let callNo = 0;

  for (const model of chosen) {
    for (const set of PROMPT_SETS) {
      for (const prompt of set.prompts) {
        callNo += 1;
        const result = await runCall(model, set.lang, prompt);
        record(
          `\n[${callNo}/${totalCalls}] model: ${model}\nlang: ${set.lang}\nprompt: ${prompt}\n` +
            `latency: ${result.latencySec.toFixed(2)}s\nreply:\n${result.reply}\n` +
            `${'-'.repeat(60)}\n`,
        );
        console.log(
          `[${callNo}/${totalCalls}] ${model} ${set.lang} ` +
            `${result.ok ? 'ok' : 'err'} ${result.latencySec.toFixed(2)}s`,
        );
        if (callNo < totalCalls) {
          await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
        }
      }
    }
  }

  console.log(`Done. Results written to model-bakeoff-output.txt`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
