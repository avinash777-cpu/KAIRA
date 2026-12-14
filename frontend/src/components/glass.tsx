import React from 'react';

/** Canonical glass panel class string (tokens live in src/index.css). */
export const PANEL = 'glass-panel';

export interface GlassPanelProps extends React.HTMLAttributes<HTMLElement> {
  as?: keyof JSX.IntrinsicElements;
  className?: string;
  children?: React.ReactNode;
}

/** Standard liquid-glass surface. Use this instead of hand-rolled panel classes. */
export function GlassPanel({ as = 'section', className = '', children, ...rest }: GlassPanelProps) {
  const Tag = as as React.ElementType;
  return (
    <Tag className={`${PANEL} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

/**
 * Installs one delegated pointer listener that drives the cursor-reactive
 * specular sheen on whichever `.glass-panel` is under the cursor.
 * Returns an unsubscribe function.
 */
export function installSpecularSheen(): () => void {
  let raf = 0;
  let target: HTMLElement | null = null;
  let px = 0;
  let py = 0;

  const apply = () => {
    raf = 0;
    if (!target) return;
    const rect = target.getBoundingClientRect();
    target.style.setProperty('--sheen-x', `${px - rect.left}px`);
    target.style.setProperty('--sheen-y', `${py - rect.top}px`);
  };

  const onMove = (e: PointerEvent) => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('.glass-panel, .panel') : null;
    if (el !== target) {
      if (target) {
        target.style.removeProperty('--sheen-x');
        target.style.removeProperty('--sheen-y');
      }
      target = el;
    }
    if (!target) return;
    px = e.clientX;
    py = e.clientY;
    if (!raf) raf = requestAnimationFrame(apply);
  };

  window.addEventListener('pointermove', onMove, { passive: true });
  return () => {
    window.removeEventListener('pointermove', onMove);
    if (raf) cancelAnimationFrame(raf);
  };
}
