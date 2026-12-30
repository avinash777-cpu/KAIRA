/** "Click the search box", "search for X on YouTube": look, take one step, look again. */
import { ttsController } from '../voice/tts';
import { siteSearch, type Action } from './actions';

const API = (import.meta.env?.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');
const MAX_STEPS = 8;
// Never done on her own: she points at it and leaves the click to the user.
const RISKY = /\b(send|delete|remove|erase|trash|pay|buy|purchase|order|checkout|submit|post|publish|transfer|unsubscribe|log ?(in|out)|sign ?(in|out)|quit|close|password|allow|install)\b/i;

interface Step { action: string; x?: number; y?: number; text?: string; key?: string; direction?: 'up' | 'down'; label: string; risky: boolean }

export interface Task { goal: string; single: boolean }

export function parseTask(spoken: string): Task | null {
  const said = spoken.trim()
    .replace(/^(?:hey\s+)?kaira[\s,]+/i, '')
    .replace(/^(?:please|can you|could you)\s+/i, '')
    .replace(/(?:\s+please)?[.!?]*$/i, '');
  if (/^(?:click|double[ -]click|right[ -]click)(?: (?:here|this|that|it))?$/i.test(said)) return null;
  if (/^type\s/i.test(said) || siteSearch(said)) return null;
  if (/^(?:find|locate) (?:the )?.+ and click(?: (?:on )?it)?$/i.test(said)) return { goal: said, single: true };
  const task = /^(?:do (?:this )?task|task)[\s,:]+(.+)$/i.exec(said);
  if (task) return { goal: task[1], single: false };
  if (/^search(?: for)? .+ (?:on|in) (?:this page|the page|amazon|spotify|the browser)$/i.test(said)
    || /^(?:click|open|go to|find) .+ and (?:then )?(?:type|search|click|play|scroll) .+$/i.test(said)) {
    return { goal: said, single: false };
  }
  if (/^(?:double[ -]|right[ -])?click (?:on )?.+$/i.test(said)) {
    return { goal: said, single: true };
  }
  return null;
}

async function say(text: string, isCurrent: () => boolean): Promise<void> {
  if (!isCurrent()) return;
  ttsController.feed(text, 'en');
  await ttsController.finish();
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  return (await res.json()) as T;
}

function toAction(step: Step): Action | null {
  if (step.action === 'type') return { type: 'type', text: step.text ?? '' };
  if (step.action === 'scroll') return { type: 'scroll', direction: step.direction ?? 'down', pixels: 500 };
  if (step.action === 'key') return { type: 'key', key: step.key ?? '' };
  return null;
}

export async function handleTask(text: string, isCurrent: () => boolean, wait = 900): Promise<boolean> {
  const task = parseTask(text);
  if (!task) return false;
  console.log(`[KAIRA voice] handled by: screen task (${task.single ? 'one click' : 'steps'})`);
  const desktop = window.kairaDesktop;
  if (!desktop) { await say('I can only do that from the desktop app.', isCurrent); return true; }

  const history: string[] = [];
  for (let n = 0; n < MAX_STEPS && isCurrent(); n += 1) {
    const shot = await desktop.captureScreen().catch(() => null);
    if (!shot?.bounds) { await say('I need Screen Recording permission, and a restart.', isCurrent); return true; }
    if (!isCurrent()) return true;
    const step = await post<Step & { error?: { code: string } }>('/v1/task/step', { image: shot.image, goal: task.goal, history }).catch(() => null);
    if (!step || step.error) {
      await say(step?.error?.code === 'task_busy' ? 'The screen model is busy. Try again in a minute.' : "I couldn't work out the next step.", isCurrent);
      return true;
    }
    // "Stop" may have arrived while she was looking.
    if (!isCurrent()) return true;
    if (step.action === 'done') { await say(step.label || 'Done.', isCurrent); return true; }
    if (step.action === 'fail') { await say(step.label || "I couldn't find that.", isCurrent); return true; }

    let action = toAction(step);
    if (step.action === 'click') {
      const { x, y, width, height } = shot.bounds;
      const at = { x: x + ((step.x ?? 0) / 1000) * width, y: y + ((step.y ?? 0) / 1000) * height };
      const kind = /^double/i.test(task.goal) ? 'double' : /^right/i.test(task.goal) ? 'right' : 'left';
      if (step.risky || RISKY.test(step.label)) {
        await post('/v1/actions', { type: 'click', kind: 'move', at }).catch(() => null);
        await say('I stopped before that one. The pointer is on it, so say click if you want it.', isCurrent);
        return true;
      }
      action = { type: 'click', kind, at };
    } else if (step.risky || (step.action === 'key' && step.key === 'return' && !/search|find|look up|play|go to|open/i.test(task.goal))) {
      await say('I stopped there. Say press enter if you want me to go on.', isCurrent);
      return true;
    }

    const done = action && await post<{ result?: string }>('/v1/actions', action).catch(() => null);
    if (done?.result !== 'done') {
      await say(done?.result === 'denied' ? 'I need Accessibility access for that.' : "I couldn't do that.", isCurrent);
      return true;
    }
    if (task.single && step.action === 'click') return true;
    history.push(`${step.action} ${step.label || step.text || step.key || step.direction || ''}`.trim());
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  await say("I stopped after several steps without finishing.", isCurrent);
  return true;
}
