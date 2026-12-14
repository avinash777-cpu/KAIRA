import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HudRoot } from '../HudRoot';
import { ENTER_MS, EXIT_MS } from '../hudConstants';

const originalGetBoundingClientRect = Element.prototype.getBoundingClientRect;
const originalMatchMedia = window.matchMedia;
const originalResizeObserver = window.ResizeObserver;

let core: HTMLDivElement;

const messages = [
  { id: 1, role: 'user' as const, text: 'First question', complete: true },
  { id: 2, role: 'assistant' as const, text: 'Hello world!', complete: true },
];

beforeEach(() => {
  vi.useFakeTimers();

  core = document.createElement('div');
  core.setAttribute('data-region', 'core');
  document.body.appendChild(core);

  const makeRect = (left: number, top: number, width: number, height: number) => ({
    left, top, width, height,
    x: left, y: top, right: left + width, bottom: top + height,
    toJSON: () => ({}),
  });

  Element.prototype.getBoundingClientRect = function getBoundingClientRect(this: Element) {
    if (this === core) return makeRect(160, 80, 640, 560) as DOMRect;
    return makeRect(0, 0, 0, 0) as DOMRect;
  };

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
});

afterEach(() => {
  vi.useRealTimers();
  core.remove();
  Element.prototype.getBoundingClientRect = originalGetBoundingClientRect;
  window.matchMedia = originalMatchMedia;
  window.ResizeObserver = originalResizeObserver;
});

function renderHud(show: boolean) {
  return render(
    <HudRoot
      ctrlPhase="responding"
      messages={messages}
      responseText="Hello world!"
      responseDisplayText="Hello world!"
      responseComplete={false}
      responseToken={1}
      shouldShow={show}
      onDismiss={() => {}}
    />,
  );
}

describe('HudRoot', () => {
  it('renders one fixed frame with three traced borders, messages and one wire', () => {
    renderHud(true);

    const hud = screen.getByTestId('hud-root');
    expect(hud).toHaveAttribute('data-hud', 'v2');
    expect(hud).toHaveAttribute('data-phase', 'entering');

    const frame = screen.getByTestId('hud-frame');
    expect(frame).toHaveAttribute('viewBox', '0 0 380 240');
    expect(frame.querySelectorAll('.hud__border')).toHaveLength(3);
    expect(frame.querySelector('.hud__tab')).toBeInTheDocument();
    expect(screen.getByText('First question.')).toBeInTheDocument();
    expect(screen.getByText('Hello world!')).toBeInTheDocument();

    const wire = screen.getByTestId('hud-wire');
    expect(wire).toBeInTheDocument();
    const path = screen.getByTestId('hud-wire-path').getAttribute('d');
    expect(path).toBeTruthy();
    expect(path!.length).toBeGreaterThan(0);
  });

  it('recovers in place from an exit when shown again, and ignores the stale exit timer', () => {
    const { rerender } = renderHud(true);
    const hud = screen.getByTestId('hud-root');

    act(() => {
      vi.advanceTimersByTime(ENTER_MS);
    });
    expect(hud).toHaveAttribute('data-phase', 'open');

rerender(
      <HudRoot
        ctrlPhase="responding"
        messages={messages}
        responseText="Hello world!"
        responseDisplayText="Hello world!"
        responseComplete={false}
        responseToken={1}
        shouldShow={false}
        onDismiss={() => {}}
      />,
    );
    expect(hud).toHaveAttribute('data-phase', 'exiting');
    expect(screen.getByTestId('hud-frame')).toBeInTheDocument();
    expect(screen.getByTestId('hud-wire')).toBeInTheDocument();

    rerender(
      <HudRoot
        ctrlPhase="responding"
        messages={messages}
        responseText="Hello world!"
        responseDisplayText="Hello world!"
        responseComplete={false}
        responseToken={2}
        shouldShow={true}
        onDismiss={() => {}}
      />,
    );
    expect(hud).toHaveAttribute('data-phase', 'open');
    expect(screen.getByTestId('hud-root')).toBe(hud);

    act(() => {
      vi.advanceTimersByTime(EXIT_MS * 3);
    });
    expect(screen.getByTestId('hud-root')).toBe(hud);
    expect(hud).toHaveAttribute('data-phase', 'open');
    expect(screen.getByTestId('hud-frame')).toBeInTheDocument();
    expect(screen.getByTestId('hud-wire-path').getAttribute('d')!.length).toBeGreaterThan(0);
  });

  it('unmounts only after the exit animation finishes', () => {
    const { rerender } = renderHud(true);

    act(() => {
      vi.advanceTimersByTime(ENTER_MS);
    });

    rerender(
      <HudRoot
        ctrlPhase="responding"
        messages={messages}
        responseText="Hello world!"
        responseDisplayText="Hello world!"
        responseComplete={false}
        responseToken={1}
        shouldShow={false}
        onDismiss={() => {}}
      />,
    );
    expect(screen.getByTestId('hud-root')).toHaveAttribute('data-phase', 'exiting');

    act(() => {
      vi.advanceTimersByTime(EXIT_MS - 1);
    });
    expect(screen.getByTestId('hud-root')).toBeInTheDocument();
    expect(screen.getByTestId('hud-wire')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByTestId('hud-root')).not.toBeInTheDocument();
    expect(screen.queryByTestId('hud-wire')).not.toBeInTheDocument();
  });
});
