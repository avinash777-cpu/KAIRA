import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, expect, it } from 'vitest';
import { HudPanel } from '../HudPanel';

describe('HudPanel', () => {
  it('renders a scalable frame with the title, side and children', () => {
    render(
      <HudPanel title="SYSTEM CORE" titleSide="right" className="extra">
        <span>body</span>
      </HudPanel>,
    );

    const panel = screen.getByTestId('hudw-panel');
    expect(panel).toHaveClass('hudw-panel', 'extra');
    expect(panel).toHaveAttribute('data-title-side', 'right');
    expect(screen.getByText('SYSTEM CORE')).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();

    const frame = panel.querySelector('.hudw-panel__frame');
    expect(frame).toBeInstanceOf(SVGElement);
    expect(frame).toHaveAttribute('viewBox', '0 0 1840 1136');
    expect(frame).toHaveAttribute('aria-hidden', 'true');
  });

  it('defaults the title tab to the left', () => {
    render(
      <HudPanel title="NET INTERCEPT">
        <i />
      </HudPanel>,
    );

    expect(screen.getByTestId('hudw-panel')).toHaveAttribute('data-title-side', 'left');
  });
});
