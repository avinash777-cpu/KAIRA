import * as THREE from 'three';

// Reactor line geometry. Pure data: every builder returns flat position and
// colour arrays, so the renderer keeps ownership of the THREE objects and this
// module stays testable without a canvas.
//
// Monochrome contract: every colour is a neutral gray (white or ice). Detail
// layers dim the ice tone instead of introducing hue.

export const REACTOR_ICE = '#EBEBEB';

export interface ReactorSeg {
  pos: number[];
  col: number[];
}

const ICE_COLOR = new THREE.Color(REACTOR_ICE);
const WHITE_COLOR = new THREE.Color('#FFFFFF');

const DEG = Math.PI / 180;

const grayOf = (base: THREE.Color, k: number): [number, number, number] =>
  [base.r * k, base.g * k, base.b * k];

export const rsNew = (): ReactorSeg => ({ pos: [], col: [] });

// Lowest-level primitive: one segment with an explicit gray value.
export const rsPushM = (
  s: ReactorSeg, ax: number, ay: number, bx: number, by: number,
  r: number, g: number, b: number, z = 0,
) => {
  s.pos.push(ax, ay, z, bx, by, z);
  s.col.push(r, g, b, r, g, b);
};

export const rsPush = (
  s: ReactorSeg, ax: number, ay: number, bx: number, by: number,
  white = false, z = 0,
) => {
  const c = white ? WHITE_COLOR : ICE_COLOR;
  rsPushM(s, ax, ay, bx, by, c.r, c.g, c.b, z);
};

export const rsArcM = (
  s: ReactorSeg, r: number, a0: number, a1: number, n: number,
  cr: number, cg: number, cb: number, z = 0,
) => {
  let pa = a0;
  for (let k = 1; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n;
    rsPushM(
      s,
      Math.cos(pa) * r, Math.sin(pa) * r,
      Math.cos(a) * r, Math.sin(a) * r,
      cr, cg, cb, z,
    );
    pa = a;
  }
};

export const rsArc = (
  s: ReactorSeg, r: number, a0: number, a1: number, n: number,
  white = false, z = 0,
) => {
  const c = white ? WHITE_COLOR : ICE_COLOR;
  rsArcM(s, r, a0, a1, n, c.r, c.g, c.b, z);
};

export const rsLoop = (
  s: ReactorSeg, pts: [number, number][], white?: number, z = 0,
) => {
  for (let k = 0; k < pts.length; k++) {
    const [ax, ay] = pts[k];
    const [bx, by] = pts[(k + 1) % pts.length];
    rsPush(s, ax, ay, bx, by, white !== undefined && k === white, z);
  }
};

// ─── Inner detail primitives ────────────────────────────────────────────────
// Fine segmented layers, radial markings, micro-ticks and small index details.
// Every one is dimmer than the base ring art and sits on its own z plane so
// the stack reads with subtle depth instead of a flat overlay.

const DETAIL_Z = {
  seg: 0.004,
  tick: 0.006,
  rail: 0.008,
  rung: 0.010,
  stem: 0.012,
  indexTick: 0.014,
  index: 0.016,
} as const;

// Dashed hairline rail: `count` short arcs with a gap between them.
const dashedRail = (
  s: ReactorSeg, r: number, count: number, arcDeg: number, k: number, z: number,
) => {
  const step = (Math.PI * 2) / count;
  const arc = arcDeg * DEG;
  const [cr, cg, cb] = grayOf(ICE_COLOR, k);
  for (let i = 0; i < count; i++) {
    const a0 = i * step + 0.012;
    rsArcM(s, r, a0, a0 + arc, 1, cr, cg, cb, z);
  }
};

// Radial rungs between two radii — the "ladder" that reads as mechanical
// marking rather than decoration.
const radialRungs = (
  s: ReactorSeg, r0: number, r1: number, count: number,
  longEvery: number, kShort: number, kLong: number, z: number,
) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.018;
    const long = i % longEvery === 0;
    const tip = long ? r1 + 0.014 : r1;
    const [cr, cg, cb] = grayOf(ICE_COLOR, long ? kLong : kShort);
    rsPushM(
      s,
      Math.cos(a) * r0, Math.sin(a) * r0,
      Math.cos(a) * tip, Math.sin(a) * tip,
      cr, cg, cb, z,
    );
  }
};

// Micro-tick row: short radial strokes, every `longEvery` one longer.
const microTicks = (
  s: ReactorSeg, r: number, count: number, shortLen: number, longLen: number,
  longEvery: number, k: number, z: number,
) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.006;
    const long = i % longEvery === 0;
    const len = long ? longLen : shortLen;
    const [cr, cg, cb] = grayOf(ICE_COLOR, long ? k * 1.5 : k);
    rsPushM(
      s,
      Math.cos(a) * r, Math.sin(a) * r,
      Math.cos(a) * (r + len), Math.sin(a) * (r + len),
      cr, cg, cb, z,
    );
  }
};

// Fine segmented band: short arcs with generous gaps, one white per group.
const fineBand = (
  s: ReactorSeg, r: number, count: number, arcDeg: number, gapDeg: number,
  whiteEvery: number, k: number, z: number,
) => {
  const step = (arcDeg + gapDeg) * DEG;
  const arc = arcDeg * DEG;
  for (let i = 0; i < count; i++) {
    const a0 = i * step + 0.02;
    const white = i % whiteEvery === 0;
    const [cr, cg, cb] = grayOf(white ? WHITE_COLOR : ICE_COLOR, k);
    rsArcM(s, r, a0, a0 + arc, 2, cr, cg, cb, z);
  }
};

// Small index plates: tiny squares that ride the ring tangentially.
const indexPlates = (
  s: ReactorSeg, r: number, count: number, half: number, k: number, z: number,
) => {
  const [cr, cg, cb] = grayOf(ICE_COLOR, k);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const cx = Math.cos(a) * r;
    const cy = Math.sin(a) * r;
    const nx = Math.cos(a) * half;
    const ny = Math.sin(a) * half;
    const tx = -Math.sin(a) * half;
    const ty = Math.cos(a) * half;
    const corners: [number, number][] = [
      [cx - nx - tx, cy - ny - ty],
      [cx + nx - tx, cy + ny - ty],
      [cx + nx + tx, cy + ny + ty],
      [cx - nx + tx, cy - ny + ty],
    ];
    for (let e = 0; e < 4; e++) {
      const p = corners[e];
      const q = corners[(e + 1) % 4];
      rsPushM(s, p[0], p[1], q[0], q[1], cr, cg, cb, z);
    }
  }
};

// Paired index ticks: alternating long and short strokes.
const indexTicks = (
  s: ReactorSeg, r: number, count: number, longLen: number, shortLen: number,
  k: number, z: number,
) => {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + 0.01;
    const long = i % 2 === 0;
    const len = long ? longLen : shortLen;
    const [cr, cg, cb] = grayOf(ICE_COLOR, long ? k * 1.4 : k);
    rsPushM(
      s,
      Math.cos(a) * r, Math.sin(a) * r,
      Math.cos(a) * (r + len), Math.sin(a) * (r + len),
      cr, cg, cb, z,
    );
  }
};

// Radial index stems aligned with the index plates above them.
const indexStems = (
  s: ReactorSeg, r0: number, r1: number, count: number, k: number, z: number,
) => {
  const [cr, cg, cb] = grayOf(ICE_COLOR, k);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    rsPushM(
      s,
      Math.cos(a) * r0, Math.sin(a) * r0,
      Math.cos(a) * r1, Math.sin(a) * r1,
      cr, cg, cb, z,
    );
  }
};

// ─── Inner detail layers ────────────────────────────────────────────────────
// Fine segmented layers, radial markings, micro-ticks, small index details and
// subtle depth, riding on the untouched reactor rings. Every radius sits
// inside the first dissolving layer so nothing collides with the dispersed
// particle globe.

export function buildInnerFine(): ReactorSeg {
  const s = rsNew();
  // ── base detail (unchanged) ──
  const segArc = (r: number, count: number, arcDeg: number, gapDeg: number, whiteEvery: number) => {
    const step = (arcDeg + gapDeg) * DEG;
    const arc = arcDeg * DEG;
    for (let i = 0; i < count; i++) {
      rsArc(s, r, i * step + 0.02, i * step + 0.02 + arc, 2, i % whiteEvery === 0);
    }
  };
  segArc(0.88, 30, 4, 8, 6);
  segArc(1.12, 20, 10, 10, 5);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const long = i % 8 === 0;
    rsPush(s, Math.cos(a) * 0.98, Math.sin(a) * 0.98,
      Math.cos(a) * (0.98 + (long ? 0.065 : 0.03)), Math.sin(a) * (0.98 + (long ? 0.065 : 0.03)), long);
  }

  // ── enhanced detail ──
  // Micro ladder: two dashed hairline rails with 48 radial rungs between them.
  dashedRail(s, 1.58, 48, 3.4, 0.5, DETAIL_Z.rail);
  dashedRail(s, 1.74, 48, 3.4, 0.42, DETAIL_Z.rail);
  radialRungs(s, 1.58, 1.74, 48, 8, 0.42, 0.72, DETAIL_Z.rung);
  // Micro-tick rows bracketing the new segmented band.
  microTicks(s, 1.94, 48, 0.018, 0.03, 8, 0.5, DETAIL_Z.tick);
  fineBand(s, 2.12, 24, 4, 11, 6, 0.58, DETAIL_Z.seg);
  // Radial stems that line up with the index plates in the index layer.
  indexStems(s, 2.05, 2.1, 12, 0.44, DETAIL_Z.stem);
  // Outer micro-tick row, just outside the gear ring.
  microTicks(s, 2.74, 36, 0.016, 0.026, 6, 0.46, DETAIL_Z.tick);
  return s;
}

export function buildInnerIndex(): ReactorSeg {
  const s = rsNew();
  const D = DEG;
  // ── base detail (unchanged) ──
  const plateArc = (r: number, count: number, arcDeg: number, gapDeg: number, whiteEvery: number) => {
    const step = (arcDeg + gapDeg) * D;
    const arc = arcDeg * D;
    const off = 0.012;
    for (let i = 0; i < count; i++) {
      const white = i % whiteEvery === 0;
      const a0 = i * step + 0.02;
      const a1 = a0 + arc;
      rsArc(s, r - off, a0, a1, 2, white);
      rsArc(s, r + off, a0, a1, 2, white);
      for (const a of [a0, a1]) {
        rsPush(s, Math.cos(a) * (r - 0.035), Math.sin(a) * (r - 0.035),
          Math.cos(a) * (r + 0.035), Math.sin(a) * (r + 0.035), white);
      }
    }
  };
  plateArc(1.88, 14, 16, 12, 4);
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const long = i % 10 === 0;
    rsPush(s, Math.cos(a) * 2.38, Math.sin(a) * 2.38,
      Math.cos(a) * (2.38 + (long ? 0.05 : 0.025)), Math.sin(a) * (2.38 + (long ? 0.05 : 0.025)), long);
  }
  for (let i = 0; i < 40; i++) {
    const a0 = (i / 40) * Math.PI * 2 + 0.03;
    rsArc(s, 2.55, a0, a0 + 4 * D, 2, i % 7 === 0);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const white = i % 3 === 0;
    const bar = 4 * D;
    rsPush(s, Math.cos(a - bar) * 2.88, Math.sin(a - bar) * 2.88,
      Math.cos(a + bar) * 2.88, Math.sin(a + bar) * 2.88, white);
    rsPush(s, Math.cos(a) * 2.83, Math.sin(a) * 2.83,
      Math.cos(a) * 2.93, Math.sin(a) * 2.93, white);
  }

  // ── enhanced detail ──
  // Small index plates above the new radial stems.
  indexPlates(s, 2.02, 12, 0.026, 0.62, DETAIL_Z.index);
  // Paired index ticks closing the band between the plates and the base arcs.
  indexTicks(s, 2.22, 24, 0.026, 0.014, 0.5, DETAIL_Z.indexTick);
  return s;
}

export function buildInnerNodes(): number[] {
  const arr: number[] = [];
  const radii = [0.98, 1.88, 2.55];
  const counts = [30, 24, 30];
  radii.forEach((r, ri) => {
    const count = counts[ri];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (ri === 1 ? 0.07 : 0);
      arr.push(Math.cos(a) * r, Math.sin(a) * r, 0.055);
    }
  });
  return arr;
}
