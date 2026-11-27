import { describe, expect, it } from 'vitest';
import {
  computeHudPlacement,
  computeHudWire,
  coreCircleFromRect,
  type RectLike,
} from '../hudLayout';
import {
  CORE_VISIBLE_RING_SCALE,
  HUD_CORNER_OFFSET_PX,
  HUD_FRAME_OVERHANG_PX,
  HUD_GAP,
  HUD_HEIGHT,
  HUD_MAX_WIDTH,
  HUD_MIN_WIDTH,
} from '../hudConstants';

const CORNER_INSET = HUD_CORNER_OFFSET_PX + HUD_FRAME_OVERHANG_PX;

function viewportMetrics(vw: number, vh: number) {
  const gutter = Math.min(18, Math.max(12, vw * 0.011));
  const nav = 56;
  const col = Math.min(220, Math.max(172, vw * 0.124));
  const topbar = Math.min(54, Math.max(44, vw * 0.034));
  const coreRect: RectLike = {
    left: gutter + nav + gutter + col + gutter,
    top: topbar,
    width: vw - gutter * 2 - nav - col * 2 - gutter * 3,
    height: vh - topbar,
  };
  const rightColumn: RectLike = { left: vw - gutter - col, top: topbar, width: col, height: 420 };
  return { coreRect, rightColumn, circle: coreCircleFromRect(coreRect) };
}

function clearance(rect: RectLike, circle: ReturnType<typeof coreCircleFromRect>): number {
  const nx = Math.max(rect.left, Math.min(circle.cx, rect.left + rect.width));
  const ny = Math.max(rect.top, Math.min(circle.cy, rect.top + rect.height));
  return Math.hypot(circle.cx - nx, circle.cy - ny) - circle.r;
}

function pointsFromPath(d: string): Array<{ x: number; y: number }> {
  const tokens = d.trim().split(/\s+/);
  const points: Array<{ x: number; y: number }> = [];
  let x = 0;
  let y = 0;
  let i = 0;
  while (i < tokens.length) {
    const command = tokens[i++];
    if (command === 'M' || command === 'L') {
      x = Number(tokens[i++]);
      y = Number(tokens[i++]);
    } else if (command === 'H') {
      x = Number(tokens[i++]);
    } else if (command === 'V') {
      y = Number(tokens[i++]);
    } else {
      throw new Error(`unexpected path command ${command}`);
    }
    points.push({ x, y });
  }
  return points;
}

describe('coreCircleFromRect', () => {
  it('uses the painted outer ring, not a fraction of the core box', () => {
    const circle = coreCircleFromRect({ left: 0, top: 0, width: 1000, height: 500 });
    expect(circle.cx).toBe(500);
    expect(circle.cy).toBe(250);
    expect(circle.r).toBeCloseTo(500 * CORE_VISIBLE_RING_SCALE, 5);
  });
});

describe('computeHudPlacement', () => {
  it.each([
    [1280, 720],
    [1440, 900],
    [1620, 900],
    [1920, 1080],
  ])('anchors the HUD to the bottom-right corner at %ix%i', (vw, vh) => {
    const { circle, rightColumn } = viewportMetrics(vw, vh);
    const placement = computeHudPlacement(circle, { width: vw, height: vh }, null, rightColumn);
    const rect: RectLike = {
      left: placement.left,
      top: placement.top,
      width: placement.width,
      height: HUD_HEIGHT,
    };

    expect(placement.width).toBeGreaterThanOrEqual(HUD_MIN_WIDTH - 0.01);
    expect(placement.width).toBeLessThanOrEqual(HUD_MAX_WIDTH + 0.01);
    expect(placement.width).toBeLessThanOrEqual(vw * 0.38 + 0.01);
    expect(placement.height).toBe(HUD_HEIGHT);
    expect(rect.left + rect.width).toBeCloseTo(vw - CORNER_INSET, 5);
    expect(rect.top + rect.height).toBeCloseTo(vh - CORNER_INSET, 5);
    expect(rect.left).toBeGreaterThanOrEqual(0);
    expect(rect.top).toBeGreaterThanOrEqual(0);
    expect(rect.left + rect.width).toBeLessThanOrEqual(vw + 0.01);
    expect(rect.top + rect.height).toBeLessThanOrEqual(vh + 0.01);
    expect(clearance(rect, circle)).toBeGreaterThanOrEqual(-0.01);
    expect(rect.left).toBeGreaterThan(circle.cx);
    expect(rect.top).toBeGreaterThan(circle.cy);
  });

  it('keeps the full 24px ring gap where the corner has room', () => {
    for (const [vw, vh] of [[1440, 900], [1620, 900], [1920, 1080]] as const) {
      const { circle, rightColumn } = viewportMetrics(vw, vh);
      const placement = computeHudPlacement(circle, { width: vw, height: vh }, null, rightColumn);
      const rect: RectLike = {
        left: placement.left,
        top: placement.top,
        width: placement.width,
        height: HUD_HEIGHT,
      };

      expect(placement.meetsCoreGap).toBe(true);
      expect(clearance(rect, circle)).toBeGreaterThanOrEqual(HUD_GAP - 0.01);
    }
  });

  it('reports the 1280px shortfall instead of pushing the HUD off the corner', () => {
    const { circle, rightColumn } = viewportMetrics(1280, 720);
    const placement = computeHudPlacement(circle, { width: 1280, height: 720 }, null, rightColumn);

    // The minimum width is the narrowest allowed box; even that cannot reach
    // 24px at 720p while staying flush, but it still stays off the ring.
    expect(placement.width).toBe(HUD_MIN_WIDTH);
    expect(placement.meetsCoreGap).toBe(false);
    expect(placement.coreClearance).toBeGreaterThanOrEqual(0);
  });

  it('uses the widest ring-clearing width at mid and large viewports', () => {
    const { circle, rightColumn } = viewportMetrics(1440, 900);
    const placement = computeHudPlacement(circle, { width: 1440, height: 900 }, null, rightColumn);
    const rect: RectLike = {
      left: placement.left,
      top: placement.top,
      width: placement.width,
      height: HUD_HEIGHT,
    };

    expect(placement.width).toBeGreaterThan(HUD_MIN_WIDTH);
    expect(placement.width).toBeLessThan(HUD_MAX_WIDTH);
    if (placement.width < HUD_MAX_WIDTH - 0.01) {
      const wider: RectLike = { ...rect, left: rect.left - 1, width: rect.width + 1 };
      expect(clearance(wider, circle)).toBeLessThan(HUD_GAP);
    }

    const large = viewportMetrics(1920, 1080);
    const largePlacement = computeHudPlacement(
      large.circle,
      { width: 1920, height: 1080 },
      null,
      large.rightColumn,
    );
    expect(largePlacement.width).toBeCloseTo(Math.min(HUD_MAX_WIDTH, 1920 * 0.38), 5);
  });

  it('narrows to the minimum and flags a right-column overlap it cannot avoid', () => {
    const { circle } = viewportMetrics(1440, 900);
    const cornerColumn: RectLike = { left: 1240, top: 600, width: 200, height: 300 };
    const placement = computeHudPlacement(
      circle,
      { width: 1440, height: 900 },
      null,
      cornerColumn,
    );

    expect(placement.width).toBe(HUD_MIN_WIDTH);
    expect(placement.overlapsRightColumn).toBe(true);
  });

  it('still returns an in-viewport placement when the core fills the viewport', () => {
    const circle = { cx: 512, cy: 384, r: 252 };
    const placement = computeHudPlacement(circle, { width: 1024, height: 768 });

    expect(placement.width).toBeGreaterThan(0);
    expect(placement.left).toBeGreaterThanOrEqual(0);
    expect(placement.top).toBeGreaterThanOrEqual(0);
    expect(placement.left + placement.width).toBeLessThanOrEqual(1024);
    expect(placement.top + placement.height).toBeLessThanOrEqual(768);
  });
});

describe('computeHudWire', () => {
  it('routes exactly one valid path from the core to the HUD', () => {
    const { coreRect, rightColumn, circle } = viewportMetrics(1440, 900);
    const placement = computeHudPlacement(circle, { width: 1440, height: 900 }, null, rightColumn);
    const hud: RectLike = {
      left: placement.left,
      top: placement.top,
      width: placement.width,
      height: placement.height,
    };
    const route = computeHudWire(coreRect, hud, { rightRegion: rightColumn });

    expect(route.mode).toBe('ok');
    expect(route.path.length).toBeGreaterThan(0);
    expect(Number.isFinite(route.start.x)).toBe(true);
    expect(Number.isFinite(route.start.y)).toBe(true);
    expect(Number.isFinite(route.end.x)).toBe(true);
    expect(Number.isFinite(route.end.y)).toBe(true);

    const points = pointsFromPath(route.path);
    expect(points.length).toBeGreaterThanOrEqual(5);
    for (const point of points) {
      expect(point.x).toBeLessThan(rightColumn.left);
    }
  });

  it('never returns an empty path when the core cannot be measured', () => {
    const hud: RectLike = { left: 900, top: 500, width: 380, height: HUD_HEIGHT };
    const route = computeHudWire(null, hud);

    expect(route.mode).toBe('fallback');
    expect(route.path.length).toBeGreaterThan(0);
    expect(route.end.x).toBe(hud.left);
    expect(route.end.y).toBeGreaterThanOrEqual(hud.top + 24);
    expect(route.end.y).toBeLessThanOrEqual(hud.top + hud.height - 24);
    expect(pointsFromPath(route.path).length).toBeGreaterThanOrEqual(2);
  });
});
