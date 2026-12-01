import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import App from '../App';
import { CoreStateController } from '../core/CoreStateController';

// Mock the WebGL/Three.js renderer only. The real CoreStateController, App,
// HUD visibility path and assistant service stay in the tree; this stub keeps
// the R3F CoreDriver's coreEvents -> controller wiring without a GPU.
vi.mock('../components/AICore3D', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/AICore3D')>();
  const ReactModule = await import('react');
  const { coreEvents } = await import('../core/animation/eventBus');
  function AICore3DStub({ controller }: { controller: CoreStateController }) {
    ReactModule.useEffect(
      () => coreEvents.subscribe((event) => { controller.dispatch(event); }),
      [controller],
    );
    return null;
  }
  return { ...actual, AICore3D: AICore3DStub };
});

const originalFetch = global.fetch;
const originalMatchMedia = window.matchMedia;
const originalResizeObserver = window.ResizeObserver;
const originalIntersectionObserver = window.IntersectionObserver;
const originalAnimate = Element.prototype.animate;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
const originalLocalStorage = global.localStorage;
const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
const originalInnerWidth = window.innerWidth;
const originalInnerHeight = window.innerHeight;

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
}

// jsdom has no layout engine: give the core stable geometry so the real wire
// measurement code can run. The HUD itself is fixed-size and never measured.
function installLayoutMock() {
  // jsdom's default 1024x768 puts the HUD on top of this core, so no clean wire
  // route can exist. Use a desktop-sized viewport.
  setViewport(1440, 900);
  const coreRect = { left: 240, top: 54, width: 700, height: 700 };
  const makeRect = (left: number, top: number, width: number, height: number) => ({
    left, top, width, height,
    x: left, y: top, right: left + width, bottom: top + height,
    toJSON: () => ({}),
  });
  Element.prototype.getBoundingClientRect = function getBoundingClientRect(this: Element) {
    if (this instanceof HTMLElement && this.matches('[data-region="core"]')) {
      return makeRect(coreRect.left, coreRect.top, coreRect.width, coreRect.height) as DOMRect;
    }
    return makeRect(0, 0, 0, 0) as DOMRect;
  };
}

function restoreLayoutMock() {
  Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  setViewport(originalInnerWidth, originalInnerHeight);
}

const errorMessages: string[] = [];
const warnMessages: string[] = [];

const forbiddenErrorPatterns = [
  'getSnapshot should be cached',
  'Maximum update depth',
  'Cannot read properties',
  'is not of type \'Element\'',
  'Uncaught',
];

function checkForbiddenMessages(messages: string[], type: 'error' | 'warn') {
  for (const msg of messages) {
    for (const pattern of forbiddenErrorPatterns) {
      if (msg.includes(pattern)) {
        throw new Error(`${type} contains forbidden pattern "${pattern}": ${msg}`);
      }
    }
  }
}

function createLocalStorageMock() {
  const store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] ?? null),
    setItem: vi.fn((key: string, value: string) => { store[key] = value; }),
    removeItem: vi.fn((key: string) => { delete store[key]; }),
    clear: vi.fn(() => { Object.keys(store).forEach(k => delete store[k]); }),
    get length() { return Object.keys(store).length; },
    key: vi.fn((index: number) => Object.keys(store)[index] ?? null),
  };
}

function setupFetchMock() {
  const fetchMock = vi.fn();
  fetchMock.mockImplementation(async (url: string | URL) => {
    const urlStr = typeof url === 'string' ? url : url.toString();
    if (urlStr.includes('/v1/responses')) {
      return new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('event: response_started\ndata: {}\n\n'));
            controller.enqueue(new TextEncoder().encode('event: response_chunk\ndata: {"delta":"Hello"}\n\n'));
            controller.enqueue(new TextEncoder().encode('event: response_chunk\ndata: {"delta":" world!"}\n\n'));
            controller.enqueue(new TextEncoder().encode('event: response_completed\ndata: {"text":"Hello world!"}\n\n'));
            controller.close();
          }
        }),
        { headers: { 'Content-Type': 'text/event-stream' } }
      );
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  });
  return fetchMock;
}

async function flushMicrotasks(times = 20) {
  for (let i = 0; i < times; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

async function submit(input: HTMLElement, value: string) {
  await act(async () => {
    fireEvent.change(input, { target: { value } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
  });
  await flushMicrotasks();
}

describe('App smoke test', () => {
  beforeAll(() => {
    vi.useFakeTimers();
    installLayoutMock();

    global.fetch = setupFetchMock();
    global.localStorage = createLocalStorageMock();

    window.matchMedia = vi.fn((query) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    window.ResizeObserver = vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    }));

    window.IntersectionObserver = vi.fn().mockImplementation(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    }));

    Element.prototype.animate = vi.fn(() => ({
      finished: Promise.resolve(),
      cancel: vi.fn(),
      play: vi.fn(),
      pause: vi.fn(),
      currentTime: 0,
      effect: null,
      id: '',
      oncancel: null,
      onfinish: null,
      onremove: null,
      pending: false,
      playState: 'idle',
      ready: Promise.resolve(),
      replaceState: 'active',
      startTime: 0,
      timeline: null,
      commitStyles: vi.fn(),
      persist: vi.fn(),
      reverse: vi.fn(),
      updatePlaybackRate: vi.fn(),
    } as unknown as Animation));

    // jsdom has no SVG layout engine; the HUD widgets measure their text.
    Object.assign(SVGElement.prototype, {
      getComputedTextLength: () => 0,
      getBBox: () => ({ x: 0, y: 0, width: 0, height: 0 }),
      getScreenCTM: () => null,
    });

    // @ts-expect-error - test mock for canvas context
    HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
      fillRect: vi.fn(),
      clearRect: vi.fn(),
      getImageData: vi.fn(() => ({ data: new Uint8ClampedArray() })),
      putImageData: vi.fn(),
      createImageData: vi.fn(),
      setTransform: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      translate: vi.fn(),
      transform: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      arc: vi.fn(),
      rect: vi.fn(),
      canvas: document.createElement('canvas'),
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'low',
      strokeStyle: '#000',
      fillStyle: '#000',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      miterLimit: 10,
      shadowBlur: 0,
      shadowColor: 'rgba(0,0,0,0)',
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      font: '10px sans-serif',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      direction: 'inherit',
      letterSpacing: '0px',
      wordSpacing: '0px',
      filter: 'none',
    }));

    console.error = (...args: unknown[]) => {
      errorMessages.push(args.map(a => String(a)).join(' '));
      originalConsoleError.apply(console, args);
    };

    console.warn = (...args: unknown[]) => {
      warnMessages.push(args.map(a => String(a)).join(' '));
      originalConsoleWarn.apply(console, args);
    };
  });

  afterAll(() => {
    vi.useRealTimers();
    restoreLayoutMock();
    global.fetch = originalFetch;
    global.localStorage = originalLocalStorage;
    window.matchMedia = originalMatchMedia;
    window.ResizeObserver = originalResizeObserver;
    window.IntersectionObserver = originalIntersectionObserver;
    Element.prototype.animate = originalAnimate;
    console.error = originalConsoleError;
    console.warn = originalConsoleWarn;
  });

  beforeEach(() => {
    errorMessages.length = 0;
    warnMessages.length = 0;
    vi.clearAllMocks();
    vi.clearAllTimers();
    global.fetch = setupFetchMock();
  });

  afterEach(() => {
    checkForbiddenMessages(errorMessages, 'error');
    checkForbiddenMessages(warnMessages, 'warn');
    vi.clearAllTimers();
  });

  it('renders without HUD, frame, messages or wire on initial load (idle state)', () => {
    render(<React.StrictMode><App /></React.StrictMode>);

    expect(screen.queryByTestId('hud-root')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-frame')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-messages')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-wire')).not.toBeInTheDocument();
  });

  it('Core idle state renders without HUD or wire', () => {
    render(<React.StrictMode><App /></React.StrictMode>);

    const core = document.querySelector('[data-region="core"]');
    expect(core).toBeInTheDocument();

    expect(screen.queryByTestId('hud-root')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-wire')).not.toBeInTheDocument();
  });

  it('renders a fixed frame, messages and one wire after a question, then unmounts after the hold timer', async () => {
    render(<React.StrictMode><App /></React.StrictMode>);

    expect(screen.queryByTestId('hud-root')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-wire')).not.toBeInTheDocument();

    const input = screen.getByPlaceholderText('Ask me anything...');
    await submit(input, 'Test question');

    const hud = screen.getByTestId('hud-root');
    expect(hud).toHaveAttribute('data-hud', 'v2');
    expect(hud).toHaveAttribute('data-phase', 'entering');
    expect(screen.getByTestId('hud-frame')).toHaveAttribute('viewBox', '0 0 380 240');
    expect(screen.getByTestId('hud-messages')).toBeInTheDocument();
    expect(screen.getByText('Test question.')).toBeInTheDocument();
    expect(screen.getByText('Hello world!')).toBeInTheDocument();

    const wire = screen.getByTestId('hud-wire');
    expect(wire).toBeInTheDocument();
    const wirePath = screen.getByTestId('hud-wire-path');
    const d = wirePath.getAttribute('d');
    expect(d).toBeTruthy();
    expect(d!.length).toBeGreaterThan(0);

    // Finish entry, then let the hold timer expire; exit unmounts everything.
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    await flushMicrotasks();
    expect(hud).toHaveAttribute('data-phase', 'open');

    act(() => {
      vi.advanceTimersByTime(16000);
    });
    await flushMicrotasks();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await flushMicrotasks();

    expect(screen.queryByTestId('hud-root')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-frame')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-messages')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-wire')).not.toBeInTheDocument();
  });

  it('HUD dismisses after hold timer when response completes', () => {
    const controller = new CoreStateController();
    controller.pushUserMessage('Test');
    controller.dispatch({ type: 'PROCESS_START' });
    controller.beginResponse('answer');
    controller.dispatch({ type: 'RESPOND_START' });
    controller.appendResponseText('Hi');
    controller.completeResponse('Hi there!', 'answer');

    const snap = controller.getSnapshot();
    expect(snap.phase).toBe('responding');
    expect(snap.responseComplete).toBe(true);
    expect(snap.responseText).toBe('Hi there!');

    const dismissed = controller.dismissResponse();
    expect(dismissed).toBe(true);

    const snap2 = controller.getSnapshot();
    expect(snap2.phase).toBe('idle');
  });

  // P2 regression: a second question submitted during the exit window must
  // return the HUD to "open" without remounting. The captured exit timer must
  // never win afterwards.
  it('keeps frame and wire mounted when a second question arrives during HUD exit', async () => {
    render(<React.StrictMode><App /></React.StrictMode>);

    const input = screen.getByPlaceholderText('Ask me anything...');

    // Question 1
    await submit(input, 'First question');

    const hud = screen.getByTestId('hud-root');
    expect(hud).toBeInTheDocument();
    expect(screen.getByTestId('hud-wire')).toBeInTheDocument();
    const firstD = screen.getByTestId('hud-wire-path').getAttribute('d');
    expect(firstD).toBeTruthy();
    expect(firstD!.length).toBeGreaterThan(0);

    // Finish entry, then run the hold timer up to the exit window. At t=16000
    // the 15s hold has fired and the 350ms exit has not yet finished.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await flushMicrotasks();
    expect(hud).toHaveAttribute('data-phase', 'open');

    act(() => {
      vi.advanceTimersByTime(16000);
    });
    await flushMicrotasks();
    expect(screen.getByTestId('hud-root')).toHaveAttribute('data-phase', 'exiting');
    expect(screen.getByTestId('hud-frame')).toBeInTheDocument();

    // Question 2 arrives before the exit finishes: recover to open in place.
    await submit(input, 'Second question');

    expect(screen.getByTestId('hud-root')).toHaveAttribute('data-phase', 'open');
    expect(screen.getByTestId('hud-frame')).toBeInTheDocument();
    expect(screen.getByTestId('hud-messages')).toBeInTheDocument();
    expect(screen.getByText('Second question.')).toBeInTheDocument();
    const wire = screen.getByTestId('hud-wire');
    expect(wire).toBeInTheDocument();
    const secondD = screen.getByTestId('hud-wire-path').getAttribute('d');
    expect(secondD).toBeTruthy();
    expect(secondD!.length).toBeGreaterThan(0);
    expect(wire.getAttribute('data-route')).toBe('ok');

    // Let the captured exit timer fire; it must be ignored.
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await flushMicrotasks();

    expect(screen.getByTestId('hud-root')).toHaveAttribute('data-phase', 'open');
    expect(screen.getByTestId('hud-frame')).toBeInTheDocument();
    expect(screen.getByTestId('hud-wire')).toBeInTheDocument();
    expect(screen.getByTestId('hud-wire-path').getAttribute('d')!.length).toBeGreaterThan(0);
  });
});

describe('CoreStateController snapshot stability', () => {
  it('getSnapshot returns the same reference until state changes', () => {
    const controller = new CoreStateController();

    const snap1 = controller.getSnapshot();
    const snap2 = controller.getSnapshot();

    expect(snap1).toBe(snap2);

    controller.pushUserMessage('test');

    const snap3 = controller.getSnapshot();
    expect(snap3).not.toBe(snap1);
    expect(snap3.version).toBeGreaterThan(snap1.version);
  });

  it('messages array is copy-on-write', () => {
    const controller = new CoreStateController();

    controller.pushUserMessage('first');
    const snap1 = controller.getSnapshot();
    const messages1 = snap1.messages;

    controller.pushUserMessage('second');
    const snap2 = controller.getSnapshot();
    const messages2 = snap2.messages;

    expect(messages2).not.toBe(messages1);
    expect(messages2.length).toBe(2);
    expect(messages1.length).toBe(1);
  });

  it('notifies subscribers on state change', () => {
    const controller = new CoreStateController();
    const listener = vi.fn();
    controller.subscribe(listener);

    controller.pushUserMessage('test');

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('getSnapshot() is identical on two calls with no change and new after pushUserMessage', () => {
    const controller = new CoreStateController();

    const snap1 = controller.getSnapshot();
    const snap2 = controller.getSnapshot();
    expect(snap1).toBe(snap2);

    controller.pushUserMessage('hello');

    const snap3 = controller.getSnapshot();
    expect(snap3).not.toBe(snap1);
    expect(snap3.version).toBe(1);
  });
});
