import { useLayoutEffect, useState } from 'react';
import {
  computeHudWire,
  type HudWireRoute,
  type RectLike,
  type WireMode,
} from './hudLayout';

interface HudWireProps {
  hudRect: RectLike;
  onMode?: (mode: WireMode) => void;
}

function measureRect(el: Element | null): RectLike | null {
  if (!(el instanceof Element)) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function WireNode({ x, y, end = false }: { x: number; y: number; end?: boolean }) {
  return (
    <g
      className={`hud-wire__node${end ? ' hud-wire__node--end' : ''}`}
      transform={`translate(${x} ${y})`}
    >
      <circle className="hud-wire__dot" r="2.2" />
      <circle className="hud-wire__ring" r="8.5" />
      <path
        className="hud-wire__bracket"
        d="M -13 -9 v -4 h 4 M 9 -13 h 4 v 4 M 13 9 v 4 h -4 M -9 13 h -4 v -4"
      />
    </g>
  );
}

/**
 * One wire, rendered by HudRoot for as long as the HUD is mounted. Geometry is
 * derived from the HUD's final placement rect and the null-guarded core rect,
 * never from the animated HUD box.
 */
export function HudWire({ hudRect, onMode }: HudWireProps) {
  const { left, top, width, height } = hudRect;
  const [wire, setWire] = useState<HudWireRoute>(() => computeHudWire(null, hudRect));

  useLayoutEffect(() => {
    const measure = () => {
      if (typeof document === 'undefined') return;
      const core = measureRect(document.querySelector('[data-region="core"]'));
      const modeBar = measureRect(document.querySelector('.dock-band'));
      const rightRegion = measureRect(document.querySelector('[data-region="right"]'));
      const route = computeHudWire(
        core,
        { left, top, width, height },
        { modeBar, rightRegion },
      );
      setWire(route);
      onMode?.(route.mode);
    };

    measure();
    window.addEventListener('resize', measure, { passive: true });

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      const coreEl = document.querySelector('[data-region="core"]');
      if (coreEl instanceof Element) {
        observer = new ResizeObserver(measure);
        observer.observe(coreEl);
      }
    }

    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [left, top, width, height, onMode]);

  return (
    <svg
      className="hud-wire"
      data-testid="hud-wire"
      data-route={wire.mode}
      aria-hidden="true"
      focusable="false"
    >
      <path
        className="hud-wire__path"
        data-testid="hud-wire-path"
        d={wire.path}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
      />
      <WireNode x={wire.start.x} y={wire.start.y} />
      <WireNode x={wire.end.x} y={wire.end.y} end />
    </svg>
  );
}

export default HudWire;
