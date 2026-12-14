import type {
  MapArc, MapDataset, MapEvent, MapNode, MapMode, SourceStatus,
} from './types';

/* ─── Deterministic PRNG (demo data is seeded, never random-per-load) ─────── */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ─── Real geography: major internet exchange points (lat/lon) ───────────── */
export interface IxpPoint { id: string; city: string; lat: number; lon: number }

export const IXP_POINTS: IxpPoint[] = [
  { id: 'ams', city: 'Amsterdam', lat: 52.37, lon: 4.90 },
  { id: 'lon', city: 'London', lat: 51.51, lon: -0.13 },
  { id: 'fra', city: 'Frankfurt', lat: 50.11, lon: 8.68 },
  { id: 'par', city: 'Paris', lat: 48.86, lon: 2.35 },
  { id: 'mad', city: 'Madrid', lat: 40.42, lon: -3.70 },
  { id: 'mil', city: 'Milan', lat: 45.46, lon: 9.19 },
  { id: 'sto', city: 'Stockholm', lat: 59.33, lon: 18.07 },
  { id: 'hel', city: 'Helsinki', lat: 60.17, lon: 24.94 },
  { id: 'waw', city: 'Warsaw', lat: 52.23, lon: 21.01 },
  { id: 'ist', city: 'Istanbul', lat: 41.01, lon: 28.98 },
  { id: 'dxb', city: 'Dubai', lat: 25.20, lon: 55.27 },
  { id: 'bom', city: 'Mumbai', lat: 19.08, lon: 72.88 },
  { id: 'sin', city: 'Singapore', lat: 1.35, lon: 103.82 },
  { id: 'hkg', city: 'Hong Kong', lat: 22.32, lon: 114.17 },
  { id: 'tyo', city: 'Tokyo', lat: 35.68, lon: 139.69 },
  { id: 'sel', city: 'Seoul', lat: 37.57, lon: 126.98 },
  { id: 'syd', city: 'Sydney', lat: -33.87, lon: 151.21 },
  { id: 'lax', city: 'Los Angeles', lat: 34.05, lon: -118.24 },
  { id: 'sfo', city: 'San Francisco', lat: 37.77, lon: -122.42 },
  { id: 'sea', city: 'Seattle', lat: 47.61, lon: -122.33 },
  { id: 'chi', city: 'Chicago', lat: 41.88, lon: -87.63 },
  { id: 'nyc', city: 'New York', lat: 40.71, lon: -74.01 },
  { id: 'ash', city: 'Ashburn', lat: 39.04, lon: -77.49 },
  { id: 'mia', city: 'Miami', lat: 25.76, lon: -80.19 },
  { id: 'tor', city: 'Toronto', lat: 43.65, lon: -79.38 },
  { id: 'sao', city: 'São Paulo', lat: -23.55, lon: -46.63 },
  { id: 'mex', city: 'Mexico City', lat: 19.43, lon: -99.13 },
  { id: 'jnb', city: 'Johannesburg', lat: -26.20, lon: 28.05 },
  { id: 'los', city: 'Lagos', lat: 6.52, lon: 3.38 },
  { id: 'nbo', city: 'Nairobi', lat: -1.29, lon: 36.82 },
];

/* ─── Live: real AS registry facts (HQ coordinates, public knowledge) ────── */
interface AsNode { asn: number; name: string; lat: number; lon: number; area: string }

const LIVE_AS_LIST: AsNode[] = [
  { asn: 13335, name: 'Cloudflare', lat: 37.77, lon: -122.42, area: 'San Francisco' },
  { asn: 15169, name: 'Google', lat: 37.42, lon: -122.08, area: 'Mountain View' },
  { asn: 16509, name: 'Amazon', lat: 47.62, lon: -122.35, area: 'Seattle' },
];

const LIVE_SOURCES: { id: 'eonet' | 'ripe'; label: string }[] = [
  { id: 'eonet', label: 'NASA EONET' },
  { id: 'ripe', label: 'RIPEstat BGP' },
];

function nowIso() { return new Date().toISOString(); }

/* ─── Demo dataset (seeded, deterministic, fully labelled SIMULATION) ─────── */
/** Fixed epoch for demo timestamps so the seeded dataset is fully deterministic. */
const DEMO_EPOCH = Date.parse('2026-01-01T00:00:00Z');

export function generateDemoDataset(seed = 42): MapDataset {
  const rnd = mulberry32(seed);
  const nodes: MapNode[] = IXP_POINTS.map((p) => ({
    id: `ixp-${p.id}`,
    lat: p.lat,
    lon: p.lon,
    label: `${p.city} IXP`,
    kind: 'ixp',
    weight: 0.35 + rnd() * 0.65,
    pulsePhase: rnd() * Math.PI * 2,
    pulseSpeed: 1.2 + rnd() * 2.4,
    simulated: true,
    meta: { source: 'seeded demo', category: 'ixp', detail: `Internet exchange point — ${p.city}` },
  }));

  const arcs: MapArc[] = [];
  const tones: MapArc['tone'][] = ['cyan', 'violet', 'teal'];
  for (let i = 0; i < 14; i++) {
    let a = Math.floor(rnd() * nodes.length);
    let b = Math.floor(rnd() * nodes.length);
    if (a === b) b = (b + 3) % nodes.length;
    arcs.push({
      id: `arc-${i}`,
      fromId: nodes[a].id,
      toId: nodes[b].id,
      phase: rnd(),
      speed: 0.12 + rnd() * 0.25,
      tone: tones[i % tones.length],
      simulated: true,
      label: 'SIMULATION · seeded traffic pattern',
    });
  }

  const demoCats = ['probe', 'auth', 'latency', 'transfer'] as const;
  const demoSev = ['low', 'medium', 'high'] as const as MapEvent['severity'][];
  const events: MapEvent[] = [];
  for (let i = 0; i < 8; i++) {
    const a = Math.floor(rnd() * nodes.length);
    let b = Math.floor(rnd() * nodes.length);
    if (a === b) b = (b + 5) % nodes.length;
    const cat = demoCats[Math.floor(rnd() * demoCats.length)];
    events.push({
      id: `demo-evt-${i}`,
      lat: nodes[a].lat,
      lon: nodes[a].lon,
      title: `SIMULATION · ${cat} pattern`,
      category: cat,
      severity: demoSev[Math.floor(rnd() * demoSev.length)],
      sourceName: 'Seeded demo generator',
      timestamp: new Date(DEMO_EPOCH - i * 3_600_000).toISOString(),
      status: 'SIMULATION',
      simulated: true,
      nodeId: nodes[a].id,
      fromId: nodes[a].id,
      toId: nodes[b].id,
    });
  }

  const sources: SourceStatus[] = [{
    id: 'demo',
    label: 'Seeded demo data',
    status: 'ok',
    detail: 'Deterministic simulation — not real telemetry',
    lastUpdate: new Date(DEMO_EPOCH).toISOString(),
  }];

  return { nodes, arcs, events, sources };
}

/* ─── Live fetchers ──────────────────────────────────────────────────────── */

async function fetchJson<T>(url: string, signal: AbortSignal, timeoutMs = 18000): Promise<T> {
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal.aborted ? AbortSignal.abort() : AbortSignal.any([signal, timeout]);
  const res = await fetch(url, { signal: combined, mode: 'cors' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

/** NASA EONET v3 — real verified Earth events (CORS open, no key). */
async function fetchEonet(signal: AbortSignal): Promise<{
  nodes: MapNode[]; events: MapEvent[]; status: SourceStatus;
}> {
  const data = await fetchJson<{
    events?: {
      id: string; title: string; link?: string; closed?: string | null;
      categories?: { id: string; title: string }[];
      sources?: { id: string; url?: string }[];
      geometry?: { date?: string; magnitudeValue?: number; magnitudeUnit?: string; type?: string; coordinates?: [number, number] }[];
    }[];
  }>('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=25', signal);

  const nodes: MapNode[] = [];
  const events: MapEvent[] = [];
  for (const e of data.events ?? []) {
    const g = (e.geometry ?? []).filter((x) => x.type === 'Point' && Array.isArray(x.coordinates)).pop();
    if (!g?.coordinates) continue;
    const [lon, lat] = g.coordinates;
    const cat = e.categories?.[0]?.title ?? 'unclassified';
    const nodeId = `eonet-${e.id}`;
    nodes.push({
      id: nodeId, lat, lon,
      label: e.title,
      kind: 'event',
      weight: 0.55,
      pulsePhase: (e.id.length * 0.7) % (Math.PI * 2),
      pulseSpeed: 1.6,
      simulated: false,
      meta: {
        source: 'NASA EONET',
        sourceUrl: e.link,
        category: cat,
        detail: 'Verified Earth observation event — not cyber-threat data',
      },
    });
    events.push({
      id: e.id, lat, lon,
      title: e.title,
      category: cat,
      // EONET provides no severity field — report null, never invent one.
      severity: null,
      sourceName: 'NASA EONET',
      sourceUrl: e.sources?.[0]?.url ?? e.link,
      timestamp: g.date ?? nowIso(),
      status: e.closed ? 'closed' : 'open',
      simulated: false,
      magnitude: g.magnitudeValue != null && g.magnitudeUnit
        ? `${g.magnitudeValue} ${g.magnitudeUnit}` : undefined,
      nodeId,
    });
  }
  return {
    nodes, events,
    status: {
      id: 'eonet', label: 'NASA EONET', status: 'ok',
      detail: `${events.length} open verified events`,
      lastUpdate: nowIso(),
    },
  };
}

/** RIPEstat announced-prefixes — real public BGP counts (CORS open, no key). */
async function fetchRipe(signal: AbortSignal): Promise<{
  nodes: MapNode[]; status: SourceStatus;
}> {
  const results = await Promise.allSettled(
    LIVE_AS_LIST.map((as) =>
      fetchJson<{ status?: string; data?: { prefixes?: unknown[] } }>(
        `https://stat.ripe.net/data/announced-prefixes/data.json?resource=AS${as.asn}`,
        signal,
      ).then((d) => ({ as, count: d.data?.prefixes?.length ?? 0 })),
    ),
  );

  const ok = results.filter((r): r is PromiseFulfilledResult<{ as: AsNode; count: number }> => r.status === 'fulfilled');
  if (ok.length === 0) {
    const reason = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')?.reason;
    throw new Error(reason instanceof Error ? reason.message : 'RIPEstat unreachable');
  }

  const max = Math.max(...ok.map((r) => r.value.count), 1);
  const nodes: MapNode[] = ok.map((r, i) => ({
    id: `as-${r.value.as.asn}`,
    lat: r.value.as.lat,
    lon: r.value.as.lon,
    label: `AS${r.value.as.asn} ${r.value.as.name}`,
    kind: 'network',
    weight: 0.3 + (r.value.count / max) * 0.7,
    pulsePhase: i * 1.1,
    pulseSpeed: 1.1,
    simulated: false,
    meta: {
      source: 'RIPEstat',
      sourceUrl: `https://stat.ripe.net/AS${r.value.as.asn}`,
      category: 'bgp',
      detail: `${r.value.count} announced prefixes (public BGP data — not threat data)`,
    },
  }));

  const failed = results.length - ok.length;
  return {
    nodes,
    status: {
      id: 'ripe', label: 'RIPEstat BGP', status: 'ok',
      detail: `${ok.length} ASNs · ${failed} failed${failed ? ' (partial)' : ''}`,
      lastUpdate: nowIso(),
    },
  };
}

/**
 * Live mode: real coordinates only. No synthetic arcs — live mode has no
 * verified connection feed, so the arc layer stays empty and says so.
 */
export async function generateLiveDataset(signal: AbortSignal): Promise<MapDataset> {
  const statuses: SourceStatus[] = LIVE_SOURCES.map((s) => ({
    id: s.id, label: s.label, status: 'loading',
  }));
  const [eonetRes, ripeRes] = await Promise.allSettled([
    fetchEonet(signal), fetchRipe(signal),
  ]);

  const nodes: MapNode[] = [];
  const events: MapEvent[] = [];
  const outSources: SourceStatus[] = [];
  let okCount = 0;

  if (eonetRes.status === 'fulfilled') {
    okCount++;
    nodes.push(...eonetRes.value.nodes);
    events.push(...eonetRes.value.events);
    outSources.push(eonetRes.value.status);
  } else {
    outSources.push({
      id: 'eonet', label: 'NASA EONET', status: 'error',
      detail: eonetRes.reason instanceof Error ? eonetRes.reason.message : 'unreachable',
    });
  }
  if (ripeRes.status === 'fulfilled') {
    okCount++;
    nodes.push(...ripeRes.value.nodes);
    outSources.push(ripeRes.value.status);
  } else {
    outSources.push({
      id: 'ripe', label: 'RIPEstat BGP', status: 'error',
      detail: ripeRes.reason instanceof Error ? ripeRes.reason.message : 'unreachable',
    });
  }

  return {
    nodes, arcs: [], events,
    sources: outSources.length ? outSources : statuses,
    allFailed: okCount === 0,
  };
}

export async function loadDataset(
  mode: MapMode, signal: AbortSignal, seed = 42,
): Promise<MapDataset> {
  if (mode === 'demo') return generateDemoDataset(seed);
  if (mode === 'live') return generateLiveDataset(signal);
  return { nodes: [], arcs: [], events: [], sources: [] };
}

/* ─── Filtering (pure, unit-tested) ──────────────────────────────────────── */
export function filterEvents(
  events: MapEvent[],
  categories: Set<string>,
  severities: Set<string>,
): MapEvent[] {
  return events.filter((e) => {
    const catOk = categories.size === 0 || categories.has(e.category);
    const sevOk = severities.size === 0
      || (e.severity != null && severities.has(e.severity));
    return catOk && sevOk;
  });
}

export function collectCategories(events: MapEvent[]): string[] {
  return [...new Set(events.map((e) => e.category))].sort();
}
