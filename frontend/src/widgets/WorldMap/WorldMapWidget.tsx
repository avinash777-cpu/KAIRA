import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, ExternalLink, Maximize2, Minimize2, Radio,
} from 'lucide-react';
import { EventDetailsPanel } from './EventDetailsPanel';
import { MapControls } from './MapControls';
import { WorldMapRenderer, type RendererSelection } from './WorldMapRenderer';
import { useWorldMapData } from './useWorldMapData';
import { collectCategories, filterEvents } from './WorldMapDataService';
import { usePerformanceSettings } from '../../core/usePerformanceSettings';
import type { EventFilters, EventSeverity, MapEvent, MapMode, MapNode, RenderFlags } from './types';

const OSM_BASE = (import.meta.env.VITE_OSM_BASE_URL as string | undefined) ?? 'https://www.openstreetmap.org/#map=2';

function osmLink(lat: number, lon: number): string {
  return `${OSM_BASE}/${lat.toFixed(3)}/${lon.toFixed(3)}`;
}

function SourceChips({
  mode, liveFailed, sources, loading, compact,
}: {
  mode: MapMode; liveFailed: boolean;
  sources: { id: string; label: string; status: string; detail?: string }[];
  loading: boolean;
  /** Narrow compact header: tighter chip so it fits beside the icon buttons. */
  compact?: boolean;
}) {
  if (mode === 'demo') {
    return (
      <span
        className={`inline-flex items-center py-0.5 rounded t-micro font-bold bg-transparent border border-white/[0.18] text-[#8FB4FF] shrink-0 whitespace-nowrap ${
          compact ? 'gap-0 tracking-normal px-1' : 'gap-1 tracking-wider px-1.5'
        }`}
        title="DEMO · SIMULATION — demo data, not real telemetry."
      >
        {!compact && <Radio className="w-2.5 h-2.5" />} DEMO · SIMULATION
      </span>
    );
  }
  if (loading && sources.every((s) => s.status === 'loading')) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded t-micro font-bold tracking-wider bg-transparent border border-white/[0.18] text-[#3B82F6] animate-pulse">
        CONNECTING…
      </span>
    );
  }
  if (liveFailed) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded t-micro font-bold tracking-wider bg-[#EF4444]/12 border border-[#EF4444]/45 text-[#EF4444]">
        <AlertTriangle className="w-2.5 h-2.5" /> DISCONNECTED · NO LIVE SOURCES
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 flex-wrap">
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded t-micro font-bold tracking-wider bg-transparent border border-[#34E3A0]/40 text-[#34E3A0]">
        <Radio className="w-2.5 h-2.5" /> LIVE
      </span>
      {sources.map((s) => (
        <span
          key={s.id}
          title={s.detail ?? s.label}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded t-micro font-semibold tracking-wider border ${
            s.status === 'ok'
              ? 'border-white/[0.18] text-[#19E3C0]'
              : s.status === 'error'
                ? 'border-white/[0.18] text-[#EF4444]'
                : 'border-white/[0.18] text-[#3B82F6]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              s.status === 'ok' ? 'bg-[#19E3C0]' : s.status === 'error' ? 'bg-[#EF4444]' : 'bg-[#3B82F6] animate-pulse'
            }`}
          />
          {s.label}
        </span>
      ))}
    </span>
  );
}

function EventList({
  events, selectedId, onSelect,
}: { events: MapEvent[]; selectedId?: string; onSelect: (e: MapEvent) => void }) {
  return (
    <div className="px-2.5 pb-1" role="group" aria-label="Event list">
      <p className="t-micro uppercase tracking-widest text-white/78 font-bold mb-1">
        Events ({events.length})
      </p>
      <ul className="space-y-0.5 max-h-28 overflow-y-auto pr-0.5">
        {events.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => onSelect(e)}
              aria-pressed={selectedId === e.id}
              className={`w-full text-left px-1.5 py-1 rounded border transition-colors focus-visible:outline-2 ${
                selectedId === e.id
                  ? 'border-[#3B82F6]/50 bg-[#3B82F6]/10'
                  : 'border-transparent hover:border-white/[0.18] hover:bg-transparent'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    e.simulated ? 'bg-[#8FB4FF]' : 'bg-[#19E3C0]'
                  }`}
                />
                <span className="t-label text-white truncate">{e.title}</span>
                {e.severity && (
                  <span
                    className="t-micro font-bold uppercase shrink-0"
                    style={{ color: e.severity === 'high' ? '#EF4444' : e.severity === 'medium' ? '#FFA11F' : '#3B82F6' }}
                  >
                    {e.severity}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
        {events.length === 0 && (
          <li className="t-label text-white/78 px-1.5 py-1">No events match the current filters.</li>
        )}
      </ul>
    </div>
  );
}

interface PanelProps {
  mode: MapMode;
  expanded: boolean;
  setExpanded: (v: boolean) => void;
  dataset: ReturnType<typeof useWorldMapData>['dataset'];
  loading: boolean;
  error: string | null;
  lastUpdate: string | null;
  refresh: () => void;
  setMode: (m: MapMode) => void;
  flags: RenderFlags;
  setFlags: React.Dispatch<React.SetStateAction<RenderFlags>>;
  filters: EventFilters;
  toggleCategory: (c: string) => void;
  toggleSeverity: (s: EventSeverity) => void;
  selected: RendererSelection | null;
  setSelected: (s: RendererSelection | null) => void;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  onCanvasPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onCanvasPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onCanvasPointerUp: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onCanvasPointerEnter: () => void;
  onCanvasPointerLeave: () => void;
  onCanvasClick: (e: React.PointerEvent<HTMLCanvasElement>) => void;
}
function MapPanel(p: PanelProps) {
  const liveFailed = p.mode === 'live' && (p.dataset.allFailed === true || p.error != null);
  const visible = useMemo(
    () => filterEvents(p.dataset.events, p.filters.categories, p.filters.severities),
    [p.dataset.events, p.filters],
  );
  const categories = useMemo(() => collectCategories(p.dataset.events), [p.dataset.events]);
  const severities = useMemo(() => {
    const has = p.dataset.events.some((e) => e.severity != null);
    return has ? (['high', 'medium', 'low'] as EventSeverity[]) : [];
  }, [p.dataset.events]);

  const selEvent = p.selected?.kind === 'event'
    ? p.dataset.events.find((e) => e.id === p.selected!.id) ?? null
    : null;
  const selNode = p.selected?.kind === 'node'
    ? p.dataset.nodes.find((n) => n.id === p.selected!.id) ?? null
    : null;
  const fromLabel = selEvent?.fromId
    ? p.dataset.nodes.find((n) => n.id === selEvent.fromId)?.label
    : undefined;
  const toLabel = selEvent?.toId
    ? p.dataset.nodes.find((n) => n.id === selEvent.toId)?.label
    : undefined;

  const statusLine = [
    `${visible.length} events`,
    `${p.dataset.nodes.length} nodes`,
    `${p.dataset.arcs.length} arcs`,
    p.lastUpdate ? `updated ${new Date(p.lastUpdate).toLocaleTimeString()}` : null,
  ].filter(Boolean).join(' · ');

  // Compact view: counts only. The full line (with timestamp) stays in expanded.
  const compactStatus = [
    `${visible.length} events`,
    `${p.dataset.nodes.length} nodes`,
    `${p.dataset.arcs.length} arcs`,
  ].join(' · ');

  return (
    <section
      data-widget="map"
      className={`glass-panel flex flex-col overflow-hidden min-h-0 ${p.expanded ? 'h-full shadow-2xl' : ''}`}
      aria-label="Global network map"
    >
      <header className="flex items-center gap-2 pl-[calc(var(--w-pad)+4px)] pr-[var(--w-pad)] pt-[calc(var(--w-pad)*0.6)] pb-[calc(var(--w-pad)*0.4)] flex-wrap shrink-0">
        <h3 className="w-label font-bold uppercase tracking-[0.18em] text-white" title="Global network map">
          Global network map
        </h3>
        <SourceChips mode={p.mode} liveFailed={liveFailed} sources={p.dataset.sources} loading={p.loading} compact={!p.expanded} />
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => p.setExpanded(!p.expanded)}
          aria-label={p.expanded ? 'Close expanded map' : 'Expand map'}
          className="w-7 h-7 flex items-center justify-center rounded-md border border-white/[0.18] text-white/78 hover:text-white hover:bg-transparent transition-colors"
        >
          {p.expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </header>

      <div className="relative mx-1 flex-1 min-h-0 flex items-center justify-center">
        <div className={p.expanded ? 'relative w-full h-full' : 'relative w-full aspect-square'}>
          <canvas
            ref={p.canvasRef}
            className={`absolute inset-0 w-full h-full touch-none select-none ${p.expanded ? 'rounded-md' : ''}`}
            onPointerMove={p.onCanvasPointerMove}
            onPointerDown={p.onCanvasPointerDown}
            onPointerUp={p.onCanvasPointerUp}
            onPointerCancel={p.onCanvasPointerUp}
            onPointerEnter={p.onCanvasPointerEnter}
            onPointerLeave={p.onCanvasPointerLeave}
            onClick={p.onCanvasClick}
            role="img"
            aria-label="Interactive globe of network nodes and events"
          />
        </div>
        {p.loading && p.dataset.nodes.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#050B18]/40 backdrop-blur-sm rounded-md">
            <span className="t-label uppercase tracking-widest text-[#3B82F6] animate-pulse">
              Loading map data…
            </span>
          </div>
        )}
        {p.mode === 'disconnected' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#050B18]/40 backdrop-blur-sm rounded-md px-4 text-center">
            <AlertTriangle className="w-4 h-4 text-[#EF4444]" />
            <p className="t-label font-semibold text-white">Disconnected mode</p>
            <p className="t-micro text-white/78 leading-relaxed">
              No telemetry source is connected. The map stays dark rather than showing fabricated data.
            </p>
          </div>
        )}
        {liveFailed && p.mode === 'live' && p.dataset.nodes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[#050B18]/40 backdrop-blur-sm rounded-md px-4 text-center">
            <AlertTriangle className="w-4 h-4 text-[#EF4444]" />
            <p className="t-label font-semibold text-white">Live sources unreachable</p>
            <p className="t-micro text-white/78 leading-relaxed">
              {p.error ?? 'All live fetches failed.'} Nothing is displayed rather than inventing data.
            </p>
          </div>
        )}
        <EventDetailsPanel
          event={selEvent}
          node={selNode}
          fromLabel={fromLabel}
          toLabel={toLabel}
          onClose={() => p.setSelected(null)}
        />
      </div>

      {!p.expanded && (
        <div className="only-roomy flex items-center px-[var(--w-pad)] py-0.5 border-t border-white/[0.18] shrink-0">
          <span className="w-micro text-white/78 tabular-nums whitespace-nowrap">{compactStatus}</span>
        </div>
      )}

      {p.expanded && (
        <>
          <MapControls
            mode={p.mode}
            onModeChange={p.setMode}
            flags={p.flags}
            onFlagsChange={(f) => p.setFlags((prev) => ({ ...prev, ...f }))}
            categories={categories}
            activeCategories={p.filters.categories}
            onToggleCategory={p.toggleCategory}
            severities={severities}
            activeSeverities={p.filters.severities as Set<EventSeverity>}
            onToggleSeverity={p.toggleSeverity}
            onReset={() => {
              p.setSelected(null);
              p.filters.categories.forEach(p.toggleCategory);
              p.filters.severities.forEach(p.toggleSeverity);
            }}
            liveFailed={liveFailed}
          />

          <EventList
            events={visible}
            selectedId={p.selected?.id}
            onSelect={(e) => p.setSelected({ kind: 'event', id: e.id })}
          />

          <footer className="flex items-center gap-2 px-2.5 py-1.5 border-t border-white/[0.18] flex-wrap">
            <span className="t-micro text-white/78 tabular-nums">{statusLine}</span>
            {p.mode === 'demo' && (
              <span className="t-micro font-bold uppercase tracking-wider text-[#8FB4FF]" title="Simulation — not real telemetry.">
                Simulation — not real telemetry
              </span>
            )}
            {p.mode === 'live' && !liveFailed && (
              <span className="t-micro text-white/78">
                Real public data · verified Earth events + BGP counts — not threat data
              </span>
            )}
            <span className="flex-1" />
            <a
              href={osmLink(20, 0)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 t-micro text-[#3B82F6] hover:underline underline-offset-2"
            >
              Open World Map <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </footer>
        </>
      )}
    </section>
  );
}

export default function WorldMapWidget() {
  const { dataset, loading, error, lastUpdate, refresh, mode, setMode } = useWorldMapData('demo');
  const [perf] = usePerformanceSettings();
  const [flags, setFlags] = useState<RenderFlags>({
    paused: false, arcs: true, nodes: true, sweep: true, borders: true,
  });
  const [filters, setFilters] = useState<EventFilters>({
    categories: new Set<string>(), severities: new Set<EventSeverity>(),
  });
  const [selected, setSelected] = useState<RendererSelection | null>(null);
  const [expanded, setExpanded] = useState(false);

  const compactRef = useRef<HTMLCanvasElement>(null);
  const expandedRef = useRef<HTMLCanvasElement>(null);
  const compactR = useRef<WorldMapRenderer | null>(null);
  const expandedR = useRef<WorldMapRenderer | null>(null);

  // The refresh icon was removed in Stage 4; its handler stays reachable from
  // the command palette via a window event.
  useEffect(() => {
    const h = () => refresh();
    window.addEventListener('app:refreshMap', h);
    return () => window.removeEventListener('app:refreshMap', h);
  }, [refresh]);

  const toggleCategory = useCallback((c: string) => {
    setFilters((f) => {
      const next = new Set(f.categories);
      if (next.has(c)) next.delete(c); else next.add(c);
      return { ...f, categories: next };
    });
  }, []);
  const toggleSeverity = useCallback((s: EventSeverity) => {
    setFilters((f) => {
      const next = new Set(f.severities);
      if (next.has(s)) next.delete(s); else next.add(s);
      return { ...f, severities: next };
    });
  }, []);

  // Latest render inputs, mirrored into a ref so a freshly created renderer
  // (e.g. after the compact canvas remounts when the expanded overlay closes)
  // starts from the current state instead of defaults.
  const opts = {
    dataset, flags, filters, selected,
    lowPerf: perf.lowPerformance, reducedMotion: perf.reducedMotion,
  };
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const makeRenderer = useCallback((canvas: HTMLCanvasElement, compact: boolean) => {
    const r = new WorldMapRenderer(canvas, { onSelect: (sel) => setSelected(sel) }, { compact });
    const o = optsRef.current;
    r.setData(o.dataset);
    r.setFlags(o.flags);
    r.setFilters(o.filters);
    r.setSelected(o.selected);
    r.setLowPerf(o.lowPerf);
    r.setReducedMotion(o.reducedMotion);
    r.start();
    return r;
  }, []);

  // One renderer per mounted canvas. The compact canvas unmounts while the
  // expanded overlay is open, so this must re-create on remount — otherwise the
  // old renderer keeps drawing to a detached canvas and the visible map is blank.
  useEffect(() => {
    if (expanded || !compactRef.current) return;
    const r = makeRenderer(compactRef.current, true);
    compactR.current = r;
    return () => {
      r.dispose();
      if (compactR.current === r) compactR.current = null;
    };
  }, [expanded, makeRenderer]);

  useEffect(() => {
    if (!expanded || !expandedRef.current) return;
    const r = makeRenderer(expandedRef.current, false);
    expandedR.current = r;
    return () => {
      r.dispose();
      if (expandedR.current === r) expandedR.current = null;
    };
  }, [expanded, makeRenderer]);

  // Push live state changes into whichever renderers are mounted.
  useEffect(() => { compactR.current?.setData(dataset); expandedR.current?.setData(dataset); }, [dataset]);
  useEffect(() => {
    compactR.current?.setFlags(flags);
    expandedR.current?.setFlags(flags);
  }, [flags]);
  useEffect(() => {
    compactR.current?.setFilters(filters);
    expandedR.current?.setFilters(filters);
  }, [filters]);
  useEffect(() => {
    compactR.current?.setSelected(selected);
    expandedR.current?.setSelected(selected);
  }, [selected]);
  useEffect(() => {
    compactR.current?.setLowPerf(perf.lowPerformance);
    expandedR.current?.setLowPerf(perf.lowPerformance);
  }, [perf.lowPerformance]);

  // respect prefers-reduced-motion: static globe, scanning sweep off
  useEffect(() => {
    compactR.current?.setReducedMotion(perf.reducedMotion);
    expandedR.current?.setReducedMotion(perf.reducedMotion);
    if (perf.reducedMotion) setFlags((f) => (f.sweep ? { ...f, sweep: false } : f));
  }, [perf.reducedMotion]);

  // Escape clears selection / closes expanded view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selected) setSelected(null);
      else if (expanded) setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, expanded]);

  const pointerPos = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const panelProps: PanelProps = {
    mode, expanded, setExpanded, dataset, loading, error, lastUpdate,
    refresh, setMode, flags, setFlags, filters, toggleCategory, toggleSeverity,
    selected, setSelected,
    canvasRef: expanded ? (expandedRef as React.RefObject<HTMLCanvasElement>) : (compactRef as React.RefObject<HTMLCanvasElement>),
    onCanvasPointerMove: (e) => {
      const { x, y } = pointerPos(e);
      (expanded ? expandedR.current : compactR.current)?.pointerMove(x, y);
    },
    onCanvasPointerDown: (e) => {
      const { x, y } = pointerPos(e);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* noop */ }
      (expanded ? expandedR.current : compactR.current)?.pointerDown(x, y);
    },
    onCanvasPointerUp: (e) => {
      try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* noop */ }
      (expanded ? expandedR.current : compactR.current)?.pointerUp();
    },
    onCanvasPointerEnter: () => {
      (expanded ? expandedR.current : compactR.current)?.pointerEnter();
    },
    onCanvasPointerLeave: () => {
      (expanded ? expandedR.current : compactR.current)?.pointerLeave();
    },
    onCanvasClick: (e) => {
      const { x, y } = pointerPos(e);
      (expanded ? expandedR.current : compactR.current)?.pointerClick(x, y);
    },
  };

  // compact panel always mounted (keeps column height); expanded overlay renders its own canvas
  return (
    <>
      {expanded ? (
        <div className="h-full" aria-hidden="true" />
      ) : (
        <MapPanel {...panelProps} />
      )}
      {expanded && (
        <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm" onClick={() => setExpanded(false)}>
          <div className="absolute inset-3" onClick={(e) => e.stopPropagation()}>
            <MapPanel {...panelProps} />
          </div>
        </div>
      )}
    </>
  );
}
