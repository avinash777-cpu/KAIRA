import { describe, expect, it } from 'vitest';
import source from '../../core/StateEffects.tsx?raw';

// The particle globe must consist exclusively of independent luminous dots.
// The deactivation closing aperture used to draw two concentric rings around
// the nucleus. The outer ring and the deactivation timer are retired. The
// remaining central activation glow ring is also retired: it was the small
// temporary circle that appeared at the centre after activation finished.
// This guard pins the absence of all three in the component source.
describe('StateEffects deactivation aperture', () => {
  it('draws no outer activation glow ring', () => {
    expect(source).not.toMatch(/activationOuterGlow/);
    expect(source).not.toMatch(/ACTIVATE_OUTER_GLOW_ALPHA/);
  });

  it('runs no deactivation aperture timer', () => {
    expect(source).not.toMatch(/deactivateT/);
    expect(source).not.toMatch(/DEACTIVATE_DURATION/);
    expect(source).not.toMatch(/DEACTIVATE_GLOW_ALPHA/);
    expect(source).not.toMatch(/DEACTIVATE_OUTER_GLOW_ALPHA/);
  });

  it('draws no central activation glow ring', () => {
    expect(source).not.toMatch(/activationGlow/);
    expect(source).not.toMatch(/ACTIVATE_GLOW/);
  });
});
