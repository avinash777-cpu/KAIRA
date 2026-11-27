import { describe, it, expect } from 'vitest';
import { project, unproject, LAT_MAX, LAT_MIN } from '../geo';

describe('map projection', () => {
  it('projects longitude -180 to x=0 and +180 to x=width', () => {
    expect(project(-180, 0, 360, 180)[0]).toBeCloseTo(0);
    expect(project(180, 0, 360, 180)[0]).toBeCloseTo(360);
    expect(project(0, 0, 360, 180)[0]).toBeCloseTo(180);
  });

  it('projects LAT_MAX to y=0 and LAT_MIN to y=height', () => {
    expect(project(0, LAT_MAX, 360, 180)[1]).toBeCloseTo(0);
    expect(project(0, LAT_MIN, 360, 180)[1]).toBeCloseTo(180);
  });

  it('clamps out-of-range latitudes instead of drawing off-canvas', () => {
    const [, yTop] = project(0, 89.9, 360, 180);
    const [, yBot] = project(0, -89.9, 360, 180);
    expect(yTop).toBeGreaterThanOrEqual(0);
    expect(yBot).toBeLessThanOrEqual(180);
  });

  it('round-trips unproject(project(p)) for in-range points', () => {
    const [x, y] = project(12.34, -56.78, 800, 400);
    const back = unproject(x, y, 800, 400);
    expect(back.lon).toBeCloseTo(12.34);
    expect(back.lat).toBeCloseTo(-56.78);
  });

  it('places known cities in expected quadrants', () => {
    const [lonX] = project(-74, 40.7, 360, 180); // NYC → west
    const [lonX2] = project(139.7, 35.7, 360, 180); // Tokyo → east
    expect(lonX).toBeLessThan(180);
    expect(lonX2).toBeGreaterThan(180);
  });
});
