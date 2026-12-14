import {
  CORE_VISIBLE_RING_SCALE,
  HUD_CORNER_OFFSET_PX,
  HUD_FRAME_OVERHANG_PX,
  HUD_GAP,
  HUD_HEIGHT,
  HUD_MIN_WIDTH,
  hudMaxWidth,
} from './hudConstants';

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WirePoint {
  x: number;
  y: number;
}

export interface CoreCircle {
  cx: number;
  cy: number;
  r: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface HudPlacement {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Gap between the rectangle and the visible outer core ring, in px. */
  coreClearance?: number;
  /** False when the 24px ring gap could not be met even at minimum width. */
  meetsCoreGap?: boolean;
  /** True when the right widget stack still overlaps after narrowing. */
  overlapsRightColumn?: boolean;
}

export interface HudWire {
  path: string;
  start: WirePoint;
  end: WirePoint;
}

export type WireMode = 'ok' | 'fallback';

export interface HudWireRoute extends HudWire {
  mode: WireMode;
}

export interface WireObstacles {
  modeBar?: RectLike | null;
  rightRegion?: RectLike | null;
}

const EXCLUSION_GAP = 8;

const START_ANGLE = (38 * Math.PI) / 180;
const MIN_VERTICAL = 12;
const MIN_DIAGONAL = 16;
const MAX_DIAGONAL = 64;
const MIN_HORIZONTAL = 12;
const JOG = 12;
const BEND_TOLERANCE = 0.6;

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/**
 * Uses the visible outer ring radius, not a fraction of the DOM box. The
 * `.core-zone` element is only a layout cell; the painted rings fill 92% of
 * its shorter edge (AICore3D CameraRig), so treating the box as the circle
 * left the HUD inside the rings.
 */
export function coreCircleFromRect(rect: RectLike): CoreCircle {
  return {
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
    r: Math.min(rect.width, rect.height) * CORE_VISIBLE_RING_SCALE,
  };
}

function rectRight(rect: RectLike): number {
  return rect.left + rect.width;
}

function rectBottom(rect: RectLike): number {
  return rect.top + rect.height;
}

function distanceToRect(circle: CoreCircle, rect: RectLike): number {
  const nx = clamp(circle.cx, rect.left, rect.left + rect.width);
  const ny = clamp(circle.cy, rect.top, rect.top + rect.height);
  return Math.hypot(circle.cx - nx, circle.cy - ny);
}

function overlaps(a: RectLike, b: RectLike, gap = 0): boolean {
  return (
    a.left < rectRight(b) + gap &&
    a.left + a.width > b.left - gap &&
    a.top < rectBottom(b) + gap &&
    a.top + a.height > b.top - gap
  );
}

/**
 * Anchors the fixed-height HUD to the app area's bottom-right corner. The box
 * is allowed to grow leftwards only as far as the visible core ring (plus
 * HUD_GAP) permits, so it never cuts into the rings. Width is the widest value
 * that still clears the circle; if even HUD_MIN_WIDTH cannot, the minimum is
 * kept and `meetsCoreGap` is false for the caller to report.
 */
export function computeHudPlacement(
  core: CoreCircle,
  viewport: Viewport,
  modeBarRect?: RectLike | null,
  rightColumnRect?: RectLike | null,
): HudPlacement {
  const vw = Math.max(0, viewport.width);
  const vh = Math.max(0, viewport.height);
  const height = Math.min(HUD_HEIGHT, vh);
  const edgeInset = HUD_CORNER_OFFSET_PX + HUD_FRAME_OVERHANG_PX;
  const rightEdge = Math.max(0, vw - edgeInset);
  const maxWidth = Math.min(hudMaxWidth(vw), rightEdge);
  const minWidth = Math.min(HUD_MIN_WIDTH, maxWidth);

  const placeAgainstRing = (bottom: number): HudPlacement => {
    const top = Math.max(0, bottom - height);
    const nearestY = clamp(core.cy, top, top + height);
    const dy = Math.abs(core.cy - nearestY);
    const needed = core.r + HUD_GAP;
    const dx = dy >= needed ? 0 : Math.sqrt(needed * needed - dy * dy);
    const widestThatClears = rightEdge - (core.cx + dx);
    let width = Math.min(maxWidth, Math.max(0, widestThatClears));
    if (width < minWidth) width = minWidth;
    width = Math.min(width, rightEdge);
    return { left: rightEdge - width, top, width, height };
  };

  let placement = placeAgainstRing(Math.max(0, vh - edgeInset));

  // The mode bar is hidden now, but keep this guard so restoring it cannot put
  // the HUD back over the tabs.
  if (modeBarRect && overlaps(placement, modeBarRect, EXCLUSION_GAP)) {
    const liftedBottom = Math.max(edgeInset, modeBarRect.top - EXCLUSION_GAP);
    placement = placeAgainstRing(liftedBottom);
  }

  let overlapsRightColumn = false;
  if (rightColumnRect && overlaps(placement, rightColumnRect, EXCLUSION_GAP)) {
    const width = Math.min(minWidth, maxWidth, rightEdge);
    placement = {
      left: rightEdge - width,
      top: placement.top,
      width,
      height,
    };
    overlapsRightColumn = overlaps(placement, rightColumnRect, EXCLUSION_GAP);
  }

  const coreClearance = distanceToRect(core, placement) - core.r;
  return {
    ...placement,
    coreClearance,
    meetsCoreGap: coreClearance >= HUD_GAP - 0.01,
    overlapsRightColumn,
  };
}

interface BuiltRoute {
  points: WirePoint[];
  end: WirePoint;
}

function toPath(points: WirePoint[]): string {
  let path = `M ${r2(points[0].x)} ${r2(points[0].y)}`;
  for (let i = 1; i < points.length; i += 1) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    if (Math.abs(dy) < 0.01) path += ` H ${r2(points[i].x)}`;
    else if (Math.abs(dx) < 0.01) path += ` V ${r2(points[i].y)}`;
    else path += ` L ${r2(points[i].x)} ${r2(points[i].y)}`;
  }
  return path;
}

function insideHudBody(point: WirePoint, hud: RectLike): boolean {
  return (
    point.x > hud.left + 0.5 &&
    point.x < hud.left + hud.width - 0.5 &&
    point.y > hud.top + 0.5 &&
    point.y < hud.top + hud.height - 0.5
  );
}

function routeValid(points: WirePoint[], hud: RectLike, obstacles: WireObstacles): boolean {
  if (points.length < 5) return false;
  for (const point of points) {
    if (insideHudBody(point, hud)) return false;
    if (obstacles.modeBar && point.y > obstacles.modeBar.top - 1) return false;
    if (obstacles.rightRegion && point.x > obstacles.rightRegion.left - 1) return false;
  }
  for (let i = 1; i < points.length; i += 1) {
    const dx = Math.abs(points[i].x - points[i - 1].x);
    const dy = Math.abs(points[i].y - points[i - 1].y);
    const axisAligned = dx < BEND_TOLERANCE || dy < BEND_TOLERANCE;
    const diagonal = Math.abs(dx - dy) < BEND_TOLERANCE;
    if (!axisAligned && !diagonal) return false;
  }
  return true;
}

/** Vertical, 45 degree diagonal, long horizontal, jog, vertical. */
function routeTopEdge(start: WirePoint, hud: RectLike, side: number): BuiltRoute | null {
  if (start.y > hud.top - 36) return null;
  const endX = side > 0 ? hud.left + hud.width * 0.32 : hud.left + hud.width * 0.68;
  if (side * (endX - start.x) < 40) return null;

  const yJog = hud.top - JOG;
  const yRun = yJog - JOG;
  const room = yRun - start.y;
  if (room < MIN_VERTICAL + MIN_DIAGONAL) return null;

  const diagonal = clamp(
    Math.abs(endX - start.x) * 0.18,
    MIN_DIAGONAL,
    Math.min(MAX_DIAGONAL, room - MIN_VERTICAL),
  );
  if (diagonal < MIN_DIAGONAL) return null;
  const yVertical = yRun - diagonal;
  if (yVertical - start.y < MIN_VERTICAL) return null;

  const xDiagonal = start.x + side * diagonal;
  const xJog = endX - side * JOG;
  if (side * (xJog - xDiagonal) < MIN_HORIZONTAL) return null;

  const points: WirePoint[] = [
    start,
    { x: r2(start.x), y: r2(yVertical) },
    { x: r2(xDiagonal), y: r2(yRun) },
    { x: r2(xJog), y: r2(yRun) },
    { x: r2(endX), y: r2(yJog) },
    { x: r2(endX), y: r2(hud.top) },
  ];
  return { points, end: { x: r2(endX), y: r2(hud.top) } };
}

/** Vertical, 45 degree diagonal, horizontal, short jog, horizontal into the edge. */
function routeSideEdge(start: WirePoint, hud: RectLike, side: number): BuiltRoute | null {
  const endX = side > 0 ? hud.left : hud.left + hud.width;
  if (side * (endX - start.x) < 48) return null;

  const endY = clamp(start.y + 56, hud.top + 28, hud.top + hud.height - 28);
  const yRun = endY - JOG;
  const verticalRoom = yRun - start.y;
  if (Math.abs(verticalRoom) < MIN_VERTICAL + MIN_DIAGONAL) return null;

  const diagonal = Math.min(
    clamp(Math.abs(endX - start.x) * 0.16, MIN_DIAGONAL, MAX_DIAGONAL),
    Math.abs(verticalRoom) - MIN_VERTICAL,
  );
  if (diagonal < MIN_DIAGONAL) return null;

  const yVertical = yRun - Math.sign(verticalRoom) * diagonal;
  const xDiagonal = start.x + side * diagonal;
  const xJog = endX - side * (JOG * 2);
  if (side * (xJog - xDiagonal) < MIN_HORIZONTAL) return null;

  const points: WirePoint[] = [
    start,
    { x: r2(start.x), y: r2(yVertical) },
    { x: r2(xDiagonal), y: r2(yRun) },
    { x: r2(xJog), y: r2(yRun) },
    { x: r2(endX - side * JOG), y: r2(endY) },
    { x: r2(endX), y: r2(endY) },
  ];
  return { points, end: { x: r2(endX), y: r2(endY) } };
}

/** Last resort: still valid endpoints, only 0/45/90 degree segments. */
function routeFallback(start: WirePoint, hud: RectLike, side: number): BuiltRoute {
  const endX = side > 0 ? hud.left : hud.left + hud.width;
  const endY = clamp(start.y, hud.top + 24, hud.top + hud.height - 24);
  const direction = endY >= start.y ? 1 : -1;
  const yRun = endY - direction * JOG;
  let diagonal = JOG * 2;
  const horizontalRoom = side * (endX - side * JOG - start.x);
  if (horizontalRoom < MIN_HORIZONTAL) diagonal = Math.max(0, horizontalRoom);
  const xDiagonal = start.x + side * diagonal;
  const yVertical = yRun - direction * diagonal;
  const points: WirePoint[] = [
    start,
    { x: r2(start.x), y: r2(yVertical) },
    { x: r2(xDiagonal), y: r2(yRun) },
    { x: r2(endX - side * JOG), y: r2(yRun) },
    { x: r2(endX), y: r2(endY) },
  ];
  return { points, end: { x: r2(endX), y: r2(endY) } };
}

/** Fixed-offset route used when the core cannot be measured. Never empty. */
function hudRelativeFallback(hud: RectLike): BuiltRoute {
  const endY = clamp(hud.top + hud.height * 0.4, hud.top + 24, hud.top + hud.height - 24);
  const x0 = Math.max(12, hud.left - 220);
  const x1 = Math.max(x0 + 8, Math.min(hud.left - 8, x0 + 40));
  const points: WirePoint[] = [
    { x: r2(x0), y: r2(endY + 80) },
    { x: r2(x0), y: r2(endY + 40) },
    { x: r2(x1), y: r2(endY) },
    { x: r2(hud.left), y: r2(endY) },
  ];
  return { points, end: { x: r2(hud.left), y: r2(endY) } };
}

/**
 * Routes exactly one thin wire from the core's lower-right circle edge to the
 * HUD's top edge or left edge. Candidates are checked against the HUD body,
 * mode bar and right widget column; a guaranteed simple route is used instead
 * of ever returning an empty path.
 */
export function computeHudWire(
  coreRect: RectLike | null,
  hud: RectLike,
  obstacles: WireObstacles = {},
): HudWireRoute {
  const circle = coreRect && coreRect.width > 0 && coreRect.height > 0
    ? coreCircleFromRect(coreRect)
    : null;
  if (!circle || circle.r < 8) {
    const fallback = hudRelativeFallback(hud);
    return { path: toPath(fallback.points), start: fallback.points[0], end: fallback.end, mode: 'fallback' };
  }

  const side = hud.left + hud.width / 2 >= circle.cx ? 1 : -1;
  const start: WirePoint = {
    x: r2(circle.cx + side * Math.cos(START_ANGLE) * circle.r),
    y: r2(circle.cy + Math.sin(START_ANGLE) * circle.r),
  };

  const candidates = [routeTopEdge(start, hud, side), routeSideEdge(start, hud, side)];
  for (const candidate of candidates) {
    if (candidate && routeValid(candidate.points, hud, obstacles)) {
      return { path: toPath(candidate.points), start, end: candidate.end, mode: 'ok' };
    }
  }

  const fallback = routeFallback(start, hud, side);
  return { path: toPath(fallback.points), start, end: fallback.end, mode: 'fallback' };
}
