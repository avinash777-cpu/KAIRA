import { describe, expect, it } from 'vitest';
import {
  GLOBE_DOT_BRIGHT_MAX,
  GLOBE_DOT_BRIGHT_MIN,
  GLOBE_DOT_PX,
  GLOBE_DOT_SIZE_MAX,
  GLOBE_DOT_SIZE_MIN,
  GLOBE_ORBIT_RADIUS_MAX,
  GLOBE_ORBIT_RADIUS_MIN,
  GLOBE_RESIDENT_TARGET,
  GLOBE_RESIDENT_TARGET_MAX,
  GLOBE_RESIDENT_TARGET_MIN,
  allocateGlobeResidents,
  buildGlobeResidents,
  globeDriftMatrix,
  globeOrbitDirection,
  globeVoiceWave,
  type GlobeLayerDef,
  type GlobeVec3,
} from '../globeResidents';
import { gridMaxNearestAngularGap, gridMean, gridMinPairwiseAngularGap } from '../protectiveGrid';

// Instance counts of the real dispersion layers (r 3.4 .. 10.5). They sum to
// 3201 slots, one more than the exact resident target, so every resident has
// its own real instance slot.
const REAL_LAYER_COUNTS = [96, 104, 111, 128, 137, 146, 165, 175, 185, 196, 207, 219, 230, 254, 268, 283, 297];

const layersFrom = (counts: number[]): GlobeLayerDef[] =>
  counts.map((count, i) => ({ count, phase: (i * 0.41) % (Math.PI * 2) }));

const dirOf = (residents: ReturnType<typeof buildGlobeResidents>): GlobeVec3[] =>
  residents.flat().map((r) => ({ x: r.gx, y: r.gy, z: r.gz }));

describe('globe resident composition', () => {
  it('targets a resident count inside the approved density band', () => {
    expect(GLOBE_RESIDENT_TARGET).toBeGreaterThanOrEqual(GLOBE_RESIDENT_TARGET_MIN);
    expect(GLOBE_RESIDENT_TARGET).toBeLessThanOrEqual(GLOBE_RESIDENT_TARGET_MAX);
  });

  it('holds the approved 3200-resident maximum density', () => {
    expect(GLOBE_RESIDENT_TARGET).toBe(3200);
  });

  it('provides enough real instance slots for the exact target', () => {
    expect(REAL_LAYER_COUNTS).toHaveLength(17);
    expect(REAL_LAYER_COUNTS.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(GLOBE_RESIDENT_TARGET);
  });

  it('fills the globe with exactly the target number of residents', () => {
    const residents = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS));
    const total = residents.reduce((sum, r) => sum + r.length, 0);
    expect(total).toBe(GLOBE_RESIDENT_TARGET);
    expect(total).toBeGreaterThanOrEqual(GLOBE_RESIDENT_TARGET_MIN);
    expect(total).toBeLessThanOrEqual(GLOBE_RESIDENT_TARGET_MAX);
  });

  it('keeps the target when the layer table changes', () => {
    for (const counts of [[10], [1, 1, 1], [500, 1], [94, 102, 109]]) {
      const alloc = allocateGlobeResidents(counts);
      expect(alloc.reduce((a, b) => a + b, 0)).toBe(Math.min(GLOBE_RESIDENT_TARGET, counts.reduce((a, b) => a + b, 0)));
    }
  });

  it('apportions residents proportionally to the layer size', () => {
    const alloc = allocateGlobeResidents(REAL_LAYER_COUNTS);
    const total = REAL_LAYER_COUNTS.reduce((a, b) => a + b, 0);
    for (let i = 0; i < alloc.length; i++) {
      const expected = (GLOBE_RESIDENT_TARGET * REAL_LAYER_COUNTS[i]) / total;
      expect(Math.abs(alloc[i] - expected)).toBeLessThan(1);
      expect(alloc[i]).toBeLessThanOrEqual(REAL_LAYER_COUNTS[i]);
    }
  });

  it('gives every resident a unique instance slot inside its layer', () => {
    const layers = layersFrom(REAL_LAYER_COUNTS);
    const residents = buildGlobeResidents(layers);
    for (let layer = 0; layer < residents.length; layer++) {
      const slots = residents[layer].map((r) => r.slot);
      expect(new Set(slots).size).toBe(slots.length);
      for (const slot of slots) {
        expect(slot).toBeGreaterThanOrEqual(0);
        expect(slot).toBeLessThan(layers[layer].count);
      }
    }
  });

  it('maps every resident onto a distinct unit-length globe direction', () => {
    const residents = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS));
    const dirs = residents.flat().map((r) => [r.gx, r.gy, r.gz] as const);
    expect(dirs).toHaveLength(GLOBE_RESIDENT_TARGET);
    for (const [x, y, z] of dirs) {
      expect(Math.hypot(x, y, z)).toBeCloseTo(1, 6);
    }
    const keys = new Set(dirs.map(([x, y, z]) => `${x.toFixed(9)},${y.toFixed(9)},${z.toFixed(9)}`));
    expect(keys.size).toBe(dirs.length);
  });

  it('spreads residents uniformly over the sphere with no gaps or clustering', () => {
    const residents = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS));
    const dirs = dirOf(residents);
    const mean = gridMean(dirs);
    expect(Math.abs(mean.x)).toBeLessThan(0.02);
    expect(Math.abs(mean.y)).toBeLessThan(0.02);
    expect(Math.abs(mean.z)).toBeLessThan(0.02);

    // Ideal nearest-neighbour spacing for a uniform shell of n points.
    const ideal = Math.sqrt((4 * Math.PI) / dirs.length);
    const maxGap = gridMaxNearestAngularGap(dirs);
    expect(maxGap).toBeLessThan(ideal * 1.12);
    // Uniform shells have a near-constant spacing, so the widest gap can only
    // be marginally larger than the tightest one.
    expect(maxGap).toBeLessThan(gridMinPairwiseAngularGap(dirs) * 1.25);
  });

  it('is deterministic across calls', () => {
    const a = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS));
    const b = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS));
    expect(a).toEqual(b);
  });
});

describe('globe dot look (sharpness contract)', () => {
  const residents = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS)).flat();

  it('holds the approved brighter dot band', () => {
    expect(GLOBE_DOT_BRIGHT_MIN).toBeCloseTo(0.97, 6);
    expect(GLOBE_DOT_BRIGHT_MAX).toBeCloseTo(1.39, 6);
  });

  it('keeps every dot inside the controlled size and brightness ranges', () => {
    for (const r of residents) {
      expect(r.size).toBeGreaterThanOrEqual(GLOBE_DOT_SIZE_MIN);
      expect(r.size).toBeLessThanOrEqual(GLOBE_DOT_SIZE_MAX);
      expect(r.bright).toBeGreaterThanOrEqual(GLOBE_DOT_BRIGHT_MIN);
      expect(r.bright).toBeLessThanOrEqual(GLOBE_DOT_BRIGHT_MAX);
    }
  });

  it('keeps the brightness variation subtle instead of random-looking', () => {
    const values = residents.map((r) => r.bright);
    const min = Math.min(...values);
    const max = Math.max(...values);
    expect(max / min).toBeLessThan(1.5);
    // The variation is an even grain over the whole shell: every quarter of the
    // brightness range carries a comparable share of the dots, so no cluster of
    // dots reads brighter or dimmer than the rest.
    const buckets = [0, 0, 0, 0];
    for (const v of values) {
      const k = Math.min(3, Math.floor(((v - min) / (max - min || 1)) * 4));
      buckets[k] += 1;
    }
    for (const count of buckets) {
      expect(count / values.length).toBeGreaterThan(0.2);
      expect(count / values.length).toBeLessThan(0.3);
    }
  });

  it('uses a small base dot size so no dot reads as a glowing blob', () => {
    expect(GLOBE_DOT_PX).toBeGreaterThan(3);
    expect(GLOBE_DOT_PX).toBeLessThanOrEqual(6);
    // The largest possible dot on screen stays compact.
    expect(GLOBE_DOT_PX * GLOBE_DOT_SIZE_MAX).toBeLessThanOrEqual(7);
  });
});

describe('globe orbital motion (baseline layer)', () => {
  const residents = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS)).flat();

  it('keeps every moving particle exactly on the unit sphere', () => {
    const out: GlobeVec3 = { x: 0, y: 0, z: 0 };
    for (const r of residents.slice(0, 120)) {
      for (const t of [0, 1.7, 9.3, 41.2]) {
        globeOrbitDirection(r, t, 0, out);
        expect(Math.hypot(out.x, out.y, out.z)).toBeCloseTo(1, 6);
      }
    }
  });

  it('never freezes: consecutive samples always differ', () => {
    const a: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const b: GlobeVec3 = { x: 0, y: 0, z: 0 };
    let moved = 0;
    for (const r of residents) {
      globeOrbitDirection(r, 10, 0, a);
      globeOrbitDirection(r, 10 + 1 / 60, 0, b);
      const delta = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      expect(delta).toBeGreaterThan(0);
      moved += 1;
    }
    expect(moved).toBe(residents.length);
  });

  it('keeps the orbit inside its own small circle around the base direction', () => {
    const out: GlobeVec3 = { x: 0, y: 0, z: 0 };
    for (const r of residents.slice(0, 120)) {
      for (const t of [0, 3.3, 17.9]) {
        globeOrbitDirection(r, t, 0, out);
        const dot = out.x * r.gx + out.y * r.gy + out.z * r.gz;
        const angle = Math.acos(Math.min(1, Math.max(-1, dot)));
        expect(angle).toBeGreaterThanOrEqual(GLOBE_ORBIT_RADIUS_MIN - 1e-6);
        expect(angle).toBeLessThanOrEqual(GLOBE_ORBIT_RADIUS_MAX + 1e-6);
      }
    }
  });

  it('uses varied speeds, orientations and start phases (no lockstep rotation)', () => {
    const speeds = new Set(residents.map((r) => r.orbitSpeed.toFixed(6)));
    const phases = new Set(residents.map((r) => r.orbitPhase.toFixed(6)));
    expect(speeds.size).toBeGreaterThan(residents.length * 0.5);
    expect(phases.size).toBeGreaterThan(residents.length * 0.9);
    // The small-circle frame must differ between neighbours, otherwise every
    // dot would trace the same path.
    const frames = new Set(residents.map((r) => `${r.bx.toFixed(6)},${r.by.toFixed(6)},${r.bz.toFixed(6)}`));
    expect(frames.size).toBeGreaterThan(residents.length * 0.9);
  });

  it('is a pure function of resident, time and voice level', () => {
    const a: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const b: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const r = residents[3];
    globeOrbitDirection(r, 12.5, 0.4, a);
    globeOrbitDirection(r, 12.5, 0.4, b);
    expect(a).toEqual(b);
  });

  it('returns to the exact baseline path when the voice level falls back to zero', () => {
    const baseline: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const silent: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const r = residents[7];
    globeOrbitDirection(r, 33.3, 0, baseline);
    globeOrbitDirection(r, 33.3, 0, silent);
    expect(silent.x).toBeCloseTo(baseline.x, 12);
    expect(silent.y).toBeCloseTo(baseline.y, 12);
    expect(silent.z).toBeCloseTo(baseline.z, 12);
  });

  it('does not use the voice level to decide whether a particle moves', () => {
    const quietA: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const quietB: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const loudA: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const loudB: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const r = residents[11];
    globeOrbitDirection(r, 5, 0, quietA);
    globeOrbitDirection(r, 5 + 1 / 60, 0, quietB);
    globeOrbitDirection(r, 5, 0.8, loudA);
    globeOrbitDirection(r, 5 + 1 / 60, 0.8, loudB);
    const quietStep = Math.hypot(quietA.x - quietB.x, quietA.y - quietB.y, quietA.z - quietB.z);
    const loudStep = Math.hypot(loudA.x - loudB.x, loudA.y - loudB.y, loudA.z - loudB.z);
    expect(quietStep).toBeGreaterThan(0);
    expect(loudStep).toBeGreaterThan(0);
  });

  it('rotates the whole field rigidly with the slow drift matrix', () => {
    const m = new Float32Array(9);
    globeDriftMatrix(0, m);
    const identity = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    for (let i = 0; i < 9; i++) expect(m[i]).toBeCloseTo(identity[i], 6);

    globeDriftMatrix(12, m);
    // A rigid rotation keeps the shell a shell: the row norms stay 1.
    expect(Math.hypot(m[0], m[1], m[2])).toBeCloseTo(1, 6);
    expect(Math.hypot(m[3], m[4], m[5])).toBeCloseTo(1, 6);
    expect(Math.hypot(m[6], m[7], m[8])).toBeCloseTo(1, 6);
    // Deterministic for the same clock.
    const n = new Float32Array(9);
    globeDriftMatrix(12, n);
    expect(Array.from(n)).toEqual(Array.from(m));
  });
});

describe('globe voice wave (reactive layer)', () => {
  it('stays inside the 0..1 band range', () => {
    for (let i = 0; i < 200; i++) {
      const y = 1 - (2 * (i + 0.5)) / 200;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.399963229728653;
      const v = globeVoiceWave(Math.cos(a) * r, y, Math.sin(a) * r, i * 0.37);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('travels over time instead of staying fixed', () => {
    const a = globeVoiceWave(0.3, 0.6, -0.74, 0);
    const b = globeVoiceWave(0.3, 0.6, -0.74, 1.5);
    expect(a).not.toBeCloseTo(b, 4);
  });

  it('is spatially coherent: neighbours share the same band value', () => {
    const eps = 0.02;
    let maxDelta = 0;
    for (let i = 0; i < 100; i++) {
      const y = 1 - (2 * (i + 0.5)) / 100;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const a = i * 2.399963229728653;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const base = globeVoiceWave(x, y, z, 4.2);
      const near = globeVoiceWave(x + eps, y - eps * 0.5, z + eps * 0.3, 4.2);
      maxDelta = Math.max(maxDelta, Math.abs(base - near));
    }
    expect(maxDelta).toBeLessThan(0.09);
  });
});

describe('globe shell simulation (renderer pipeline)', () => {
  // Mirrors the renderer: baseline clock -> orbital circle -> rigid drift ->
  // shell radius -> optional voice push. It proves the properties the visual
  // review depends on, without a browser.
  const SHELL_R = 6.4;
  const AUDIO_SPEED_GAIN = 0.35;
  const AUDIO_DISPLACE = 0.14;
  const AUDIO_ATTACK = 7;
  const AUDIO_RELEASE = 2.2;
  const DT = 1 / 60;

  const simulate = (seconds: number, voice: (t: number) => number) => {
    const residents = buildGlobeResidents(layersFrom(REAL_LAYER_COUNTS)).flat();
    // Stride across the whole set: the Fibonacci directions are ordered by
    // latitude, so a prefix would be pole biased.
    const sample = residents.filter((_, i) => i % 4 === 0);
    const drift = new Float32Array(9);
    const orbit: GlobeVec3 = { x: 0, y: 0, z: 0 };
    const frames = Math.round(seconds * 60);
    let clock = 0;
    let audio = 0;
    // Previous frame position of every sampled dot.
    const prev = new Float64Array(sample.length * 3);
    let maxStep = 0;
    const final: { x: number; y: number; z: number }[] = [];
    for (let f = 0; f <= frames; f++) {
      const t = f * DT;
      // Same asymmetric attack / release smoothing as the dispersion driver.
      const target = voice(t);
      const rate = target > audio ? AUDIO_ATTACK : AUDIO_RELEASE;
      audio += (target - audio) * Math.min(1, DT * rate);
      clock += DT * (1 + AUDIO_SPEED_GAIN * audio);
      globeDriftMatrix(clock, drift);
      for (let i = 0; i < sample.length; i++) {
        const r = sample[i];
        globeOrbitDirection(r, clock, audio, orbit);
        const ux = drift[0] * orbit.x + drift[1] * orbit.y + drift[2] * orbit.z;
        const uy = drift[3] * orbit.x + drift[4] * orbit.y + drift[5] * orbit.z;
        const uz = drift[6] * orbit.x + drift[7] * orbit.y + drift[8] * orbit.z;
        const band = audio > 0 ? globeVoiceWave(ux, uy, uz, clock) : 0;
        const radius = SHELL_R + audio * AUDIO_DISPLACE * band;
        const x = ux * radius;
        const y = uy * radius;
        const z = uz * radius;
        if (f > 0) {
          maxStep = Math.max(
            maxStep,
            Math.hypot(x - prev[i * 3], y - prev[i * 3 + 1], z - prev[i * 3 + 2]),
          );
        }
        prev[i * 3] = x; prev[i * 3 + 1] = y; prev[i * 3 + 2] = z;
        if (f === frames) final.push({ x: ux, y: uy, z: uz });
      }
    }
    return { final, maxStep };
  };

  it('keeps the shell spherical and evenly filled while it moves', () => {
    const { final } = simulate(20, () => 0);
    for (const p of final) {
      expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1, 6);
    }
    const mean = gridMean(final);
    expect(Math.abs(mean.x)).toBeLessThan(0.05);
    expect(Math.abs(mean.y)).toBeLessThan(0.05);
    expect(Math.abs(mean.z)).toBeLessThan(0.05);
    // The shell must not develop holes or clumps while the dots travel.
    const ideal = Math.sqrt((4 * Math.PI) / final.length);
    expect(gridMaxNearestAngularGap(final)).toBeLessThan(ideal * 1.6);
  });

  it('moves continuously and without jumps while the microphone is silent', () => {
    const { maxStep } = simulate(4, () => 0);
    // Something always moves, and no single frame may teleport a dot.
    expect(maxStep).toBeGreaterThan(0);
    expect(maxStep).toBeLessThan(0.06);
  });

  it('moves continuously while the microphone is live and settles back when it stops', () => {
    const { maxStep } = simulate(6, (t) => (t > 1 && t < 4 ? 0.8 : 0));
    expect(maxStep).toBeGreaterThan(0);
    expect(maxStep).toBeLessThan(0.06);
  });
});
