import {
  Play, Pause, Network, MapPin, Radar, Grid3x3, RotateCcw, X,
} from 'lucide-react';
import type { EventSeverity, MapMode, RenderFlags } from './types';

export interface MapControlsProps {
  mode: MapMode;
  onModeChange: (m: MapMode) => void;
  flags: RenderFlags;
  onFlagsChange: (f: Partial<RenderFlags>) => void;
  categories: string[];
  activeCategories: Set<string>;
  onToggleCategory: (c: string) => void;
  severities: EventSeverity[];
  activeSeverities: Set<EventSeverity>;
  onToggleSeverity: (s: EventSeverity) => void;
  onReset: () => void;
  liveFailed: boolean;
}

const toggleBtn =
  'flex items-center justify-center w-7 h-7 rounded-md border transition-colors focus-visible:outline-2';
const on = 'border-[#3B82F6]/50 bg-[#3B82F6]/15 text-[#3B82F6]';
const off = 'border-white/[0.18] bg-transparent text-white/78 hover:text-white hover:bg-transparent';

function Toggle({
  pressed, onClick, label, children,
}: { pressed: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`${toggleBtn} ${pressed ? on : off}`}
    >
      {children}
    </button>
  );
}

export function MapControls(p: MapControlsProps) {
  const { flags, onFlagsChange } = p;
  return (
    <div className="flex flex-col gap-1.5 px-2.5 pt-2">
      <div className="flex items-center gap-1.5 flex-wrap">
        {/* LIVE / DEMO selector */}
        <div className="flex rounded-md border border-white/[0.18] overflow-hidden" role="group" aria-label="Data mode">
          {(['demo', 'live'] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={p.mode === m}
              onClick={() => p.onModeChange(m)}
              className={`px-2 py-1 t-label font-bold uppercase tracking-widest transition-colors ${
                p.mode === m
                  ? m === 'live'
                    ? 'bg-[#34E3A0]/15 text-[#34E3A0]'
                    : 'bg-[#8FB4FF]/15 text-[#8FB4FF]'
                  : 'text-white/78 hover:text-white'
              }`}
            >
              {m === 'live' ? 'Live' : 'Demo'}
            </button>
          ))}
        </div>
        {p.liveFailed && (
          <span className="px-1.5 py-0.5 rounded t-micro font-bold tracking-wider bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#EF4444]">
            DISCONNECTED
          </span>
        )}
        <span className="flex-1" />
        <Toggle pressed={!flags.paused} onClick={() => onFlagsChange({ paused: !flags.paused })} label={flags.paused ? 'Resume animation' : 'Pause animation'}>
          {flags.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
        </Toggle>
        <Toggle pressed={flags.arcs} onClick={() => onFlagsChange({ arcs: !flags.arcs })} label="Toggle connection arcs">
          <Network className="w-3.5 h-3.5" />
        </Toggle>
        <Toggle pressed={flags.nodes} onClick={() => onFlagsChange({ nodes: !flags.nodes })} label="Toggle network nodes">
          <MapPin className="w-3.5 h-3.5" />
        </Toggle>
        <Toggle pressed={flags.sweep} onClick={() => onFlagsChange({ sweep: !flags.sweep })} label="Toggle scanning sweep">
          <Radar className="w-3.5 h-3.5" />
        </Toggle>
        <Toggle pressed={flags.borders} onClick={() => onFlagsChange({ borders: !flags.borders })} label="Toggle country borders">
          <Grid3x3 className="w-3.5 h-3.5" />
        </Toggle>
        <Toggle pressed={false} onClick={p.onReset} label="Reset view and filters">
          <RotateCcw className="w-3.5 h-3.5" />
        </Toggle>
      </div>

      {(p.categories.length > 0 || p.severities.length > 0) && (
        <div className="flex items-center gap-1 flex-wrap" role="group" aria-label="Event filters">
          {p.categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={p.activeCategories.has(c)}
              onClick={() => p.onToggleCategory(c)}
              className={`px-1.5 py-0.5 rounded t-micro font-semibold uppercase tracking-wider border transition-colors ${
                p.activeCategories.has(c)
                  ? 'border-[#3B82F6]/50 bg-[#3B82F6]/12 text-[#3B82F6]'
                  : 'border-white/[0.18] text-white/78 hover:text-white'
              }`}
            >
              {c}
            </button>
          ))}
          {p.severities.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={p.activeSeverities.has(s)}
              onClick={() => p.onToggleSeverity(s)}
              className={`px-1.5 py-0.5 rounded t-micro font-semibold uppercase tracking-wider border transition-colors ${
                p.activeSeverities.has(s)
                  ? s === 'high'
                    ? 'border-[#EF4444]/50 bg-[#EF4444]/12 text-[#EF4444]'
                    : s === 'medium'
                      ? 'border-[#FFA11F]/50 bg-[#FFA11F]/12 text-[#FFA11F]'
                      : 'border-[#3B82F6]/50 bg-[#3B82F6]/12 text-[#3B82F6]'
                  : 'border-white/[0.18] text-white/78 hover:text-white'
              }`}
            >
              {s}
            </button>
          ))}
          {(p.activeCategories.size > 0 || p.activeSeverities.size > 0) && (
            <button
              type="button"
              onClick={() => {
                p.activeCategories.forEach((c) => p.onToggleCategory(c));
                p.activeSeverities.forEach((s) => p.onToggleSeverity(s));
              }}
              className="flex items-center gap-0.5 px-1 py-0.5 t-micro text-white/78 hover:text-[#EF4444]"
              aria-label="Clear all filters"
            >
              <X className="w-2.5 h-2.5" /> clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}
