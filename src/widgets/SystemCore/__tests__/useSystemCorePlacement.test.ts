import { describe, expect, it } from 'vitest';
import { measureCoreClearance } from '../useSystemCorePlacement';

describe('measureCoreClearance', () => {
  it('reports the gap from the visible core ring', () => {
    const result = measureCoreClearance(
      { left: 0, top: 200, width: 300, height: 200 },
      { left: 600, top: 100, width: 600, height: 600 },
    );

    expect(result.clearance).toBeGreaterThanOrEqual(24);
    expect(result.meetsGap).toBe(true);
  });

  it('flags a rectangle that sits inside the ring', () => {
    const result = measureCoreClearance(
      { left: 500, top: 200, width: 300, height: 200 },
      { left: 400, top: 100, width: 600, height: 600 },
    );

    expect(result.meetsGap).toBe(false);
  });
});
