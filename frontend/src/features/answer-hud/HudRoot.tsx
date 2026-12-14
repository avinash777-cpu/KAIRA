import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { ConversationMessage } from '../../core/CoreStateController';
import { responseHoldMs } from '../../core/animation/responseTiming';
import {
  HUD_CORNER_OFFSET_PX,
  HUD_FRAME_OVERHANG_PX,
  HUD_HEIGHT,
  HUD_MESSAGES_BARCODE_GAP_PX,
  hudMaxWidth,
} from './hudConstants';
import {
  computeHudPlacement,
  coreCircleFromRect,
  type HudPlacement,
  type RectLike,
  type WireMode,
} from './hudLayout';
import HudFrame from './HudFrame';
import HudMessages from './HudMessages';
import HudWire from './HudWire';
import { useHudPhase } from './useHudPhase';
import './hud.css';

interface HudRootProps {
  ctrlPhase: string;
  messages: readonly ConversationMessage[];
  responseText: string;
  responseDisplayText: string;
  responseComplete: boolean;
  responseToken: number;
  shouldShow: boolean;
  onDismiss?: () => void;
  /** Pauses the adaptive hold while speech is loading/playing. */
  holdDisabled?: boolean;
}

interface LayoutState {
  placement: HudPlacement;
}

const DEMO_MESSAGES: readonly ConversationMessage[] = [
  { id: -2, role: 'user', text: 'Show me the HUD.', complete: true },
  { id: -1, role: 'assistant', text: 'HUD demo online. This exchange is synthetic and lasts eight seconds.', complete: true },
];

function readViewport() {
  const width = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const height = typeof window === 'undefined' ? 720 : window.innerHeight;
  return { width, height };
}

function fallbackPlacement(viewport: { width: number; height: number }): HudPlacement {
  const inset = HUD_CORNER_OFFSET_PX + HUD_FRAME_OVERHANG_PX;
  const right = Math.max(0, viewport.width - inset);
  const width = Math.min(hudMaxWidth(viewport.width), right);
  return {
    left: Math.max(0, right - width),
    top: Math.max(0, viewport.height - inset - HUD_HEIGHT),
    width,
    height: HUD_HEIGHT,
  };
}

function rectOf(el: Element | null): RectLike | null {
  if (!(el instanceof Element)) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function widgetStackRect(el: Element | null): RectLike | null {
  if (!(el instanceof HTMLElement)) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const child of Array.from(el.children)) {
    const rect = (child as HTMLElement).getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    left = Math.min(left, rect.left);
    top = Math.min(top, rect.top);
    right = Math.max(right, rect.right);
    bottom = Math.max(bottom, rect.bottom);
  }
  if (!Number.isFinite(left)) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The only HUD entry point mounted by App, wrapped by HudErrorBoundary. */
export function HudRoot({
  ctrlPhase,
  messages,
  responseText,
  responseDisplayText,
  responseComplete,
  responseToken,
  shouldShow,
  onDismiss,
  holdDisabled = false,
}: HudRootProps) {
  const [demo, setDemo] = useState(false);
  const [layout, setLayout] = useState<LayoutState>(() => ({
    placement: fallbackPlacement(readViewport()),
  }));
  const [wireMode, setWireMode] = useState<WireMode>('ok');
  const [messagesBottom, setMessagesBottom] = useState<number | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const { phase, mounted } = useHudPhase(shouldShow || demo, prefersReducedMotion());

  const measure = useCallback(() => {
    const viewport = readViewport();
    const core = rectOf(document.querySelector('[data-region="core"]'));
    if (!core) {
      setLayout({ placement: fallbackPlacement(viewport) });
      return;
    }
    const modeBar = rectOf(document.querySelector('.dock-band'));
    const rightColumn = widgetStackRect(document.querySelector('[data-region="right"]'));
    setLayout({
      placement: computeHudPlacement(coreCircleFromRect(core), viewport, modeBar, rightColumn),
    });
  }, []);

  useLayoutEffect(() => {
    measure();
    window.addEventListener('resize', measure, { passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      for (const selector of ['[data-region="core"]', '.dock-band', '[data-region="right"]']) {
        const el = document.querySelector(selector);
        if (el instanceof Element) observer.observe(el);
      }
    }
    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [measure]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return undefined;

    const measureBarcode = () => {
      const panelRect = panel.getBoundingClientRect();
      if (panelRect.height <= 0) return;
      let barcodeTop = Infinity;
      for (const bar of Array.from(panel.querySelectorAll('.hud__barcode'))) {
        const rect = bar.getBoundingClientRect();
        if (rect.height <= 0) continue;
        barcodeTop = Math.min(barcodeTop, rect.top - panelRect.top);
      }
      if (!Number.isFinite(barcodeTop)) return;
      const bottom =
        Math.round((panelRect.height - barcodeTop + HUD_MESSAGES_BARCODE_GAP_PX) * 100) / 100;
      setMessagesBottom((prev) => (prev === bottom ? prev : bottom));
    };

    measureBarcode();
    window.addEventListener('resize', measureBarcode, { passive: true });
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureBarcode);
      observer.observe(panel);
      for (const bar of Array.from(panel.querySelectorAll('.hud__barcode'))) {
        observer.observe(bar);
      }
    }
    return () => {
      window.removeEventListener('resize', measureBarcode);
      observer?.disconnect();
    };
  }, [mounted]);

  useEffect(() => {
    if (phase !== 'open') return undefined;
    if (ctrlPhase !== 'responding' || !responseComplete) return undefined;
    if (holdDisabled) return undefined;
    const timer = setTimeout(() => onDismiss?.(), responseHoldMs(responseText));
    return () => clearTimeout(timer);
  }, [phase, ctrlPhase, responseComplete, responseText, responseToken, onDismiss, holdDisabled]);

  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    const debugWindow = window as Window & { __kairaHud?: { demo: () => void } };
    let demoTimer: ReturnType<typeof setTimeout> | null = null;
    const openDemo = () => {
      setDemo(true);
      if (demoTimer !== null) clearTimeout(demoTimer);
      demoTimer = setTimeout(() => {
        demoTimer = null;
        setDemo(false);
      }, 8000);
    };
    debugWindow.__kairaHud = { demo: openDemo };
    return () => {
      if (demoTimer !== null) clearTimeout(demoTimer);
      if (debugWindow.__kairaHud?.demo === openDemo) delete debugWindow.__kairaHud;
    };
  }, []);

  if (!mounted) return null;

  const { placement } = layout;
  const debugEnabled =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('hudDebug') === '1';

  const style = {
    left: `${placement.left}px`,
    top: `${placement.top}px`,
    width: `${placement.width}px`,
    height: `${HUD_HEIGHT}px`,
    ...(messagesBottom === null
      ? {}
      : { '--hud-messages-bottom': `${messagesBottom}px` }),
  } as CSSProperties;

  return (
    <>
      <section
        className="hud"
        data-hud="v2"
        data-phase={phase}
        data-testid="hud-root"
        style={style}
        role="region"
        aria-label="KAIRA conversation"
      >
        <div className="hud__panel" ref={panelRef}>
          <HudFrame />
          <div className="hud__content">
            <HudMessages
              ctrlPhase={demo ? 'responding' : ctrlPhase}
              messages={demo ? DEMO_MESSAGES : messages}
              responseDisplayText={responseDisplayText}
              responseNativeText={demo ? DEMO_MESSAGES[1]?.text : responseText}
            />
          </div>
          {debugEnabled && (
            <div className="hud__debug">
              phase={phase} mounted={String(mounted)} size={placement.width}x{HUD_HEIGHT} wire={wireMode}
            </div>
          )}
        </div>
      </section>
      <HudWire hudRect={placement} onMode={setWireMode} />
    </>
  );
}

export default HudRoot;
