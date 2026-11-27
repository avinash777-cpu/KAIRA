import { feature } from 'topojson-client';
import worldTopo from 'world-atlas/countries-110m.json';
import type { Topology, GeometryCollection } from 'topojson-specification';

/**
 * Orthographic globe math + land geometry extraction.
 * Reuses the existing Natural Earth (world-atlas) country outlines — rasterized
 * once into a lon/lat dot grid for the land dot-matrix. No new dependencies,
 * and geo.ts (equirectangular, used by tests) stays untouched.
 */

const D2R = Math.PI / 180;

export interface GlobeRotation {
  /** view-center longitude (deg) */
  lon: number;
  /** view-center latitude (deg) */
  lat: number;
}

export type Vec3 = [number, number, number];

/** Unit vector on the sphere for a lon/lat pair (y = up axis). */
export function toVec(lon: number, lat: number): Vec3 {
  const la = lat * D2R;
  const lo = lon * D2R;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
}

/**
 * Per-frame orthographic camera basis for the current rotation:
 * right (screen +x), up (screen +y, up), front (toward viewer).
 * A point is on the visible hemisphere when `v · front >= 0`.
 */
export function globeBasis(rot: GlobeRotation) {
  const lo = rot.lon * D2R;
  const la = rot.lat * D2R;
  const sl = Math.sin(lo), cl = Math.cos(lo);
  const sa = Math.sin(la), ca = Math.cos(la);
  const right: Vec3 = [cl, 0, -sl];
  const up: Vec3 = [-sa * sl, ca, -sa * cl];
  const front: Vec3 = [ca * sl, sa, ca * cl];
  return { right, up, front };
}

type Ring = [number, number][];

function collectRings(geometry: unknown, out: Ring[]): void {
  const g = geometry as { type?: string; coordinates?: unknown } | null;
  if (!g) return;
  if (g.type === 'Polygon') {
    for (const ring of g.coordinates as Ring[]) out.push(ring);
  } else if (g.type === 'MultiPolygon') {
    for (const poly of g.coordinates as Ring[][]) {
      for (const ring of poly) out.push(ring);
    }
  }
}

let cachedRings: Ring[] | null = null;

function getRings(): Ring[] {
  if (cachedRings) return cachedRings;
  const topo = worldTopo as unknown as Topology;
  const fc = feature(
    topo,
    topo.objects.countries as unknown as GeometryCollection,
  ) as unknown as { features: { geometry: unknown }[] };
  const rings: Ring[] = [];
  for (const f of fc.features) collectRings(f.geometry, rings);
  cachedRings = rings;
  return rings;
}

export interface Dot {
  v: Vec3;
}

let cachedDots: Dot[] | null = null;

/**
 * Land dot-matrix: rasterize the country outlines once to a small equirect
 * canvas (full globe, no latitude crop), keep every Nth land pixel, and
 * convert back to sphere vectors. Cached module-wide.
 */
export function getLandDots(): Dot[] {
  if (cachedDots) return cachedDots;
  if (typeof document === 'undefined') return [];
  const W = 720;
  const H = 360;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];
  ctx.fillStyle = '#fff';
  for (const ring of getRings()) {
    if (ring.length < 3) continue;
    let started = false;
    for (const [lon, lat] of ring) {
      const x = ((lon + 180) / 360) * W;
      const y = ((90 - lat) / 180) * H;
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  const img = ctx.getImageData(0, 0, W, H).data;
  const step = 3; // ≈1.5° lon — reads as a dot matrix at widget size
  const dots: Dot[] = [];
  for (let y = Math.floor(step / 2); y < H; y += step) {
    for (let x = Math.floor(step / 2); x < W; x += step) {
      if (img[(y * W + x) * 4 + 3] > 128) {
        const lon = (x / W) * 360 - 180;
        const lat = 90 - (y / H) * 180;
        dots.push({ v: toVec(lon, lat) });
      }
    }
  }
  cachedDots = dots;
  return dots;
}

export interface GeoLine {
  v: Vec3[];
}

let cachedGraticule: GeoLine[] | null = null;

/** Graticule every 30° as sphere polylines (meridians + parallels). */
export function getGraticule(): GeoLine[] {
  if (cachedGraticule) return cachedGraticule;
  const lines: GeoLine[] = [];
  for (let lon = -180; lon < 180; lon += 30) {
    const v: Vec3[] = [];
    for (let lat = -88; lat <= 88; lat += 4) v.push(toVec(lon, lat));
    lines.push({ v });
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const v: Vec3[] = [];
    for (let lon = -180; lon <= 180; lon += 5) v.push(toVec(lon, lat));
    lines.push({ v });
  }
  cachedGraticule = lines;
  return lines;
}

let cachedCoast: Vec3[][] | null = null;

/** Country outline rings as sampled sphere polylines (coastline layer). */
export function getCoastlines(): Vec3[][] {
  if (cachedCoast) return cachedCoast;
  const rings: Vec3[][] = [];
  for (const ring of getRings()) {
    if (ring.length < 4) continue;
    const v: Vec3[] = [];
    const step = Math.max(1, Math.round(ring.length / 64));
    for (let i = 0; i < ring.length; i += step) {
      v.push(toVec(ring[i][0], ring[i][1]));
    }
    if (v.length >= 3) rings.push(v);
  }
  cachedCoast = rings;
  return rings;
}

/** Spherical linear interpolation between two unit vectors. */
export function slerp(a: Vec3, b: Vec3, s: number): Vec3 {
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-4) return a;
  const so = Math.sin(omega);
  const k1 = Math.sin((1 - s) * omega) / so;
  const k2 = Math.sin(s * omega) / so;
  return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
}
