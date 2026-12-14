/** Shared types for the world map widget. */

export type MapMode = 'demo' | 'live' | 'disconnected';

export type NodeKind = 'ixp' | 'network' | 'event';

export interface MapNode {
  id: string;
  lat: number;
  lon: number;
  label: string;
  kind: NodeKind;
  /** 0..1 render weight */
  weight: number;
  pulsePhase: number;
  pulseSpeed: number;
  simulated: boolean;
  meta?: {
    source?: string;
    sourceUrl?: string;
    category?: string;
    detail?: string;
  };
}

export interface MapArc {
  id: string;
  fromId: string;
  toId: string;
  phase: number;
  speed: number;
  tone: 'cyan' | 'violet' | 'teal';
  simulated: boolean;
  label: string;
}

export type EventSeverity = 'info' | 'low' | 'medium' | 'high';

export interface MapEvent {
  id: string;
  lat: number;
  lon: number;
  title: string;
  /** Free-form category from the source (or demo taxonomy). */
  category: string;
  /** null when the data source provides no severity field. */
  severity: EventSeverity | null;
  sourceName: string;
  sourceUrl?: string;
  timestamp: string;
  status: string;
  simulated: boolean;
  magnitude?: string;
  nodeId?: string;
  /** Demo-only link endpoints for the source→destination highlight animation. */
  fromId?: string;
  toId?: string;
}

export type SourceId = 'demo' | 'eonet' | 'ripe';

export interface SourceStatus {
  id: SourceId;
  label: string;
  status: 'idle' | 'loading' | 'ok' | 'error';
  detail?: string;
  lastUpdate?: string;
}

export interface MapDataset {
  nodes: MapNode[];
  arcs: MapArc[];
  events: MapEvent[];
  sources: SourceStatus[];
  /** True when every attempted live source failed. */
  allFailed?: boolean;
}

export interface RenderFlags {
  paused: boolean;
  arcs: boolean;
  nodes: boolean;
  sweep: boolean;
  borders: boolean;
}

export interface EventFilters {
  categories: Set<string>;
  severities: Set<EventSeverity>;
}

export const EMPTY_DATASET: MapDataset = {
  nodes: [],
  arcs: [],
  events: [],
  sources: [],
};
