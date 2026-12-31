import { getFileFindSnapshot, handleResultCommand, searchFiles } from '../file-search/fileFind';
import { handleAction } from '../actions/actions';
import { handleOpenApp } from '../app-launch/appLaunch';
import { listFolderNow } from '../computer/computerCommands';
import { getScreenSnapshot, lookAtScreen, handleScreen } from '../screen-view/screenView';

const API = (import.meta.env?.VITE_ASSISTANT_API_BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');

type Lang = 'en' | 'hi' | 'te';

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

/** Asks the backend what the sentence means. Any failure means "just chat". */
export async function understand(text: string): Promise<Intent> {
  try {
    const res = await fetch(`${API}/v1/intent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        filesOnScreen: getFileFindSnapshot().files.length,
        screenPanelOpen: getScreenSnapshot().phase === 'done',
      }),
      signal: AbortSignal.timeout(5000),
    });
    return res.ok ? ((await res.json()) as Intent) : { intent: 'chat' };
  } catch {
    return { intent: 'chat' };
  }
}

/** Runs the task the sentence meant. Returns false when it was ordinary conversation. */
export async function runIntent(intent: Intent, lang: Lang, isCurrent: () => boolean): Promise<boolean> {
  switch (intent.intent) {
    case 'web':
      return handleAction(intent.query ? `search ${intent.site} for ${intent.query}` : `open ${intent.site}`, lang, isCurrent);
    case 'key':
      return handleAction(intent.key === 'refresh' ? 'refresh' : intent.key.replace('_', ' '), lang, isCurrent);
    case 'open_app':
      return handleOpenApp(`open ${intent.app}`, lang, isCurrent);
    case 'find_file':
      return searchFiles(intent.query, lang, isCurrent, true);
    case 'pick_file':
      return handleResultCommand(`open number ${intent.number}`, lang, isCurrent);
    case 'file_panel':
      return handleResultCommand(intent.action === 'close' ? 'close' : `${intent.action} page`, lang, isCurrent);
    case 'list_folder':
      return listFolderNow(intent.place, lang, isCurrent);
    case 'screen':
      await lookAtScreen(lang, isCurrent, intent.question);
      return true;
    case 'screen_panel':
      return handleScreen(intent.action === 'read' ? 'read it' : intent.action === 'again' ? 'look again' : 'close', lang, isCurrent);
    default:
      return false;
  }
}
