import { feature } from 'topojson-client';
import worldTopo from 'world-atlas/countries-110m.json';
import type { Topology, GeometryCollection } from 'topojson-specification';

/**
 * Equirectangular projection with Antarctica cropped.
 * Uses Natural Earth 1:110m country outlines (world-atlas TopoJSON).
 */

export const LAT_MAX = 84;
export const LAT_MIN = -58;

export interface Projection {
  width: number;
  height: number;
}

export function project(
  lon: number,
  lat: number,
  width: number,
  height: number,
): [number, number] {
  const clampedLat = Math.max(LAT_MIN, Math.min(LAT_MAX, lat));
  const x = ((lon + 180) / 360) * width;
  const y = ((LAT_MAX - clampedLat) / (LAT_MAX - LAT_MIN)) * height;
  return [x, y];
}

export function unproject(
  x: number,
  y: number,
  width: number,
  height: number,
): { lon: number; lat: number } {
  const lon = (x / width) * 360 - 180;
  const lat = LAT_MAX - (y / height) * (LAT_MAX - LAT_MIN);
  return { lon, lat };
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

let cachedWorld: { landPath: Path2D; borderPath: Path2D; countryCount: number } | null = null;

/**
 * Builds Path2D geometry for all country outlines at the given size.
 * Cached per size so the renderer can reuse it every frame.
 */
export function buildWorldPaths(width: number, height: number, dpr = 1) {
  const key = `${Math.round(width * dpr)}x${Math.round(height * dpr)}`;
  if (cachedWorld && (cachedWorld as { _key?: string })._key === key) return cachedWorld;

  const topo = worldTopo as unknown as Topology;
  const fc = feature(
    topo,
    topo.objects.countries as unknown as GeometryCollection,
  ) as unknown as { features: { geometry: unknown }[] };

  const landPath = new Path2D();
  const borderPath = new Path2D();
  const rings: Ring[] = [];
  for (const f of fc.features) collectRings(f.geometry, rings);

  const w = width * dpr;
  const h = height * dpr;
  for (const ring of rings) {
    if (ring.length < 3) continue;
    let started = false;
    for (let i = 0; i < ring.length; i++) {
      const [lon, lat] = ring[i];
      const [x, y] = project(lon, lat, w, h);
      if (!started) {
        landPath.moveTo(x, y);
        borderPath.moveTo(x, y);
        started = true;
      } else {
        landPath.lineTo(x, y);
        borderPath.lineTo(x, y);
      }
    }
    landPath.closePath();
    borderPath.closePath();
  }

  const result = { landPath, borderPath, countryCount: fc.features.length };
  (result as { _key?: string })._key = key;
  cachedWorld = result;
  return result;
}

export function buildGraticulePath(width: number, height: number, dpr = 1): Path2D {
  const p = new Path2D();
  const w = width * dpr;
  const h = height * dpr;
  for (let lon = -150; lon <= 150; lon += 30) {
    const [x] = project(lon, 0, w, h);
    p.moveTo(x, 0);
    p.lineTo(x, h);
  }
  for (let lat = -30; lat <= 60; lat += 30) {
    const [, y] = project(0, lat, w, h);
    p.moveTo(0, y);
    p.lineTo(w, y);
  }
  return p;
}
