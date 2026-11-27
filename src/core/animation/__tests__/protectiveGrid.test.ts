import { describe, expect, it } from 'vitest';
import {
  createProtectiveGrid,
  gridMean,
  gridLength,
  gridMinPairwiseAngularGap,
  type GridPoint,
} from '../protectiveGrid';

describe('protective grid (spherical particle distribution)', () => {
  it('returns one unit-length direction per requested count', () => {
    const points = createProtectiveGrid(64);
    expect(points).toHaveLength(64);
    for (const p of points) {
      const len = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z);
      expect(len).toBeCloseTo(1, 6);
    }
  });

  it('does not cluster points on the poles (no axis banding)', () => {
    const points = createProtectiveGrid(128);
    const nearPole = points.filter((p) => Math.abs(p.y) > 0.95 || Math.abs(p.x) > 0.95 || Math.abs(p.z) > 0.95);
    expect(nearPole.length / points.length).toBeLessThan(0.25);
  });

  it('is centred at the origin (balanced around the nucleus)', () => {
    const points = createProtectiveGrid(200);
    const mean = gridMean(points);
    expect(Math.abs(mean.x)).toBeLessThan(0.05);
    expect(Math.abs(mean.y)).toBeLessThan(0.05);
    expect(Math.abs(mean.z)).toBeLessThan(0.05);
  });

  it('distributes points evenly with no duplicate positions', () => {
    const points = createProtectiveGrid(96);
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const dx = points[i].x - points[j].x;
        const dy = points[i].y - points[j].y;
        const dz = points[i].z - points[j].z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        expect(dist).toBeGreaterThan(0.05);
      }
    }
  });

  it('is deterministic across calls', () => {
    const a = createProtectiveGrid(200);
    const b = createProtectiveGrid(200);
    expect(a).toEqual(b);
  });

  it('scales up without clustering', () => {
    const small = gridMinPairwiseAngularGap(createProtectiveGrid(48));
    const large = gridMinPairwiseAngularGap(createProtectiveGrid(280));
    expect(large).toBeGreaterThan(0.02);
    expect(small).toBeGreaterThan(large);
  });
});
