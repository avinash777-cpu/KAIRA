import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, expect, it } from 'vitest';
import { SystemCore } from '../SystemCore';
import { createMockSystemCoreProvider } from '../provider';

const provider = createMockSystemCoreProvider();

describe('SystemCore', () => {
  it('renders the panel title and design readouts', async () => {
    render(<SystemCore provider={provider} />);
    await act(async () => {});

    expect(screen.getByText('SYSTEM CORE')).toBeInTheDocument();
    expect(screen.getByText('HOST://LOCAL')).toBeInTheDocument();
    expect(screen.getByText('CORE MATRIX')).toBeInTheDocument();
    expect(screen.getByText('8 THREADS')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('11.2 / 16 GB')).toBeInTheDocument();
    expect(screen.getByText('63%')).toBeInTheDocument();
    expect(screen.getByText('python3')).toBeInTheDocument();
    expect(screen.getByText('chrome')).toBeInTheDocument();
    expect(screen.getByText('node')).toBeInTheDocument();
    expect(screen.getByText('3D 07:42')).toBeInTheDocument();
    expect(screen.getByText('78%')).toBeInTheDocument();

    const root = screen.getByTestId('system-core');
    expect(root).toHaveAttribute('data-source', 'mock');
    expect(root).toHaveAttribute('data-widget', 'system-core');
  });

  it('renders one labelled bar per core and two sparkline paths', async () => {
    const { container } = render(<SystemCore provider={provider} />);
    await act(async () => {});

    expect(container.querySelectorAll('.syscore__bar')).toHaveLength(8);
    expect(screen.getByText('C0')).toBeInTheDocument();
    expect(screen.getByText('C7')).toBeInTheDocument();
    expect(container.querySelectorAll('.syscore__spark-line')).toHaveLength(2);
  });
});
