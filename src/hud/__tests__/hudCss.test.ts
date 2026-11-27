// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../hud.css', import.meta.url), 'utf8');

function stripAtRule(source: string, atRule: string): string {
  let out = '';
  let index = 0;
  while (index < source.length) {
    const start = source.indexOf(atRule, index);
    if (start === -1) {
      out += source.slice(index);
      break;
    }
    out += source.slice(index, start);
    const open = source.indexOf('{', start);
    if (open === -1) break;
    let depth = 0;
    let end = open;
    for (; end < source.length; end += 1) {
      if (source[end] === '{') depth += 1;
      else if (source[end] === '}') {
        depth -= 1;
        if (depth === 0) {
          end += 1;
          break;
        }
      }
    }
    index = end;
  }
  return out;
}

const base = stripAtRule(stripAtRule(css, '@keyframes'), '@media');

describe('hud.css fail-safe baseline', () => {
  it('keeps the HUD visible without animation support', () => {
    expect(base).toContain('.hud__border');
    expect(base).toContain('.hud__body');
    expect(base).toMatch(/stroke:\s*#fff/);
    expect(base).toMatch(/fill:\s*#000/);
  });

  it('never hides content in base declarations', () => {
    expect(base).not.toMatch(/opacity\s*:\s*0(?![.\d])/);
    expect(base).not.toContain('clip-path');
    expect(base).not.toContain('stroke-dashoffset');
    expect(base).not.toContain('display: none');
    expect(base).not.toContain('visibility: hidden');
  });

  it('scopes entrance/exit choreography and reduced motion', () => {
    expect(css).toContain('@keyframes hud-trace');
    expect(css).toContain('@keyframes hud-shutter');
    expect(css).toContain('@keyframes hud-wire-draw');
    expect(css).toContain('@keyframes hud-wire-retract');
    expect(css).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain('animation: hud-root-fade 150ms');
  });
});
