import { ExternalLink, X } from 'lucide-react';
import type { MapEvent, MapNode } from './types';

export interface EventDetailsPanelProps {
  event?: MapEvent | null;
  node?: MapNode | null;
  onClose: () => void;
  /** Extra node detail for demo arcs (fromId/toId labels). */
  fromLabel?: string;
  toLabel?: string;
}

const SEV_COLOR: Record<string, string> = {
  high: '#EF4444',
  medium: '#FFA11F',
  low: '#3B82F6',
  info: '#A6AFBF',
};

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium', timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function EventDetailsPanel({ event, node, onClose, fromLabel, toLabel }: EventDetailsPanelProps) {
  if (!event && !node) return null;

  const simulated = event?.simulated ?? node?.simulated ?? false;
  const title = event?.title ?? node?.label ?? '';
  const cat = event?.category ?? node?.meta?.category ?? '—';
  const sev = event?.severity ?? null;
  const srcName = event?.sourceName ?? node?.meta?.source ?? '—';
  const srcUrl = event?.sourceUrl ?? node?.meta?.sourceUrl;
  const ts = event?.timestamp;
  const status = event?.status ?? node?.kind ?? '—';
  const mag = event?.magnitude;
  const lat = event?.lat ?? node?.lat;
  const lon = event?.lon ?? node?.lon;
  const detail = node?.meta?.detail;

  return (
    <div
      role="dialog"
      aria-label={title}
      className="absolute left-2 right-2 bottom-2 z-20 rounded-lg border border-white/[0.18] bg-[var(--glass-fill-soft)] backdrop-blur-md p-2.5 shadow-lg"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="t-body font-semibold text-white leading-snug break-words">
            {title}
          </p>
          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
            {simulated && (
              <span className="px-1.5 py-0.5 rounded t-micro font-bold tracking-wider bg-[#8FB4FF]/15 border border-white/[0.18] text-[#8FB4FF]">
                SIMULATION
              </span>
            )}
            {!simulated && (
              <span className="px-1.5 py-0.5 rounded t-micro font-bold tracking-wider bg-[#19E3C0]/12 border border-white/[0.18] text-[#19E3C0]">
                REAL DATA
              </span>
            )}
            <span className="t-micro uppercase tracking-wider text-white/78">{cat}</span>
            {sev && (
              <span
                className="px-1 py-0.5 rounded t-micro font-bold uppercase tracking-wider"
                style={{ color: SEV_COLOR[sev] ?? '#A6AFBF', border: `1px solid ${SEV_COLOR[sev] ?? '#A6AFBF'}55` }}
              >
                {sev}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="shrink-0 w-6 h-6 flex items-center justify-center rounded text-white/78 hover:text-white hover:bg-transparent"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 t-label">
        <div>
          <dt className="text-white/78 uppercase tracking-wider">Source</dt>
          <dd className="text-white">
            {srcUrl ? (
              <a href={srcUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 hover:text-[#3B82F6] underline underline-offset-2">
                {srcName} <ExternalLink className="w-2.5 h-2.5" />
              </a>
            ) : srcName}
          </dd>
        </div>
        <div>
          <dt className="text-white/78 uppercase tracking-wider">Status</dt>
          <dd className="text-white">{status}</dd>
        </div>
        {ts && (
          <div>
            <dt className="text-white/78 uppercase tracking-wider">Time</dt>
            <dd className="text-white">{fmtTime(ts)}</dd>
          </div>
        )}
        <div>
          <dt className="text-white/78 uppercase tracking-wider">Coords</dt>
          <dd className="text-white tabular-nums">{lat.toFixed(2)}, {lon.toFixed(2)}</dd>
        </div>
        {mag && (
          <div>
            <dt className="text-white/78 uppercase tracking-wider">Magnitude</dt>
            <dd className="text-white">{mag}</dd>
          </div>
        )}
        {detail && (
          <div className="col-span-2">
            <dt className="text-white/78 uppercase tracking-wider">Note</dt>
            <dd className="text-white/78 leading-relaxed">{detail}</dd>
          </div>
        )}
        {fromLabel && toLabel && (
          <div className="col-span-2">
            <dt className="text-white/78 uppercase tracking-wider">Simulation path</dt>
            <dd className="text-[#FFA11F]">{fromLabel} → {toLabel}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}
