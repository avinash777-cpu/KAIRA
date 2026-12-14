import { useLayoutEffect, useState, useRef, useEffect } from "react";
import { coreCircleFromRect } from "../features/answer-hud/hudLayout";

const WIRE_GLOW = true;
const CORE_VISIBLE_RING_SCALE = 0.375;
const MAX_WIRE_LENGTH = 700;

const STUB_PX = 40;
const STUB_MIN = 24;
const SIMPLE_STUB = 28;
const MIDDLE_RUN_OFFSET_PX = 6;
const MIDDLE_RUN_TICK_OFFSET_PX = 3;
const TICK_DASH = "1 13";
const TICK_SKIP_PX = 8;
const JUNCTION_SIZE = 5;
const BRANCH_PERP_PX = 20;
const BRANCH_AXIAL_PX = 25;
const CHEVRON_W = 6;
const CHEVRON_GAP = 10;
const END_SQUARE = 28;
const END_ARM = 8;
const END_RING_R = 5;
const END_DOT_R = 1.8;
const END_TICK = 6;
const PULSE_R = 2.5;
const PULSE_DUR_S = 3;
const SIMPLE_STUB_PX = 28;

const TICK_DASH_ON = 1;
const TICK_DASH_OFF = 13;
const TICK_STEP = TICK_DASH_ON + TICK_DASH_OFF;

const FINGER_MIN_SEP = 8;

const TICK_DASH_VAL = TICK_DASH_ON + " " + TICK_DASH_OFF;

const r2 = (n) => Math.round(n * 100) / 100;

function measureRect(element) {
  if (!(element instanceof Element)) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function pointInRect(p, rect) {
  return p.x >= rect.left && p.x <= rect.left + rect.width &&
    p.y >= rect.top && p.y <= rect.top + rect.height;
}

function cross(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

function segmentsIntersect(a, b, c, d) {
  const d1 = cross(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y);
  const d2 = cross(b.x - a.x, b.y - a.y, d.x - a.x, d.y - a.y);
  const d3 = cross(d.x - c.x, d.y - c.y, a.x - c.x, a.y - c.y);
  const d4 = cross(d.x - c.x, d.y - c.y, b.x - c.x, b.y - c.y);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

function segmentHitsRect(a, b, rect) {
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  if (
    Math.max(a.x, b.x) < rect.left ||
    Math.min(a.x, b.x) > right ||
    Math.max(a.y, b.y) < rect.top ||
    Math.min(a.y, b.y) > bottom
  ) {
    return false;
  }
  if (pointInRect(a, rect) || pointInRect(b, rect)) return true;
  const corners = [
    { x: rect.left, y: rect.top },
    { x: right, y: rect.top },
    { x: right, y: bottom },
    { x: rect.left, y: bottom },
  ];
  for (let i = 0; i < 4; i += 1) {
    if (segmentsIntersect(a, b, corners[i], corners[(i + 1) % 4])) return true;
  }
  return false;
}

function routeHitsObstacles(points, obstacles) {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    for (const rect of obstacles) {
      if (!rect) continue;
      if (segmentHitsRect(a, b, rect)) return true;
    }
  }
  return false;
}

function pointHitsObstacles(p, obstacles) {
  for (const rect of obstacles) {
    if (!rect) continue;
    if (pointInRect(p, rect)) return true;
  }
  return false;
}

function circleIntersectHorizontal(center, radius, y) {
  const dy = y - center.cy;
  if (Math.abs(dy) >= radius) return null;
  const dx = Math.sqrt(radius * radius - dy * dy);
  return { left: center.cx - dx, right: center.cx + dx };
}

function segmentHitsRing(seg, core) {
  for (let i = 1; i < seg.length; i += 1) {
    const a = seg[i - 1];
    const b = seg[i];
    const ox = a.x - core.cx;
    const oy = a.y - core.cy;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) continue;
    let t = - (ox * dx + oy * dy) / (dx * dx + dy * dy);
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    const cx = a.x + dx * t;
    const cy = a.y + dy * t;
    const d2 = (cx - core.cx) ** 2 + (cy - core.cy) ** 2;
    if (d2 <= core.r * core.r) return true;
  }
  return false;
}

function offsetPolyline(points, offset, side) {
  const result = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;
    const nx = -dy / len * side;
    const ny = dx / len * side;
    if (i === 0) {
      result.push({ x: a.x + nx * offset, y: a.y + ny * offset });
    }
    result.push({ x: b.x + nx * offset, y: b.y + ny * offset });
  }
  return result;
}

function polylineToPath(points) {
  if (points.length < 2) return "";
  let path = `M ${r2(points[0].x)} ${r2(points[0].y)}`;
  for (let i = 1; i < points.length; i += 1) {
    path += ` L ${r2(points[i].x)} ${r2(points[i].y)}`;
  }
  return path;
}

function polylineLength(points) {
  let len = 0;
  for (let i = 1; i < points.length; i += 1) {
    len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return len;
}

function pointAtLength(points, targetLen) {
  let accumulated = 0;
  for (let i = 1; i < points.length; i += 1) {
    const segLen = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    if (accumulated + segLen >= targetLen) {
      const t = (targetLen - accumulated) / segLen;
      return {
        x: points[i - 1].x + (points[i].x - points[i - 1].x) * t,
        y: points[i - 1].y + (points[i].y - points[i - 1].y) * t,
      };
    }
    accumulated += segLen;
  }
  return points[points.length - 1];
}

function buildRoute(S, C, R_link, sourceRect, isVerticalFrame) {
  if (!Number.isFinite(S.x) || !Number.isFinite(S.y) ||
      !Number.isFinite(C.x) || !Number.isFinite(C.y) ||
      !Number.isFinite(R_link)) {
    return null;
  }

  const vx = S.x - C.x;
  const vy = S.y - C.y;
  const vlen = Math.hypot(vx, vy);
  if (vlen < 1e-6) return null;

  const ux = vx / vlen;
  const uy = vy / vlen;

  const T = {
    x: C.x + ux * R_link,
    y: C.y + uy * R_link,
  };

  const sx = ux >= 0 ? 1 : -1;
  const sy = uy >= 0 ? 1 : -1;

  const dx = Math.abs(T.x - S.x);
  const dy = Math.abs(T.y - S.y);

  if (isVerticalFrame || dx < dy) {
    return buildVerticalFrameRoute(S, T, sx, sy, dx, dy);
  }
  return buildHorizontalFrameRoute(S, T, sx, sy, dx, dy);
}

function buildHorizontalFrameRoute(S, T, sx, sy, dx, dy) {
  let stub = STUB_PX;
  let final = dx - stub - dy;

  if (final < 24) {
    stub = Math.max(STUB_MIN, stub - (24 - final));
    final = dx - stub - dy;
  }

  if (final >= 24) {
    const points = [
      S,
      { x: S.x + sx * stub, y: S.y },
      { x: S.x + sx * (stub + dy), y: S.y + sy * dy },
      { x: T.x, y: T.y },
    ];
    return { points, stub, diagonal: dy, final, frame: "horizontal" };
  }

  if (dx >= dy) {
    const hFirst = dx - dy;
    const points = [
      S,
      { x: S.x + sx * hFirst, y: S.y },
      { x: T.x, y: T.y },
    ];
    return { points, hFirst, diagonal: dy, final: 0, frame: "horizontal-single" };
  }

  const points = [
    S,
    { x: S.x + sx * SIMPLE_STUB_PX, y: S.y },
    { x: T.x, y: T.y },
  ];
  return { points, stub: SIMPLE_STUB_PX, diagonal: Math.hypot(T.x - (S.x + sx * SIMPLE_STUB_PX), T.y - S.y), final: 0, frame: "fallback" };
}

function buildVerticalFrameRoute(S, T, sx, sy, dx, dy) {
  let stub = STUB_PX;
  let final = dy - stub - dx;

  if (final < 24) {
    stub = Math.max(STUB_MIN, stub - (24 - final));
    final = dy - stub - dx;
  }

  if (final >= 24) {
    const points = [
      S,
      { x: S.x, y: S.y + sy * stub },
      { x: S.x + sx * dx, y: S.y + sy * (stub + dx) },
      { x: T.x, y: T.y },
    ];
    return { points, stub, diagonal: dx, final, frame: "vertical" };
  }

  if (dy >= dx) {
    const vFirst = dy - dx;
    const points = [
      S,
      { x: S.x, y: S.y + sy * vFirst },
      { x: T.x, y: T.y },
    ];
    return { points, vFirst, diagonal: dx, final: 0, frame: "vertical-single" };
  }

  const points = [
    S,
    { x: S.x, y: S.y + sy * SIMPLE_STUB_PX },
    { x: T.x, y: T.y },
  ];
  return { points, stub: SIMPLE_STUB_PX, diagonal: Math.hypot(T.x - S.x, T.y - (S.y + sy * SIMPLE_STUB_PX)), final: 0, frame: "fallback" };
}

function getDiagonalSegment(route) {
  if (route.frame === "horizontal" || route.frame === "horizontal-single") {
    const p1 = route.points[1];
    const p2 = route.points[2];
    return { p1, p2 };
  }
  if (route.frame === "vertical" || route.frame === "vertical-single") {
    const p1 = route.points[1];
    const p2 = route.points[2];
    return { p1, p2 };
  }
  if (route.frame === "fallback") {
    return { p1: route.points[1], p2: route.points[2] };
  }
  return null;
}

function getFirstHorizontalRun(route) {
  if (route.frame === "horizontal" || route.frame === "horizontal-single" || route.frame === "fallback") {
    return { start: route.points[0], end: route.points[1] };
  }
  if (route.frame === "vertical" || route.frame === "vertical-single") {
    return null;
  }
  return null;
}

function getOffsetSide(sourceRect, S, C) {
  const sourceCenterY = sourceRect.top + sourceRect.height / 2;
  const sourceTop = sourceRect.top;
  const isAboveSource = S.y < sourceCenterY;
  return isAboveSource ? -1 : 1;
}

function buildWireData(route, sourceRect, S, C, T, obstacles) {
  if (!route) return null;

  const points = route.points;
  const mainPath = polylineToPath(points);
  const totalLength = polylineLength(points);

  const offsetSide = getOffsetSide(sourceRect, S, C);
  const thinPoints = offsetPolyline(points, MIDDLE_RUN_OFFSET_PX, offsetSide);
  const thinPath = polylineToPath(thinPoints);

  const diagonal = getDiagonalSegment(route);
  let tickPath = "";
  if (diagonal) {
    const diagLen = Math.hypot(diagonal.p2.x - diagonal.p1.x, diagonal.p2.y - diagonal.p1.y);
    if (diagLen > TICK_SKIP_PX * 2) {
      const tickStart = pointAtLength([diagonal.p1, diagonal.p2], TICK_SKIP_PX);
      const tickEnd = pointAtLength([diagonal.p1, diagonal.p2], diagLen - TICK_SKIP_PX);
      const tickPoints = [tickStart, tickEnd];
      const tickOffsetPoints = offsetPolyline(tickPoints, MIDDLE_RUN_TICK_OFFSET_PX, offsetSide);
      tickPath = polylineToPath(tickOffsetPoints);
    }
  }

  const firstHoriz = getFirstHorizontalRun(route);
  let branchPath = "";
  let branchNode = null;
  if (firstHoriz) {
    const midX = (firstHoriz.start.x + firstHoriz.end.x) / 2;
    const midY = firstHoriz.start.y;
    const perpEndY = midY - offsetSide * BRANCH_PERP_PX;
    const axialEndX = midX + (C.x > midX ? BRANCH_AXIAL_PX : -BRANCH_AXIAL_PX);
    const axialEndY = perpEndY + (C.y > perpEndY ? BRANCH_AXIAL_PX : -BRANCH_AXIAL_PX) * 0.5;

    const branchPoints = [
      { x: midX, y: midY },
      { x: midX, y: perpEndY },
      { x: axialEndX, y: axialEndY },
    ];

    let hitsObstacle = false;
    for (let i = 1; i < branchPoints.length; i += 1) {
      if (routeHitsObstacles([branchPoints[i - 1], branchPoints[i]], obstacles)) {
        hitsObstacle = true;
        break;
      }
    }

    if (!hitsObstacle) {
      branchPath = polylineToPath(branchPoints);
      branchNode = branchPoints[branchPoints.length - 1];
    }
  }

  let chevronMarkers = [];
  if (diagonal) {
    const diagLen = Math.hypot(diagonal.p2.x - diagonal.p1.x, diagonal.p2.y - diagonal.p1.y);
    const cx = (diagonal.p1.x + diagonal.p2.x) / 2;
    const cy = (diagonal.p1.y + diagonal.p2.y) / 2;
    const angle = Math.atan2(diagonal.p2.y - diagonal.p1.y, diagonal.p2.x - diagonal.p1.x);

    for (let i = -1; i <= 1; i += 1) {
      const offset = i * CHEVRON_GAP;
      const cxOffset = cx + Math.cos(angle) * offset;
      const cyOffset = cy + Math.sin(angle) * offset;
      const halfW = CHEVRON_W / 2;
      const p1x = cxOffset - Math.cos(angle) * halfW - Math.sin(angle) * halfW;
      const p1y = cyOffset - Math.sin(angle) * halfW + Math.cos(angle) * halfW;
      const p2x = cxOffset + Math.cos(angle) * halfW;
      const p2y = cyOffset + Math.sin(angle) * halfW;
      const p3x = cxOffset - Math.cos(angle) * halfW + Math.sin(angle) * halfW;
      const p3y = cyOffset - Math.sin(angle) * halfW - Math.cos(angle) * halfW;
      chevronMarkers.push({ x1: p1x, y1: p1y, x2: p2x, y2: p2y, x3: p3x, y3: p3y });
    }
  }

  const endMarker = {
    x: T.x,
    y: T.y,
    square: END_SQUARE,
    arm: END_ARM,
    ringR: END_RING_R,
    dotR: END_DOT_R,
  };

  const pulsePath = mainPath;

  return {
    mainPath,
    thinPath,
    tickPath,
    branchPath,
    branchNode,
    chevronMarkers,
    endMarker,
    pulsePath,
    totalLength,
    points,
    T,
    S,
  };
}

function computeHudWireGeometry(sourceElement, coreElement, obstacles) {
  const sourceRect = measureRect(sourceElement);
  const coreRect = measureRect(coreElement);
  if (!sourceRect || !coreRect) return null;

  const coreCircle = coreCircleFromRect(coreRect);
  const R_link = Math.min(coreRect.width, coreRect.height) * CORE_VISIBLE_RING_SCALE;

  const hudLeft = sourceRect.left;
  const hudRight = sourceRect.left + sourceRect.width;
  const hudTop = sourceRect.top;
  const hudBottom = sourceRect.top + sourceRect.height;
  const hudCenterX = hudLeft + sourceRect.width / 2;
  const hudCenterY = hudTop + sourceRect.height / 2;

  const dxCore = coreCircle.cx - hudCenterX;
  const dyCore = coreCircle.cy - hudCenterY;

  let S;
  let isVerticalFrame = false;

  if (Math.abs(dxCore) > Math.abs(dyCore)) {
    if (dxCore > 0) {
      S = { x: hudRight, y: hudCenterY };
    } else {
      S = { x: hudLeft, y: hudCenterY };
    }
  } else {
    if (dyCore > 0) {
      S = { x: hudCenterX, y: hudBottom };
    } else {
      S = { x: hudCenterX, y: hudTop };
    }
    isVerticalFrame = true;
  }

  if (!S) return null;

  const route = buildRoute(S, coreCircle, R_link, sourceRect, isVerticalFrame);
  if (!route) return null;

  return buildWireData(route, sourceRect, S, coreCircle, route.points[route.points.length - 1], obstacles);
}

function prefersReducedMotion() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function CoreWire() {
  const [hudWire, setHudWire] = useState(null);
  const [hudElement, setHudElement] = useState(null);
  const resizeObserverRef = useRef(null);
  const mutationObserverRef = useRef(null);

  useLayoutEffect(() => {
    const computeWire = () => {
      const coreElement = document.querySelector('[data-region="core"]');
      const weatherElement = document.querySelector('[data-widget="weather"]');
      const clockElement = document.querySelector('[data-testid="kaira-clock"]');
      const topbarElement = document.querySelector('[data-region="topbar"]');
      const rightColumnElement = document.querySelector('[data-region="right"]');

      if (!coreElement) return;

      const coreRect = measureRect(coreElement);
      if (!coreRect) return;

      const coreCircle = coreCircleFromRect(coreRect);
      const coreObstacle = {
        left: coreCircle.cx - coreCircle.r,
        top: coreCircle.cy - coreCircle.r,
        width: coreCircle.r * 2,
        height: coreCircle.r * 2,
      };

      const obstacles = [
        weatherElement ? measureRect(weatherElement) : null,
        clockElement ? measureRect(clockElement) : null,
        hudElement ? measureRect(hudElement) : null,
        topbarElement ? measureRect(topbarElement) : null,
        rightColumnElement ? measureRect(rightColumnElement) : null,
        coreObstacle,
      ].filter(Boolean);

      if (hudElement) {
        const hudRect = measureRect(hudElement);
        if (hudRect && hudRect.width > 0 && hudRect.height > 0) {
          const wireData = computeHudWireGeometry(hudElement, coreElement, obstacles);
          setHudWire(wireData);
        } else {
          setHudWire(null);
        }
      }
    };

    computeWire();

    window.addEventListener("resize", computeWire, { passive: true });

    if (typeof ResizeObserver !== "undefined") {
      resizeObserverRef.current = new ResizeObserver(computeWire);
      const coreElement = document.querySelector('[data-region="core"]');
      const weatherElement = document.querySelector('[data-widget="weather"]');
      const clockElement = document.querySelector('[data-testid="kaira-clock"]');
      const topbarElement = document.querySelector('[data-region="topbar"]');
      const rightColumnElement = document.querySelector('[data-region="right"]');
      if (coreElement) resizeObserverRef.current.observe(coreElement);
      if (weatherElement) resizeObserverRef.current.observe(weatherElement);
      if (clockElement) resizeObserverRef.current.observe(clockElement);
      if (topbarElement) resizeObserverRef.current.observe(topbarElement);
      if (rightColumnElement) resizeObserverRef.current.observe(rightColumnElement);
      if (hudElement) resizeObserverRef.current.observe(hudElement);
    }

    if (typeof MutationObserver !== "undefined") {
      mutationObserverRef.current = new MutationObserver(() => {
        const newHudElement = document.querySelector('[data-testid="hud-root"]');
        if (newHudElement !== hudElement) {
          setHudElement(newHudElement);
          if (newHudElement && resizeObserverRef.current) {
            resizeObserverRef.current.observe(newHudElement);
          }
        }
      });
      mutationObserverRef.current.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      window.removeEventListener("resize", computeWire);
      resizeObserverRef.current?.disconnect();
      mutationObserverRef.current?.disconnect();
    };
  }, [hudElement]);

  const reducedMotion = prefersReducedMotion();

  if (!hudWire) return null;

  return (
    <svg
      className="core-wire"
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        width: "100vw",
        height: "100vh",
        pointerEvents: "none",
        zIndex: 5,
        filter: WIRE_GLOW ? "drop-shadow(0 0 3px rgba(255,255,255,.3))" : "none",
        overflow: "visible",
      }}
      aria-hidden="true"
    >
      <g className="core-wire__hud">
        <path
          className="core-wire__main"
          d={hudWire.mainPath}
          stroke="#fff"
          strokeWidth="2"
          fill="none"
          strokeLinejoin="miter"
          vectorEffect="non-scaling-stroke"
        />
        {hudWire.thinPath && (
          <path
            className="core-wire__thin"
            d={hudWire.thinPath}
            stroke="#777"
            strokeWidth="1"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {hudWire.tickPath && (
          <path
            className="core-wire__ticks"
            d={hudWire.tickPath}
            stroke="#aaa"
            strokeWidth="6"
            fill="none"
            strokeDasharray={TICK_DASH}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {hudWire.branchPath && hudWire.branchNode && (
          <g className="core-wire__branch">
            <path
              d={hudWire.branchPath}
              stroke="#fff"
              strokeWidth="1.5"
              fill="none"
              vectorEffect="non-scaling-stroke"
            />
            <circle
              cx={hudWire.branchNode.x}
              cy={hudWire.branchNode.y}
              r={JUNCTION_SIZE}
              fill="#000"
              stroke="#fff"
              strokeWidth="1.5"
            />
            <circle
              cx={hudWire.branchNode.x}
              cy={hudWire.branchNode.y}
              r={1.8}
              fill="#fff"
            />
          </g>
        )}
        {hudWire.chevronMarkers.map((chev, i) => (
          <path
            key={i}
            className="core-wire__chevron"
            d={`M ${r2(chev.x1)} ${r2(chev.y1)} L ${r2(chev.x2)} ${r2(chev.y2)} L ${r2(chev.x3)} ${r2(chev.y3)}`}
            stroke="#fff"
            strokeWidth="1.2"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <circle
          className="core-wire__pulse"
          cx={hudWire.S.x}
          cy={hudWire.S.y}
          r={PULSE_R}
          fill="#fff"
          style={{ display: reducedMotion ? "block" : "none" }}
        >
          {!reducedMotion && (
            <animateMotion
              path={hudWire.pulsePath}
              dur={`${PULSE_DUR_S}s`}
              repeatCount="indefinite"
              rotate="auto"
            />
          )}
        </circle>
        <g className="core-wire__end-marker" transform={`translate(${hudWire.endMarker.x} ${hudWire.endMarker.y})`}>
          <path
            d={`M ${-hudWire.endMarker.arm} ${-hudWire.endMarker.square / 2} V ${-hudWire.endMarker.square / 2 - hudWire.endMarker.arm} H ${-hudWire.endMarker.arm} M ${hudWire.endMarker.arm} ${-hudWire.endMarker.square / 2} H ${hudWire.endMarker.arm + hudWire.endMarker.arm} V ${-hudWire.endMarker.square / 2 + hudWire.endMarker.arm} M ${hudWire.endMarker.arm} ${hudWire.endMarker.square / 2} V ${hudWire.endMarker.square / 2 + hudWire.endMarker.arm} H ${-hudWire.endMarker.arm} M ${-hudWire.endMarker.arm} ${hudWire.endMarker.square / 2} H ${-hudWire.endMarker.arm - hudWire.endMarker.arm} V ${hudWire.endMarker.square / 2 - hudWire.endMarker.arm}`}
            stroke="#fff"
            strokeWidth="1.5"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          <circle r={hudWire.endMarker.ringR} fill="#000" stroke="#fff" strokeWidth="1.5" />
          <circle r={hudWire.endMarker.dotR} fill="#fff" />
        </g>
      </g>
    </svg>
  );
}

export default CoreWire;