import { describe, expect, it } from 'vitest';
import {
  buildInnerFine,
  buildInnerIndex,
  buildInnerNodes,
  type ReactorSeg,
} from '../reactorGeometry';

// The first dissolving ring layer sits at r 3.4; every inner detail must stay
// inside it so nothing collides with the dispersed particle globe.
const DETAIL_MAX_R = 3.4;

const radiiOf = (seg: ReactorSeg): number[] => {
  const out: number[] = [];
  for (let i = 0; i < seg.pos.length; i += 3) {
    out.push(Math.hypot(seg.pos[i], seg.pos[i + 1]));
  }
  return out;
};

// A detail "ring" may be drawn as a pair of rails (r +/- off) or as a band of
// strokes, so the assertion is that some vertex sits on the ring.
const hasRingAt = (seg: ReactorSeg, r: number, tol = 0.03): boolean =>
  radiiOf(seg).some((v) => Math.abs(v - r) <= tol);

const segmentCount = (seg: ReactorSeg): number => seg.pos.length / 6;

describe('inner reactor detail geometry', () => {
  it('keeps every detail vertex inside the approved inner radius band', () => {
    for (const seg of [buildInnerFine(), buildInnerIndex()]) {
      for (const r of radiiOf(seg)) {
        expect(r).toBeLessThanOrEqual(DETAIL_MAX_R);
      }
    }
  });

  it('keeps the original fine-detail ring radii unchanged', () => {
    const fine = buildInnerFine();
    expect(hasRingAt(fine, 0.88)).toBe(true);
    expect(hasRingAt(fine, 0.98)).toBe(true);
    expect(hasRingAt(fine, 1.12)).toBe(true);
  });

  it('keeps the original index-detail ring radii unchanged', () => {
    const index = buildInnerIndex();
    expect(hasRingAt(index, 1.88)).toBe(true);
    expect(hasRingAt(index, 2.38)).toBe(true);
    expect(hasRingAt(index, 2.55)).toBe(true);
    expect(hasRingAt(index, 2.83)).toBe(true);
  });

  it('adds fine segmented layers, radial markings, micro-ticks and index details', () => {
    const fine = buildInnerFine();
    // fine segmented layer + paired hairline rails + radial rungs
    expect(hasRingAt(fine, 1.58)).toBe(true);
    expect(hasRingAt(fine, 1.74)).toBe(true);
    // micro-tick rows
    expect(hasRingAt(fine, 1.94)).toBe(true);
    expect(hasRingAt(fine, 2.74)).toBe(true);
    // fine segmented band
    expect(hasRingAt(fine, 2.12)).toBe(true);
    // radial index stems
    expect(hasRingAt(fine, 2.05)).toBe(true);

    const index = buildInnerIndex();
    // small index plates
    expect(hasRingAt(index, 2.02)).toBe(true);
    // paired index ticks
    expect(hasRingAt(index, 2.22)).toBe(true);
  });

  it('uses restrained monochrome illumination only', () => {
    for (const seg of [buildInnerFine(), buildInnerIndex()]) {
      expect(seg.col.length).toBe(seg.pos.length);
      for (let i = 0; i < seg.col.length; i += 3) {
        expect(seg.col[i]).toBeCloseTo(seg.col[i + 1], 6);
        expect(seg.col[i + 1]).toBeCloseTo(seg.col[i + 2], 6);
        expect(seg.col[i]).toBeGreaterThan(0);
        expect(seg.col[i]).toBeLessThanOrEqual(1);
      }
    }
  });

  it('separates the detail sub-layers in depth', () => {
    const fine = buildInnerFine();
    const zs = new Set<number>();
    for (let i = 2; i < fine.pos.length; i += 3) zs.add(fine.pos[i]);
    expect(zs.size).toBeGreaterThanOrEqual(4);

    const index = buildInnerIndex();
    const izs = new Set<number>();
    for (let i = 2; i < index.pos.length; i += 3) izs.add(index.pos[i]);
    expect(izs.size).toBeGreaterThanOrEqual(3);
  });

  it('stays lightweight', () => {
    expect(segmentCount(buildInnerFine())).toBeLessThan(900);
    expect(segmentCount(buildInnerIndex())).toBeLessThan(700);
  });

  it('builds the inner node markers as unit points on the original radii', () => {
    const nodes = buildInnerNodes();
    expect(nodes.length % 3).toBe(0);
    const radii = new Set<number>();
    for (let i = 0; i < nodes.length; i += 3) {
      radii.add(+Math.hypot(nodes[i], nodes[i + 1]).toFixed(3));
    }
    expect([...radii].sort((a, b) => a - b)).toEqual([0.98, 1.88, 2.55]);
  });
});
