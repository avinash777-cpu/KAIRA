import React, { useEffect, useRef, useState } from 'react';
import {
  Folder, Layout, Globe, BookOpen, Book, Code, Zap, Shield, PlaySquare, Settings,
  ExternalLink, Search, Plus, Trash2, Play, Pause, RefreshCw,
} from 'lucide-react';
import {
  StudyGoal, Note, loadGoals, saveGoals, loadNotes, saveNotes,
  loadStudySeconds, saveStudySeconds, clearAllLocalData, formatHMS, notifyLocal,
} from '../core/localData';
import { ViewId, setView, setAiState, setCoreContext } from '../store/appStore';
import { usePerformanceSettings } from '../core/usePerformanceSettings';
import { coreEvents } from '../core/animation/eventBus';
import { nextTaskId } from '../core/animation/tasks';
import { PANEL } from './glass';

function ViewShell({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className={`${PANEL} w-full max-h-full overflow-y-auto`} data-testid="workspace-view">
      <div className="flex items-center justify-between px-[var(--pad-panel)] py-2 border-b border-white/10 bg-white/[0.04] sticky top-0 z-10">
        <div className="flex items-center gap-2 t-body font-semibold text-white neon-text tracking-wider uppercase">
          {icon}{title}
        </div>
        <button
          onClick={() => setView('home')}
          className="t-label text-white/78 hover:text-white transition px-1"
          title="Back to dashboard"
        >
          BACK
        </button>
      </div>
      <div className="p-[var(--pad-panel)]">{children}</div>
    </div>
  );
}

function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="widget-state widget-state--empty" data-testid="empty-state">
      <div className="text-white/88 font-medium t-body uppercase tracking-wider">{title}</div>
      <div className="t-body leading-relaxed">{body}</div>
      {action}
    </div>
  );
}

/* ── Files ────────────────────────────────────────────────────────────────── */
function FilesView() {
  const [q, setQ] = useState('');
  return (
    <ViewShell title="Files" icon={<Folder className="w-3.5 h-3.5 text-[#FFA11F]" />}>
      <div className="relative mb-3">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/78" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAiState('fileSearch');
            setCoreContext({ stage: 'indexing local files', resultCount: 0 });
          }}
          placeholder="Search files…"
          className="w-full bg-white/[0.012] border border-white/[0.18] rounded-lg pl-8 pr-3 py-2 t-body text-white placeholder-white/75 focus:border-[#FFA11F]/50 outline-none"
        />
      </div>
      <EmptyState
        title="Desktop file access not connected"
        body="This web build has no filesystem bridge. Grant desktop access to search real files."
        action={
          <button
            onClick={() => setCoreContext({ stage: 'file bridge unavailable', error: 'Desktop bridge not connected' })}
            className="mt-1 t-label px-2.5 py-1.5 rounded border border-white/[0.18] text-[#FFA11F] hover:bg-[#FFA11F]/10 transition"
          >
            CONNECT BRIDGE
          </button>
        }
      />
      {q && (
        <div className="mt-2 t-label text-white/78">
          Query “{q}” — 0 results <span className="text-white/78">(no index connected)</span>
        </div>
      )}
    </ViewShell>
  );
}

/* ── Applications ─────────────────────────────────────────────────────────── */
const APP_SHORTCUTS = [
  { label: 'OpenStreetMap', url: 'https://www.openstreetmap.org', icon: Globe, color: '#19E3C0' },
  { label: 'Weather (Open-Meteo)', url: 'https://open-meteo.com', icon: Globe, color: '#3B82F6' },
  { label: 'MDN Web Docs', url: 'https://developer.mozilla.org', icon: Code, color: '#3B82F6' },
];

function ApplicationsView() {
  const launch = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    e.preventDefault();
    const taskId = nextTaskId();
    coreEvents.emit({ type: 'TASK_START', kind: 'application-launch', taskId });
    try {
      const opened = window.open(url, '_blank');
      if (opened) {
        opened.opener = null;
        coreEvents.emit({ type: 'TASK_SUCCEED', taskId, resultCount: 1 });
      } else {
        coreEvents.emit({ type: 'TASK_FAIL', taskId, message: 'Popup blocked' });
      }
    } catch {
      coreEvents.emit({ type: 'TASK_FAIL', taskId, message: 'Launch failed' });
    }
  };

  return (
    <ViewShell title="Applications" icon={<Layout className="w-3.5 h-3.5 text-[#3B82F6]" />}>
      <div className="t-label text-white/78 uppercase tracking-widest mb-2">Web shortcuts</div>
      <div className="flex flex-col gap-2">
        {APP_SHORTCUTS.map((a) => (
          <a
            key={a.label}
            href={a.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => launch(e, a.url)}
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg glass-inset hover:bg-white/[0.03] transition t-body text-white/88"
          >
            <a.icon className="w-4 h-4" style={{ color: a.color }} />
            <span className="flex-1">{a.label}</span>
            <ExternalLink className="w-3 h-3 text-white/78" />
          </a>
        ))}
      </div>
      <div className="mt-3 t-label text-white/78 leading-relaxed">
        Native application launching requires the desktop bridge (not connected).
      </div>
    </ViewShell>
  );
}

/* ── Browser ──────────────────────────────────────────────────────────────── */
function BrowserView() {
  const [url, setUrl] = useState('');
  const open = () => {
    const u = url.trim();
    if (!u) return;
    const full = /^https?:\/\//i.test(u) ? u : `https://${u}`;
    try {
      window.open(full, '_blank', 'noopener,noreferrer');
      setCoreContext({ stage: `opened ${new URL(full).hostname}` });
    } catch {
      setCoreContext({ error: 'Invalid URL' });
    }
  };
  return (
    <ViewShell title="Browser" icon={<Globe className="w-3.5 h-3.5 text-[#3B82F6]" />}>
      <div className="flex gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && open()}
          placeholder="example.com"
          className="flex-1 bg-white/[0.012] border border-white/[0.18] rounded-lg px-3 py-2 t-body text-white placeholder-white/75 focus:border-[#3B82F6]/50 outline-none"
        />
        <button
          onClick={open}
          className="px-3 py-2 rounded-lg border border-white/[0.18] text-[#3B82F6] t-label font-semibold tracking-wider hover:bg-[#3B82F6]/10 transition"
        >
          OPEN
        </button>
      </div>
      <div className="mt-3 t-label text-white/78">
        Opens in a new tab. No in-app browser surface is embedded in this build.
      </div>
    </ViewShell>
  );
}

/* ── Research ─────────────────────────────────────────────────────────────── */
function ResearchView() {
  return (
    <ViewShell title="Research" icon={<BookOpen className="w-3.5 h-3.5 text-[#8FB4FF]" />}>
      <EmptyState
        title="No research backend connected"
        body="Live source aggregation needs the assistant API. Trigger the research state to preview the core visualization."
        action={
          <button
            onClick={() => { setAiState('webResearch'); setCoreContext({ stage: 'scanning sources', sourceCount: 0 }); }}
            className="mt-1 t-label px-2.5 py-1.5 rounded border border-white/[0.18] text-[#8FB4FF] hover:bg-[#8FB4FF]/10 transition"
          >
            PREVIEW RESEARCH STATE
          </button>
        }
      />
    </ViewShell>
  );
}

/* ── Study ────────────────────────────────────────────────────────────────── */
function StudyView() {
  const [goals, setGoals] = useState<StudyGoal[]>(() => loadGoals());
  const [seconds, setSeconds] = useState(() => loadStudySeconds());
  const [running, setRunning] = useState(false);
  const [draft, setDraft] = useState('');
  const taskIdRef = useRef<number | null>(null);

  useEffect(() => { saveGoals(goals); notifyLocal('study'); }, [goals]);
  useEffect(() => {
    if (!running) {
      if (taskIdRef.current !== null) {
        coreEvents.emit({ type: 'TASK_SUCCEED', taskId: taskIdRef.current });
        taskIdRef.current = null;
      }
      return;
    }
    if (taskIdRef.current === null) {
      const taskId = nextTaskId();
      taskIdRef.current = taskId;
      coreEvents.emit({ type: 'TASK_START', kind: 'study-analysis', taskId });
    }
    const id = setInterval(() => {
      setSeconds((s) => { saveStudySeconds(s + 1); notifyLocal('study'); return s + 1; });
    }, 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => () => {
    if (taskIdRef.current !== null) {
      coreEvents.emit({ type: 'TASK_CANCEL', taskId: taskIdRef.current });
      taskIdRef.current = null;
    }
  }, []);

  const toggle = (i: number) =>
    setGoals((g) => g.map((x, j) => (j === i ? { ...x, done: !x.done } : x)));

  return (
    <ViewShell title="Study" icon={<Book className="w-3.5 h-3.5 text-[#19E3C0]" />}>
      <div className="flex items-center justify-between mb-3">
        <span className="text-[1.4rem] font-bold tabular-nums text-white">{formatHMS(seconds)}</span>
        <button
          onClick={() => setRunning((r) => !r)}
          className="flex items-center gap-1.5 t-label px-2.5 py-1.5 rounded border border-white/[0.18] text-[#19E3C0] hover:bg-[#19E3C0]/10 transition"
        >
          {running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
          {running ? 'PAUSE' : 'START'}
        </button>
      </div>
      <div className="t-label text-white/78 uppercase tracking-widest mb-2">Goals (saved locally)</div>
      {goals.length === 0 && (
        <div className="t-label text-white/78 mb-2">No goals yet — add your first below.</div>
      )}
      <div className="flex flex-col gap-1.5 mb-2">
        {goals.map((g, i) => (
          <label key={i} className="flex items-center gap-2 t-body text-white/88 cursor-pointer">
            <input type="checkbox" checked={g.done} onChange={() => toggle(i)} className="accent-[#19E3C0]" />
            <span className={g.done ? 'line-through text-white/78' : ''}>{g.text}</span>
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) {
              setGoals((g) => [...g, { text: draft.trim(), done: false }]);
              setDraft('');
            }
          }}
          placeholder="New goal…"
          className="flex-1 bg-white/[0.012] border border-white/[0.18] rounded-lg px-3 py-1.5 t-body text-white placeholder-white/75 focus:border-[#19E3C0]/50 outline-none"
        />
        <button
          onClick={() => {
            if (!draft.trim()) return;
            setGoals((g) => [...g, { text: draft.trim(), done: false }]);
            setDraft('');
          }}
          className="px-2 rounded-lg border border-white/[0.18] text-[#19E3C0] hover:bg-[#19E3C0]/10 transition"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
    </ViewShell>
  );
}

/* ── Developer ────────────────────────────────────────────────────────────── */
function DeveloperView() {
  const [perf, setPerf] = usePerformanceSettings();
  return (
    <ViewShell title="Developer" icon={<Code className="w-3.5 h-3.5 text-[#3B82F6]" />}>
      <div className="flex flex-col gap-2 t-body text-white/88">
        <label className="flex items-center justify-between gap-2">
          <span>Reduced motion</span>
          <input type="checkbox" checked={perf.reducedMotion} onChange={(e) => setPerf({ reducedMotion: e.target.checked })} className="accent-[#3B82F6]" />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Low-performance mode</span>
          <input type="checkbox" checked={perf.lowPerformance} onChange={(e) => setPerf({ lowPerformance: e.target.checked })} className="accent-[#3B82F6]" />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Render scale ({perf.renderScale.toFixed(2)}×)</span>
          <input
            type="range" min={0.5} max={1.5} step={0.1}
            value={perf.renderScale}
            onChange={(e) => setPerf({ renderScale: Number(e.target.value) })}
            className="w-28 accent-[#3B82F6]"
          />
        </label>
        <div className="mt-2 t-label text-white/78 leading-relaxed">
          Detected: {perf.lowPerformance ? 'low-performance hardware' : 'standard hardware'}.
          Settings persist in localStorage.
        </div>
      </div>
    </ViewShell>
  );
}

/* ── Automation ───────────────────────────────────────────────────────────── */
function AutomationView() {
  return (
    <ViewShell title="Automation" icon={<Zap className="w-3.5 h-3.5 text-[#19E3C0]" />}>
      <EmptyState
        title="No task backend connected"
        body="Real automation tasks stream from the assistant API. This build ships demo tasks on the dashboard, clearly labelled as simulated."
        action={
          <button
            onClick={() => { setAiState('automation'); setCoreContext({ stage: 'awaiting task events' }); }}
            className="mt-1 t-label px-2.5 py-1.5 rounded border border-white/[0.18] text-[#19E3C0] hover:bg-[#19E3C0]/10 transition"
          >
            PREVIEW AUTOMATION STATE
          </button>
        }
      />
    </ViewShell>
  );
}

/* ── Focus ────────────────────────────────────────────────────────────────── */
function FocusView() {
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running || left <= 0) return;
    const id = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [running, left]);
  return (
    <ViewShell title="Focus" icon={<Shield className="w-3.5 h-3.5 text-[#8FB4FF]" />}>
      <div className="flex flex-col items-center gap-3 py-2">
        <span className="text-[1.8rem] font-bold tabular-nums text-white">{formatHMS(left)}</span>
        <div className="flex gap-2">
          <button
            onClick={() => setRunning((r) => !r)}
            className="t-label px-3 py-1.5 rounded border border-white/[0.18] text-[#8FB4FF] hover:bg-[#8FB4FF]/10 transition"
          >
            {running ? 'PAUSE' : 'START 25:00'}
          </button>
          <button
            onClick={() => { setRunning(false); setLeft(25 * 60); }}
            className="t-label px-3 py-1.5 rounded border border-white/[0.18] text-white/78 hover:bg-white/[0.06] transition"
          >
            RESET
          </button>
        </div>
        <div className="t-label text-white/78 text-center leading-relaxed px-2">
          Focus Mode also dims secondary widgets and pauses nonessential core animation.
        </div>
      </div>
    </ViewShell>
  );
}

/* ── Gaming ───────────────────────────────────────────────────────────────── */
function GamingView() {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <ViewShell title="Gaming" icon={<PlaySquare className="w-3.5 h-3.5 text-[#8FB4FF]" />}>
      <div className="flex flex-col gap-2 t-body">
        <div className="flex items-center justify-between">
          <span className="text-white/78">Session time</span>
          <span className="tabular-nums text-[#8FB4FF] font-bold">{formatHMS(sec)}</span>
        </div>
        <div className="mt-1 t-label text-white/78 leading-relaxed">
          Gaming Mode tints the core violet, speeds rings, and drops nonessential particle load.
        </div>
      </div>
    </ViewShell>
  );
}

/* ── Notes (dock) ─────────────────────────────────────────────────────────── */
export function NotesView() {
  const [notes, setNotes] = useState<Note[]>(() => loadNotes());
  const [draft, setDraft] = useState('');
  useEffect(() => { saveNotes(notes); }, [notes]);
  return (
    <ViewShell title="Notes" icon={<FileTextIcon />}>
      <div className="flex gap-2 mb-3">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) {
              setNotes((n) => [{ id: String(Date.now()), text: draft.trim(), at: Date.now() }, ...n]);
              setDraft('');
            }
          }}
          placeholder="Write a note…"
          className="flex-1 bg-white/[0.012] border border-white/[0.18] rounded-lg px-3 py-2 t-body text-white placeholder-white/75 focus:border-[#3B82F6]/50 outline-none"
        />
        <button
          onClick={() => {
            if (!draft.trim()) return;
            setNotes((n) => [{ id: String(Date.now()), text: draft.trim(), at: Date.now() }, ...n]);
            setDraft('');
          }}
          className="px-2.5 rounded-lg border border-white/[0.18] text-[#3B82F6] hover:bg-[#3B82F6]/10 transition"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
      {notes.length === 0 ? (
        <EmptyState title="No notes yet" body="Notes are saved in this browser only (localStorage)." />
      ) : (
        <div className="flex flex-col gap-1.5">
          {notes.map((n) => (
            <div key={n.id} className="flex items-start gap-2 px-2.5 py-2 glass-inset t-body text-white/88">
              <span className="flex-1 break-words">{n.text}</span>
              <button
                onClick={() => setNotes((all) => all.filter((x) => x.id !== n.id))}
                className="text-white/78 hover:text-[#EF4444] transition"
                title="Delete note"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ViewShell>
  );
}

function FileTextIcon() {
  return <svg className="w-3.5 h-3.5 text-[#3B82F6]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/></svg>;
}

/* ── Settings ─────────────────────────────────────────────────────────────── */
function SettingsView() {
  const [perf, setPerf] = usePerformanceSettings();
  const [cleared, setCleared] = useState(false);
  return (
    <ViewShell title="Settings" icon={<Settings className="w-3.5 h-3.5 text-white/78" />}>
      <div className="flex flex-col gap-3 t-body text-white/88">
        <label className="flex items-center justify-between gap-2">
          <span>Reduced motion</span>
          <input type="checkbox" checked={perf.reducedMotion} onChange={(e) => setPerf({ reducedMotion: e.target.checked })} className="accent-[#3B82F6]" />
        </label>
        <label className="flex items-center justify-between gap-2">
          <span>Low-performance mode</span>
          <input type="checkbox" checked={perf.lowPerformance} onChange={(e) => setPerf({ lowPerformance: e.target.checked })} className="accent-[#3B82F6]" />
        </label>
        <div className="pt-2 border-t border-white/[0.18]">
          <button
            onClick={() => { clearAllLocalData(); setCleared(true); }}
            className="flex items-center gap-1.5 t-label px-2.5 py-1.5 rounded border border-white/[0.18] text-[#EF4444] hover:bg-[#EF4444]/10 transition"
          >
            <RefreshCw className="w-3 h-3" /> CLEAR LOCAL DATA
          </button>
          {cleared && <div className="mt-1.5 t-label text-[#19E3C0]">Local study/notes data cleared.</div>}
        </div>
        <div className="t-label text-white/78 leading-relaxed">
          Weather uses Open-Meteo (no account). Location is requested only by the weather widget.
        </div>
      </div>
    </ViewShell>
  );
}

/* ── Router ───────────────────────────────────────────────────────────────── */
export function WorkspaceView({ view }: { view: ViewId }) {
  switch (view) {
    case 'files': return <FilesView />;
    case 'applications': return <ApplicationsView />;
    case 'browser': return <BrowserView />;
    case 'research': return <ResearchView />;
    case 'study': return <StudyView />;
    case 'developer': return <DeveloperView />;
    case 'automation': return <AutomationView />;
    case 'focus': return <FocusView />;
    case 'gaming': return <GamingView />;
    case 'settings': return <SettingsView />;
    case 'notes': return <NotesView />;
    default: return null;
  }
}
