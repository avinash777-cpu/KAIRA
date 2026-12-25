/** Times each model and scores command understanding with the keys in .env. Run: node backend/scripts/bench-models.cjs */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const GROQ = 'https://api.groq.com/openai/v1';
const MODELS = [
  ['GROQ_API_KEY', GROQ, 'openai/gpt-oss-20b', { reasoning_effort: 'low', include_reasoning: false }],
  ['GROQ_API_KEY', GROQ, 'openai/gpt-oss-120b', { reasoning_effort: 'low', include_reasoning: false }],
  ['GEMINI_API_KEY', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.8-flash', { reasoning_effort: 'low' }],
  ['NVIDIA_API_KEY', 'https://integrate.api.nvidia.com/v1', 'nvidia/nemotron-3.5-lightning-30b-a3b', {}],
];
const CASES = [
  ['put on that music app Spotify', 'open_app'],
  ['where did I save my CV', 'find_file'],
  ['which folders can you see on the display right now', 'screen'],
  ['what is inside my downloads folder', 'list_folder'],
  ['why is the sky blue', 'chat'],
];
const SYSTEM = 'Classify the voice command. Reply with exactly one word: open_app (launch software), find_file (look for a document), screen (about what is visible on the display), list_folder (contents of a folder on disk), or chat (anything else).';

(async () => {
  for (const [keyName, base, model, extra] of MODELS) {
    const key = process.env[keyName];
    if (!key) { console.log(`${model}: no ${keyName}`); continue; }
    let right = 0; let answered = 0; let total = 0; let error = '';
    for (const [text, expected] of CASES) {
      const started = Date.now();
      try {
        const res = await fetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ model, ...extra, temperature: 0, max_tokens: 400, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: text }] }),
        });
        if (!res.ok) { error = `status ${res.status}`; continue; }
        const reply = ((await res.json()).choices?.[0]?.message?.content ?? '').toLowerCase();
        total += Date.now() - started; answered += 1;
        if (reply.includes(expected)) right += 1;
      } catch (err) { error = err.name; }
    }
    console.log(`${model}: ${right}/${CASES.length} correct, ${answered ? Math.round(total / answered) : '-'} ms average${error ? ` (last error: ${error})` : ''}`);
  }
})();
