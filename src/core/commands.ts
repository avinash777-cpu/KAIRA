import { setView, setMode, setAiState, setCoreContext, getState } from '../store/appStore';
import { toggleDisplayMode } from './useDisplayMode';

export interface Command {
  id: string;
  label: string;
  run: () => void;
}

/** Fullscreen toggle (top bar + palette share this). */
export function toggleFullscreen(): void {
  if (typeof document === 'undefined') return;
  if (document.fullscreenElement) void document.exitFullscreen?.();
  else void document.documentElement.requestFullscreen?.();
}

/** Asks the app shell to toggle the hidden core-state debug panel. */
export function toggleDebugPanel(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('app:toggleDebug'));
}

/** Asks the map widget to refetch its demo/live data. */
export function requestMapRefresh(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('app:refreshMap'));
}

// Handlers for controls removed in Stage 4. Every removed button/icon keeps its
// action here so the command palette can run exactly the same handler.
export const COMMANDS: Command[] = [
  { id: 'nav.home', label: 'Dashboard', run: () => setView('home') },
  { id: 'nav.files', label: 'File Finder', run: () => setView('files') },
  { id: 'nav.applications', label: 'App Launcher', run: () => setView('applications') },
  {
    id: 'agent.screenAnalysis',
    label: 'Screen Reader',
    run: () => {
      setAiState('screenAnalysis');
      setCoreContext({ stage: 'reading visible screen content' });
    },
  },
  { id: 'nav.browser', label: 'Web Search', run: () => setView('browser') },
  { id: 'nav.notes', label: 'Notes', run: () => setView('notes') },
  { id: 'nav.automation', label: 'Tasks', run: () => setView('automation') },
  { id: 'nav.settings', label: 'Multi-Language', run: () => setView('settings') },
  { id: 'mode.study', label: 'Study Mode', run: () => { setView('study'); setMode('study'); } },
  { id: 'mode.research', label: 'Research Mode', run: () => { setView('research'); setMode('research'); } },
  { id: 'mode.developer', label: 'Developer Mode', run: () => { setView('developer'); setMode('developer'); } },
  { id: 'mode.focus', label: 'Focus Mode', run: () => { setView('focus'); setMode('focus'); } },
  { id: 'mode.gaming', label: 'Gaming Mode', run: () => { setView('gaming'); setMode('gaming'); } },
  { id: 'mode.automation', label: 'Automation Mode', run: () => { setView('automation'); setMode('automation'); } },
  { id: 'view.settings', label: 'Settings', run: () => setView('settings') },
  { id: 'view.toggleDisplayMode', label: 'Toggle display mode', run: toggleDisplayMode },
  { id: 'view.toggleFullscreen', label: 'Toggle fullscreen', run: toggleFullscreen },
  { id: 'view.toggleDebug', label: 'Open debug panel (Ctrl+Shift+D)', run: toggleDebugPanel },
  { id: 'map.refresh', label: 'Refresh map data', run: requestMapRefresh },
];
