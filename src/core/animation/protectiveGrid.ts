export interface GridPoint {
  x: number;
  y: number;
  z: number;
}

// Deterministic, evenly-distributed spherical distribution using a spherical
// Fibonacci lattice. Every returned direction is unit length and no two points
// coincide. A fixed deterministic orientation avoids aligning the spiral pole
// with the camera axis.
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const ORIENT_X = 0.21;
const ORIENT_Y = 0.34;

export function createProtectiveGrid(count: number): GridPoint[] {
  const n = Math.floor(count);
  if (!Number.isFinite(n) || n <= 0) return [];
  const out: GridPoint[] = new Array(n);
  const cx = Math.cos(ORIENT_X);
  const sx = Math.sin(ORIENT_X);
  const cy = Math.cos(ORIENT_Y);
  const sy = Math.sin(ORIENT_Y);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * GOLDEN_ANGLE;
    let x = Math.cos(a) * r;
    let z = Math.sin(a) * r;
    // Rotate around X then around Y so the sphere keeps its distribution
    // properties but is not axis-aligned with the screen.
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    out[i] = { x: x2, y: y1, z: z2 };
  }
  return out;
}

export function gridMean(points: GridPoint[]): GridPoint {
  let sx = 0, sy = 0, sz = 0;
  for (let i = 0; i < points.length; i++) {
    sx += points[i].x; sy += points[i].y; sz += points[i].z;
  }
  return { x: sx / points.length, y: sy / points.length, z: sz / points.length };
}

export function gridLength(points: GridPoint[]): number {
  let maxLen = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const len = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
    if (len > maxLen) maxLen = len;
  }
  return maxLen;
}

export function gridMinPairwiseAngularGap(points: GridPoint[]): number {
  let min = Math.PI;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    for (let j = i + 1; j < points.length; j++) {
      const b = points[j];
      const dot = a.x * b.x + a.y * b.y + a.z * b.z;
      min = Math.min(min, Math.acos(Math.min(1, Math.max(-1, dot))));
    }
  }
  return min;
}

// The widest nearest-neighbour spacing in the shell. A uniform distribution
// keeps this close to the theoretical spacing, so a large value means the
// shell has a visible gap.
export function gridMaxNearestAngularGap(points: GridPoint[]): number {
  let max = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    let nearest = Math.PI;
    for (let j = 0; j < points.length; j++) {
      if (i === j) continue;
      const b = points[j];
      const dot = a.x * b.x + a.y * b.y + a.z * b.z;
      nearest = Math.min(nearest, Math.acos(Math.min(1, Math.max(-1, dot))));
    }
    if (nearest > max) max = nearest;
  }
  return max;
}
