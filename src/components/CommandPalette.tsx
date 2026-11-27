import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COMMANDS, type Command } from '../core/commands';
import { PANEL } from './glass';

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COMMANDS;
    return COMMANDS.filter((c) => c.label.toLowerCase().includes(q) || c.id.toLowerCase().includes(q));
  }, [query]);

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setIndex(0);
  }, []);

  const run = useCallback((cmd: Command | undefined) => {
    if (!cmd) return;
    cmd.run();
    close();
  }, [close]);

  // Ctrl/Cmd+K opens (or closes) the palette from anywhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => {
          if (v) { setQuery(''); setIndex(0); }
          return !v;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Move focus into the search field when opened.
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [open]);

  // Keep the highlighted row scrolled into view.
  useEffect(() => {
    if (!open) return;
    const el = panelRef.current?.querySelector<HTMLElement>(`[data-cmd-index="${index}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [index, open]);

  // Keyboard control while open: Esc closes, arrows move, Enter runs, Tab is
  // trapped inside the dialog. Handled on window so it works even if focus has
  // not landed in the search field yet.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIndex((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        run(filtered[index]);
      } else if (e.key === 'Tab') {
        const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(
          'input, button:not([disabled])',
        ) ?? []);
        if (nodes.length === 0) return;
        e.preventDefault();
        const current = nodes.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey
          ? (current - 1 + nodes.length) % nodes.length
          : (current + 1) % nodes.length;
        nodes[next]?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, index, run, close]);

  if (!open) return null;

  return (
    <div
      className="command-palette-overlay fixed inset-0 z-[80] flex items-start justify-center bg-black/45 px-4 pt-[16vh]"
      onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className={`${PANEL} command-palette w-full max-w-[34rem] overflow-hidden`}
        style={{ borderRadius: 22 }}
      >
        <div className="relative flex items-center border-b border-white/12 px-4 py-3">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="mr-2.5 h-4 w-4 shrink-0 text-white/60"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
            placeholder="Search commands..."
            aria-label="Search commands"
            className="min-w-0 flex-1 bg-transparent t-body text-white placeholder-white/50 outline-none"
            spellCheck={false}
            autoComplete="off"
          />
          <span className="ml-2 shrink-0 rounded-md border border-white/20 px-1.5 py-0.5 t-micro font-mono text-white/70">
            Ctrl K
          </span>
        </div>

        <ul role="listbox" aria-label="Commands" className="max-h-[52vh] overflow-y-auto py-2">
          {filtered.length === 0 && (
            <li className="px-4 py-3 t-body text-white/60">No matching commands</li>
          )}
          {filtered.map((cmd, i) => (
            <li key={cmd.id}>
              <button
                type="button"
                role="option"
                aria-selected={i === index}
                data-cmd-index={i}
                onMouseEnter={() => setIndex(i)}
                onClick={() => run(cmd)}
                className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left t-body transition-colors ${
                  i === index ? 'bg-white/[0.12] text-white' : 'text-white/78 hover:bg-white/[0.07]'
                }`}
              >
                <span className="truncate">{cmd.label}</span>
                <span className="shrink-0 t-micro font-mono text-white/45">{cmd.id}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
