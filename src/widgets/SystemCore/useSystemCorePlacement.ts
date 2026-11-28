import { useLayoutEffect, useState, type RefObject } from 'react';
import { coreCircleFromRect, type RectLike } from '../../hud/hudLayout';
import { HUD_GAP } from '../../hud/hudConstants';

export interface SystemCorePlacement {
  left: number;
  top: number;
  width: number;
  height: number;
  coreClearance: number;
  meetsCoreGap: boolean;
  measured: boolean;
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

/** Distance from the visible core ring to the nearest edge of `rect`. */
export function measureCoreClearance(
  rect: RectLike,
  core: RectLike,
): { clearance: number; meetsGap: boolean } {
  const circle = coreCircleFromRect(core);
  const nx = clamp(circle.cx, rect.left, rect.left + rect.width);
  const ny = clamp(circle.cy, rect.top, rect.top + rect.height);
  const clearance = Math.hypot(circle.cx - nx, circle.cy - ny) - circle.r;
  return { clearance, meetsGap: clearance >= HUD_GAP - 0.01 };
}

interface MeasuredRect extends RectLike {
  right: number;
  bottom: number;
}

function measureRect(element: Element | null): MeasuredRect | null {
  if (!(element instanceof Element)) return null;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.right,
    bottom: rect.bottom,
  };
}

const INITIAL: SystemCorePlacement = {
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  coreClearance: -Infinity,
  meetsCoreGap: false,
  measured: false,
};

/**
 * The shared token owns the widget's position and size; this hook only
 * measures the rendered rectangle and reports the visible-core clearance.
 */
export function useSystemCorePlacement(ref: RefObject<HTMLElement>): SystemCorePlacement {
  const [placement, setPlacement] = useState<SystemCorePlacement>(INITIAL);

  useLayoutEffect(() => {
    if (typeof document === 'undefined') return;

    const compute = () => {
      const self = measureRect(ref.current);
      if (!self) return;

      const core = measureRect(document.querySelector('[data-region="core"]'));
      const { clearance, meetsGap } =
        core && core.width > 0 && core.height > 0
          ? measureCoreClearance(self, core)
          : { clearance: Infinity, meetsGap: true };

      const element = ref.current;
      if (element) element.style.visibility = 'visible';

      const next: SystemCorePlacement = {
        left: self.left,
        top: self.top,
        width: self.width,
        height: self.height,
        coreClearance: clearance,
        meetsCoreGap: meetsGap,
        measured: true,
      };

      setPlacement((prev) => {
        if (
          prev.measured &&
          Math.abs(prev.left - next.left) < 0.5 &&
          Math.abs(prev.top - next.top) < 0.5 &&
          Math.abs(prev.width - next.width) < 0.5 &&
          Math.abs(prev.height - next.height) < 0.5 &&
          prev.meetsCoreGap === next.meetsCoreGap &&
          Math.abs(prev.coreClearance - next.coreClearance) < 0.01
        ) {
          return prev;
        }
        return next;
      });
    };

    compute();
    window.addEventListener('resize', compute);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(compute);
      const selectors = [
        '[data-region="core"]',
        '[data-widget="weather"]',
        '[data-region="topbar"]',
        '[data-testid="kaira-clock"]',
      ];
      for (const selector of selectors) {
        const element = document.querySelector(selector);
        if (element instanceof Element) observer.observe(element);
      }
      if (ref.current) observer.observe(ref.current);
    }

    return () => {
      window.removeEventListener('resize', compute);
      if (observer) observer.disconnect();
    };
  }, [ref]);

  return placement;
}
