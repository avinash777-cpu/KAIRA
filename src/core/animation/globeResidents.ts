import { createProtectiveGrid } from './protectiveGrid';

// Composition of the listening particle globe. Every resident dot keeps a
// deterministic ring home and a globe direction taken from a single Fibonacci
// sphere, so the sphere is filled uniformly with no gaps, sparse bands or
// clustering. The total is an exact target: residents are apportioned across
// the ring layers with the largest-remainder method, so the density never
// drifts when the layer table changes.
//
// Every resident also owns a predefined orbital trajectory: a small circle on
// the globe shell, with its own orientation, angular radius, speed and start
// phase. The trajectory is a closed curve that lies exactly on the sphere, so
// the globe keeps its shape for the whole run and no dot ever leaves the shell.
//
// Two layers are kept strictly apart:
//   * baseline — the orbital path above. It advances on its own clock and is
//     never gated by the microphone.
//   * voice    — a travelling brightness band plus a small radial push, driven
//     by the existing real microphone amplitude.
// The voice layer can only modulate the baseline; it can never switch it off.

/** Approved maximum-density band for the activation / listening globe. */
export const GLOBE_RESIDENT_TARGET_MIN = 3150;
export const GLOBE_RESIDENT_TARGET_MAX = 3250;
export const GLOBE_RESIDENT_TARGET = 3200;

/**
 * Look contract of a single globe dot.
 *
 * The dots must read as crisp points of light, not as soft glowing blobs:
 *   * `GLOBE_DOT_PX` is the base diameter of a dot in screen pixels. It is
 *     deliberately small, so the concentrated white core stays sharp.
 *   * the per-dot size multiplier stays in a narrow band, so the shell keeps
 *     an even grain instead of a mix of specks and blobs.
 *   * the per-dot brightness varies only slightly and deterministically. The
 *     variation reads as a fine grain over the shell, never as random noise.
 */
export const GLOBE_DOT_PX = 5.5;
export const GLOBE_DOT_SIZE_MIN = 0.78;
export const GLOBE_DOT_SIZE_MAX = 1.12;
// ~18% brighter than the previous 0.82..1.18 band. The dots read more
// prominently against the dark field while keeping the same narrow variation,
// so the shell stays an even grain instead of a set of hot spots.
export const GLOBE_DOT_BRIGHT_MIN = 0.97;
export const GLOBE_DOT_BRIGHT_MAX = 1.39;

/** Angular radius of a resident's small circle, in radians. */
export const GLOBE_ORBIT_RADIUS_MIN = 0.05;
export const GLOBE_ORBIT_RADIUS_MAX = 0.115;
/** Angular speed of a resident's small circle, in radians per second. */
export const GLOBE_ORBIT_SPEED_MIN = 0.45;
export const GLOBE_ORBIT_SPEED_MAX = 1.15;
/** Slow rigid drift of the whole field — it keeps the shell uniformly filled. */
export const GLOBE_DRIFT_RATE = 0.02;
const GLOBE_DRIFT_AXIS = { x: 0.19, y: 0.94, z: -0.28 };

export interface GlobeLayerDef {
  /** Instance count of the ring layer the residents belong to. */
  count: number;
  /** Angular phase of the ring, used for the exact home pose. */
  phase: number;
}

export interface GlobeVec3 {
  x: number;
  y: number;
  z: number;
}

export interface GlobeResident {
  /** Instance slot inside the owning layer (unique per layer). */
  slot: number;
  /** Exact ring pose the resident starts from and returns to. */
  homeAng: number;
  size: number;
  bright: number;
  /** Base direction on the globe shell (unit length). */
  gx: number;
  gy: number;
  gz: number;
  /** First tangent of the resident's orbital plane (unit, orthogonal to g). */
  bx: number;
  by: number;
  bz: number;
  /** Second tangent of the resident's orbital plane (unit, orthogonal to g). */
  cx: number;
  cy: number;
  cz: number;
  /** Cached cosine / sine of the orbital angular radius. */
  cosB: number;
  sinB: number;
  /** Start phase of the small circle. */
  orbitPhase: number;
  /** Angular speed of the small circle (signed). */
  orbitSpeed: number;
  /** Per-resident voice response gain (varied so the wave is not uniform). */
  voiceGain: number;
}

// Deterministic 0..1 hash for particle composition (never Math.random).
export function dispHash(x: number): number {
  return ((Math.sin(x * 127.1 + 311.7) * 43758.5453) % 1 + 1) % 1;
}

/**
 * Split `target` residents across the layers in proportion to their instance
 * counts. The largest-remainder method keeps the split deterministic and the
 * total exact, so the globe always holds the same number of dots.
 */
export function allocateGlobeResidents(
  layerInstanceCounts: number[],
  target: number = GLOBE_RESIDENT_TARGET,
): number[] {
  const counts = layerInstanceCounts.map((c) => (Number.isFinite(c) && c > 0 ? c : 0));
  const total = counts.reduce((sum, c) => sum + c, 0);
  if (total <= 0 || target <= 0) return counts.map(() => 0);
  const budget = Math.min(target, total);
  const exact = counts.map((c) => (budget * c) / total);
  const alloc = exact.map((v) => Math.floor(v));
  let remainder = budget - alloc.reduce((sum, v) => sum + v, 0);
  const order = exact
    .map((v, i) => ({ i, frac: v - Math.floor(v) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (remainder <= 0) break;
    if (alloc[i] >= counts[i]) continue;
    alloc[i] += 1;
    remainder -= 1;
  }
  return alloc;
}

/**
 * Build the resident set for every dispersion layer. Residents are spread
 * evenly around their own ring (unique instance slots) and then distributed
 * over one shared Fibonacci sphere, so the union of all layers is a single
 * uniformly filled shell. Every resident also receives a deterministic small
 * circle on that shell — its own orbital trajectory.
 */
export function buildGlobeResidents(layers: GlobeLayerDef[]): GlobeResident[][] {
  const alloc = allocateGlobeResidents(layers.map((l) => l.count));
  const total = alloc.reduce((sum, n) => sum + n, 0);
  const dirs = createProtectiveGrid(total);
  let dirIndex = 0;
  return layers.map((layer, layerIdx) => {
    const n = alloc[layerIdx];
    return Array.from({ length: n }, (_, i) => {
      const seed = layerIdx * 131 + i * 7 + 1;
      // Residents are spread evenly around the ring instead of clustering at
      // the start of the layer, while still starting on exact ring positions.
      const slot = Math.floor((i * layer.count) / n);
      const homeAng = layer.phase + (slot / layer.count) * Math.PI * 2;
      const h = (k: number) => dispHash(seed * 1.37 + k * 2.11 + 0.13);
      const d = dirs[dirIndex++];

      // Orthonormal tangent frame around the base direction. The reference
      // axis is the one least aligned with d, so the cross product is never
      // degenerate.
      const rx = Math.abs(d.x) < 0.9 ? 1 : 0;
      const ry = Math.abs(d.x) < 0.9 ? 0 : 1;
      const rz = 0;
      let e1x = ry * d.z - rz * d.y;
      let e1y = rz * d.x - rx * d.z;
      let e1z = rx * d.y - ry * d.x;
      const inv = 1 / Math.max(1e-6, Math.hypot(e1x, e1y, e1z));
      e1x *= inv; e1y *= inv; e1z *= inv;
      const e2x = d.y * e1z - d.z * e1y;
      const e2y = d.z * e1x - d.x * e1z;
      const e2z = d.x * e1y - d.y * e1x;

      // Spin the frame by a per-resident angle so no two dots trace the same
      // path: every small circle has its own orientation.
      const tilt = h(10) * Math.PI * 2;
      const ct = Math.cos(tilt);
      const st = Math.sin(tilt);
      const bx = e1x * ct + e2x * st;
      const by = e1y * ct + e2y * st;
      const bz = e1z * ct + e2z * st;
      const cx = -e1x * st + e2x * ct;
      const cy = -e1y * st + e2y * ct;
      const cz = -e1z * st + e2z * ct;

      const beta = GLOBE_ORBIT_RADIUS_MIN
        + (GLOBE_ORBIT_RADIUS_MAX - GLOBE_ORBIT_RADIUS_MIN) * h(11);
      const speed = (GLOBE_ORBIT_SPEED_MIN
        + (GLOBE_ORBIT_SPEED_MAX - GLOBE_ORBIT_SPEED_MIN) * h(12))
        * (h(13) < 0.42 ? -1 : 1);

      return {
        slot,
        homeAng,
        size: GLOBE_DOT_SIZE_MIN + (GLOBE_DOT_SIZE_MAX - GLOBE_DOT_SIZE_MIN) * h(8),
        bright: GLOBE_DOT_BRIGHT_MIN + (GLOBE_DOT_BRIGHT_MAX - GLOBE_DOT_BRIGHT_MIN) * h(9),
        gx: d.x,
        gy: d.y,
        gz: d.z,
        bx,
        by,
        bz,
        cx,
        cy,
        cz,
        cosB: Math.cos(beta),
        sinB: Math.sin(beta),
        orbitPhase: h(14) * Math.PI * 2,
        orbitSpeed: speed,
        // Per-resident voice gain. Kept small on purpose: the voice only
        // nudges a dot along its own small circle, it never yanks it.
        voiceGain: 0.18 + 0.24 * h(15),
      };
    });
  });
}

/**
 * Baseline orbital direction of one resident.
 *
 * The result is a unit vector for every input, so the dot stays exactly on
 * the globe shell. `voice` only shifts the dot along its own small circle
 * (a per-resident amount), so a silent microphone leaves the baseline path
 * completely untouched and a live one never stops the motion.
 */
export function globeOrbitDirection(
  r: GlobeResident,
  time: number,
  voice: number,
  out: GlobeVec3,
): void {
  const ang = r.orbitPhase
    + r.orbitSpeed * time
    + voice * r.voiceGain * Math.sin(r.orbitPhase);
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  out.x = r.cosB * r.gx + r.sinB * (ca * r.bx + sa * r.cx);
  out.y = r.cosB * r.gy + r.sinB * (ca * r.by + sa * r.cy);
  out.z = r.cosB * r.gz + r.sinB * (ca * r.bz + sa * r.cz);
}

/**
 * Rotation matrix of the slow rigid drift, written into a 9 element
 * row-major buffer. The drift is a rigid rotation, so the uniform Fibonacci
 * distribution of the shell is preserved exactly for the whole run.
 */
export function globeDriftMatrix(time: number, out: Float32Array): void {
  const len = Math.hypot(GLOBE_DRIFT_AXIS.x, GLOBE_DRIFT_AXIS.y, GLOBE_DRIFT_AXIS.z) || 1;
  const ax = GLOBE_DRIFT_AXIS.x / len;
  const ay = GLOBE_DRIFT_AXIS.y / len;
  const az = GLOBE_DRIFT_AXIS.z / len;
  const a = GLOBE_DRIFT_RATE * time;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = 1 - c;
  out[0] = t * ax * ax + c;
  out[1] = t * ax * ay - s * az;
  out[2] = t * ax * az + s * ay;
  out[3] = t * ax * ay + s * az;
  out[4] = t * ay * ay + c;
  out[5] = t * ay * az - s * ax;
  out[6] = t * ax * az - s * ay;
  out[7] = t * ay * az + s * ax;
  out[8] = t * az * az + c;
}

/**
 * Travelling brightness band of the voice-reactive layer.
 *
 * Three coherent bands sweep the globe along different directions. The value
 * is continuous in space, so neighbouring dots light up together instead of
 * flickering independently, and it travels with the clock.
 */
export function globeVoiceWave(x: number, y: number, z: number, time: number): number {
  const a = 0.5 + 0.5 * Math.sin(x * 4.1 - y * 1.9 + time * 1.9);
  const b = 0.5 + 0.5 * Math.sin(y * 4.4 + z * 2.7 + time * 1.45 + 1.1);
  const c = 0.5 + 0.5 * Math.sin(z * 4.0 - x * 2.1 - time * 1.7 + 2.2);
  const aa = a * a * a;
  const bb = b * b * b;
  const cc = c * c * c;
  return aa > bb ? (aa > cc ? aa : cc) : (bb > cc ? bb : cc);
}
