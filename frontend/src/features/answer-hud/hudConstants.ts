export const HUD_WIDTH = 380;
export const HUD_HEIGHT = 240;
export const HUD_MIN_WIDTH = 300;
export const HUD_GAP = 24;
export const HUD_MARGIN = 12;

/** Width-only tunable: the box keeps its right edge and grows to the left. */
export const HUD_WIDTH_SCALE = 1.18;
export const HUD_MAX_VIEWPORT_WIDTH_RATIO = 0.38;
export const HUD_MAX_WIDTH = HUD_WIDTH * HUD_WIDTH_SCALE;

/** Corner tunable: 0 = flush to the app area's right and bottom edges. */
export const HUD_CORNER_OFFSET_PX = 0;

/**
 * Half of the outer frame stroke (1.25 viewBox units) plus antialias room.
 * The SVG frame overhangs the 380x240 box slightly; keeping this much space
 * lets the visible border touch the window edge without being clipped.
 */
export const HUD_FRAME_OVERHANG_PX = 1;

/**
 * AICore3D fits its outer ring (world radius 10.5) to 92% of the shorter
 * canvas edge (`AICore3D.tsx` FIT_RING_R / FIT_FRACTION). A ring radius r
 * therefore projects to r / 10.5 * 0.46 * min(coreWidth, coreHeight) px.
 */
export const CORE_FIT_RING_R = 10.5;
export const CORE_FIT_FRACTION = 0.92;
export const CORE_VISIBLE_RING_R = 10.5;
export const CORE_VISIBLE_RING_SCALE =
  (CORE_FIT_FRACTION / 2) * (CORE_VISIBLE_RING_R / CORE_FIT_RING_R);

export function hudMaxWidth(viewportWidth: number): number {
  return Math.min(HUD_MAX_WIDTH, Math.max(0, viewportWidth) * HUD_MAX_VIEWPORT_WIDTH_RATIO);
}

/** Optional reading aid; off by default so the standard answer visual is unchanged. */
export const HUD_HIGHLIGHT_SPOKEN_LINE = false;

export const ENTER_MS = 900;
export const EXIT_MS = 350;
export const REDUCED_MS = 150;

export const MAX_MESSAGES = 30;

/** Clearance between the messages region's bottom edge and the barcode top. */
export const HUD_MESSAGES_BARCODE_GAP_PX = 12;

export function hudDurations(reduced: boolean): { enter: number; exit: number } {
  return reduced
    ? { enter: REDUCED_MS, exit: REDUCED_MS }
    : { enter: ENTER_MS, exit: EXIT_MS };
}
