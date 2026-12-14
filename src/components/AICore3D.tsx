import { useEffect, useLayoutEffect, useRef, useMemo, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';

/** Lowers the canvas resolution when frames run long, and raises it again when they are fast. */
function AdaptiveResolution({ min, max }: { min: number; max: number }) {
  const setDpr = useThree((s) => s.setDpr);
  const st = useRef({ last: 0, avg: 16.7, dpr: max, hold: 0 }).current;
  useFrame(() => {
    const now = performance.now();
    if (st.last) st.avg += (Math.min(now - st.last, 100) - st.avg) * 0.08;
    st.last = now;
    if (now < st.hold) return;
    const next = st.avg > 24 ? Math.max(min, st.dpr - 0.1) : st.avg < 15.5 ? Math.min(max, st.dpr + 0.1) : st.dpr;
    if (next !== st.dpr) { st.dpr = next; setDpr(next); st.hold = now + 1500; }
  });
  return null;
}
import * as THREE from 'three';
import { AIState, PerformanceSettings } from '../core/types';
import { CoreStateController } from '../core/CoreStateController';
import { audioBus } from '../core/audio/audioBus';
import { coreEvents } from '../core/animation/eventBus';
import {
  PHASE_DURATIONS,
  nucleusFlareVisible,
  retainedInnerRingsPresence,
} from '../core/animation/phases';
import {
  buildGlobeResidents,
  dispHash,
  GLOBE_DOT_PX,
  globeDriftMatrix,
  globeOrbitDirection,
  globeVoiceWave,
  type GlobeResident,
  type GlobeVec3,
} from '../core/animation/globeResidents';
import {
  buildInnerFine,
  buildInnerIndex,
  buildInnerNodes,
  REACTOR_ICE,
  rsArc,
  rsLoop,
  rsNew,
  rsPush,
  type ReactorSeg,
} from '../core/animation/reactorGeometry';
import { StateEffects } from './StateEffects';
import { TaskEffects } from './TaskEffects';

export { CoreStateController };

// Part D — rebuilt core visual system: luminous white nucleus, concentric HUD
// rings with ticks + glass fragment tiles and field particles (300 dust + 30
// sparkles). Strict monochrome: every core material is white or neutral gray.
// Contracts kept from earlier passes: ring animation (speed/tilt/tint/audio),
// 0.92 fit, edge-fade mask, >=128-seg tori.

// ─── Palette + shared helpers ─────────────────────────────────────────────────
const ICE_BLUE = '#EDEDED';
const AMBER = '#B4B4B4';

const lerpColor = (a: [number, number, number], b: [number, number, number], t: number) =>
  [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] as [number, number, number];

const WHITE_SHIFT: [number, number, number] = [1, 1, 1];

function currentRingTint(c: CoreStateController): { rgb: [number, number, number]; strength: number } {
  const a = c.prevCfg();
  const b = c.cfg();
  const t = c._transitionT;
  const mixed = lerpColor(a.ringTint ?? WHITE_SHIFT, b.ringTint ?? WHITE_SHIFT, t);
  // Monochrome contract: keep the state tint's luminance shift, drop its hue.
  const lum = mixed[0] * 0.2126 + mixed[1] * 0.7152 + mixed[2] * 0.0722;
  return {
    rgb: [lum, lum, lum],
    strength: (a.ringTintStrength ?? 0) + ((b.ringTintStrength ?? 0) - (a.ringTintStrength ?? 0)) * t,
  };
}

function flag(c: CoreStateController, key: 'inwardPulses' | 'nodeMarkers'): boolean {
  return c.cfg()[key] === true;
}

// Rotation deltas are clamped so a hidden tab or reduced-motion demand frame
// never snaps the mechanism to a new pose.
const clampDt = (dt: number) => Math.min(dt, 1 / 30);

// ─── Part D — core visual constants ──────────────────────────────────────────
// Sizes are authored in CSS px for a 1512x830 window. The core zone min dim is
// ~778px there → PPU_REF ≈ 39.76 px per world unit (camera fit: FIT_FRACTION ·
// minDim / (2 · FIT_RING_R)). px() converts; because the camera auto-fits the
// zone, every world size scales with the zone on screen.
const PPU_REF = 39.76;
const px = (v: number) => v / PPU_REF;

const NSTAR_PX = 170;            // NucleusStar billboard size (px)
const NSTAR_A_IDLE = 0.55;
const NUCLEUS_RING_R = 0.9;      // nucleus pulse ring radius (world units)
const NUCLEUS_RING_A = 0.30;
const NUCLEUS_RING_PERIOD = 3.2; // idle pulse period (s)
const NUCLEUS_CORE_R = 2.0;      // core radial falloff ends here (scene units)
const NUCLEUS_CORE_PEAK = 1.2;   // max core alpha
// Activation / listening growth: the nucleus is a calm, concentrated light
// source inside the particle globe, not the dominant element. Scale only —
// approved base geometry is untouched. The listening peak stays below the
// idle peak so the enlarged core keeps a defined edge instead of clipping to
// a flat white disk. The falloff is steeper than the idle core, so the
// nucleus reads as one concentrated white source with the same crisp
// character as the dots around it — not as a soft blob.
const NUCLEUS_LISTEN_SCALE = 1.42;
const NUCLEUS_LISTEN_PEAK = 0.72;
const NUCLEUS_LISTEN_FALLOFF = 4.0;   // core falloff exponent while dispersed
const NUCLEUS_HALO_SIZE = 1.06;  // soft-light quad, tight around the core
const NUCLEUS_HALO_PEAK = 0.11;
const NUCLEUS_HALO_IDLE = 0.10;

// ArcReactor — flat line-art reactor at the nucleus (Sub-step 2).
const REACTOR_KEEP_R = 3.2;      // pre-existing rings below this radius are removed
const REACTOR_COIL_N = 10;
const REACTOR_COIL_R1 = 1.5;
const REACTOR_COIL_R2 = 2.3;
const REACTOR_COIL_A = 0.9;
const REACTOR_GEAR_TEETH = 36;
const REACTOR_GEAR_R = 2.65;
const REACTOR_GEAR_DEPTH = 0.12;
const REACTOR_GEAR_INNER_R = 2.45;
const REACTOR_GEAR_DOTS = 12;
const REACTOR_GEAR_A = 0.90;
const REACTOR_IRIS_R1 = 1.2;
const REACTOR_IRIS_R2 = 1.45;
const REACTOR_IRIS_DEFAULT = 0.45; // uIris in [0,1] × 22.5°
const REACTOR_IRIS_A = 0.92;
const REACTOR_DASH_R = 3.0;
const REACTOR_DASH_N = 90;
const REACTOR_DASH_A = 0.95;
const REACTOR_CHECK_R = 1.05;
const REACTOR_CHECK_N = 24;
const REACTOR_CHECK_A = 0.76;
const REACTOR_FINE_A = 0.86;
const REACTOR_INDEX_A = 0.8;
const REACTOR_NODES_A = 0.74;
const REACTOR_DOTS_A = 0.95;

// Inner detailing: fine mechanical layers riding on the untouched reactor
// rings. All radii stay inside RING_RADII[7] (the first dissolving layer) so
// nothing collides with the dispersed particle globe.
const INNER_FINE_SPEED = 1.4;
const INNER_INDEX_SPEED = -1.0;

// Face-on ring stack (Step 2b / A2) — one radial grid shared by every ring.
// Gaps grow smoothly (arithmetic progression 0.22 → 0.86) so the outer half
// stays populated: no sparse band around r 4.5–7.5, no clumps inside.
const RING_GRID_COUNT = 16;
const RING_GAP0 = 0.22;
const RING_GAP_STEP = (8.1 - (RING_GRID_COUNT - 1) * RING_GAP0) / ((RING_GRID_COUNT - 1) * (RING_GRID_COUNT - 2) / 2);
const RING_RADII: number[] = (() => {
  const out = [0.9];
  for (let k = 1; k < RING_GRID_COUNT; k++) out.push(+(out[k - 1] + RING_GAP0 + (k - 1) * RING_GAP_STEP).toFixed(4));
  return out;
})();
const HUD_RING_COUNT = 9;         // styled HUD rings spread over RING_RADII
const HUD_SLOTS: number[] = Array.from({ length: HUD_RING_COUNT }, (_, i) =>
  Math.round((i * (RING_GRID_COUNT - 1)) / (HUD_RING_COUNT - 1)));
const CONTRACT_SLOTS: number[] = RING_RADII.map((_, k) => k).filter((k) => !HUD_SLOTS.includes(k));

// Even stroke, three tiers only: inner 1px, outer 1.5px, and every fourth ring
// is a key ring at 2.5px with bright round ends. Same alpha rule per tier.
const RING_STROKE_INNER = 1;      // px (r < 3; the 3..6 mid range keeps 1px)
const RING_STROKE_OUTER = 1.5;    // px (r > 6)
const RING_STROKE_KEY = 2.5;      // px, every fourth ring
const RING_A_INNER = 0.90;
const RING_A_MID = 0.70;
const RING_A_OUTER = 0.52;
const ringKey = (slot: number) => slot % 4 === 0;
const ringStrokePx = (r: number, key: boolean) =>
  (key ? RING_STROKE_KEY : r > 6 ? RING_STROKE_OUTER : RING_STROKE_INNER);
const ringAlpha = (r: number) => (r < 3 ? RING_A_INNER : r > 6 ? RING_A_OUTER : RING_A_MID);
// speed = ±(2 + 10·r/9) deg/s, sign alternating per ring neighbour (slot parity)
const ringSpeedRad = (r: number, slot: number) =>
  (slot % 2 ? -1 : 1) * (2 + 10 * (r / 9)) * (Math.PI / 180);
// every ring is exactly face-on
const ringWobble = (_slot: number, _axis: number) => 0;
// dev-only probe label: rings tagged with this are measured by __coreCheck
const ringTag = (label: string, r: number) => ({ coreRing: { label, r } });

const HUD_Z_INNER = 0.3;          // z offset of the innermost ring (parallax)
const HUD_Z_OUTER = -0.6;         // z offset of the outermost ring
const HUD_TICKS_FINE = 110;       // style 1 tick ring (FPS pass: 150→110)
const HUD_TICKS_DENSE = 150;      // style 6 tick ring (FPS pass: 220→150)
const HUD_SEG_COUNT = 8;          // style 2 segmented arcs
const HUD_DASH_COUNT = 60;        // style 3 dashes
const HUD_TILES_A = 6;            // style 4 thin tangential plates (FPS pass: 8→6)
const HUD_TILES_B = 8;            // style 7 plates on the mid ring (FPS pass: 10→8)
const HUD_TILE_FILL = 0.11;       // glass plate fill alpha
const HUD_TILE_EDGE_A = 0.79;     // 1px bright edge alpha
const HUD_ARCS_12 = 12;           // style 8 arcs
const HUD_AMBER_FRAC = 0.10;      // style 9 amber portion of circumference

// A2 — thin tangential glass plates (tiles + fragments): radial thickness 0.12
// world units, tangential length 0.5–0.9 (fixed per ring), tangent-aligned.
const PLATE_THICK = 0.12;
const plateLen = (r: number) => +Math.max(0.5, Math.min(0.9, 0.34 + 0.062 * r)).toFixed(3);

// Mechanized key arcs — each broad arc is split into equal mechanical sections
// with rails, end plates, index teeth and dowels. Kept clear of the label notch.
const KEY_ARCS: { r: number; deg: number; start: number; sections: number }[] = [
  { r: RING_RADII[8], deg: 90, start: Math.PI / 3, sections: 6 },
  { r: RING_RADII[12], deg: 56, start: Math.PI, sections: 5 },
];

// A2 — label notch: every ring with r ≥ 6 opens 60° at the bottom (240°–300°)
// so nothing runs behind the state label; the ring arc covers 300° → 600°.
const LABEL_GAP_A0 = (Math.PI * 4) / 3;   // 240°
const LABEL_GAP_A1 = (Math.PI * 5) / 3;   // 300°
const LABEL_ARC_START = LABEL_GAP_A1;
const LABEL_ARC_LEN = Math.PI * 2 - (LABEL_GAP_A1 - LABEL_GAP_A0);
const labelGap = (r: number) => r >= 6 && r <= 9.2;
const inLabelGap = (a: number) => {
  const d = ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return d > LABEL_GAP_A0 && d < LABEL_GAP_A1;
};

// Step 2b stage B — extra face-on rings in the grid gaps + dial details.
const INNER_RING_RADII = [0.5, 0.625, 0.75];        // small inner rings, fine ticks
const INNER_TICKS = 40;           // (FPS pass: 56→40)
const MID_RING_RADII = [1.54, 2.26, 3.67, 4.84, 6.2]; // sit between RING_RADII slots
// Middle-band rebuild: six LineSegments designs M1..M6 on the six innermost
// ring groups with 3.2 <= r < 6.4. Exact radii kept (even spacing); the tile
// ring at 5.8342 and the 6.2 ring above the set stay untouched.
const M_RING_RADII = [RING_RADII[7], MID_RING_RADII[2], RING_RADII[8], RING_RADII[9], MID_RING_RADII[3], RING_RADII[10]];
const isMRing = (r: number) => M_RING_RADII.some((m) => Math.abs(m - r) < 0.001);
const M_RING_SPEED_DEG = [3, -4, 6, -2.5, 2, -3];
const M_RING_ALPHA = [0.78, 0.75, 0.77, 0.74, 0.73, 0.73];
const M_ICE = '#DCDCDC';
const M1_BRIDGES = 60;
const M2_ARCS = 12;
const M3_CHEVRONS = 36;
const M4_TICKS = 180;
const M5_BRACKETS = 8;
const M6_DOTS = 120;
const M6_PULSE_DEG = 40;          // travelling pulse speed
const M6_TRAIL_DEG = 26;          // short trail behind the pulse
const M_GLOW_GAIN = 0.36;         // wave-pass opacity brightening
const M_GLOW_W = 0.35;            // wave gaussian width (world units)
const MID_ARC_SEGS = 6;                             // segmented arcs per mid ring
const OUTER_RING_RADII = [9.5, 10.0, 10.5];         // dash rings just past the grid
const OUTER_DASH_COUNT = 48;
const SCALE_TICKS = 120;                            // outer-edge dial ticks
const HUD_FRAG_COUNT = 18;        // free glass fragments (9 per outermost ring)
const HUD_TUNNEL_COUNT = 6;       // faint tunnel rings behind the stack
const HUD_TUNNEL_Z_MAX = -1;
const HUD_TUNNEL_Z_MIN = -4;
const HUD_TUNNEL_A_MIN = 0.12;
const HUD_TUNNEL_A_MAX = 0.22;

// ─── Hex shield (face-on, outline-only dome) ────────────────────────────────
const SHIELD_R = 8.3;
const SHIELD_Z = HUD_Z_INNER - 0.06;
const SHIELD_DENSITY = 9.0;
const SHIELD_LINE_PX = 0.7;
const SHIELD_DOME = 0.85;
const SHIELD_SPIN = 0.015;
const SHIELD_WAVE_W = 0.07;
// Both shields draw below every other core layer (dust field is -1, the
// outermost complexity stack is 0, reactor 5+, rings/tiles/arcs 10-23).
const SHIELD_RO = -2;
const SHIELD_FROZEN_T = 2.4; // reduced motion: frozen wave phase
const SHIELD_STATES = {
  idle: { base: 0.24, wave: 0.9, period: 4.6, flicker: 0.0 },
  listening: { base: 0.24, wave: 1.0, period: 2.4, flicker: 0.02 },
} as const;
// Every concentric ring group radius >= 3.2 (main grid, mid/outer extras,
// depth tunnels), ascending, neighbours closer than 0.15 merged. The hex
// shield fades in between ring3 and ring4 — no lines inside ring3.
const SHIELD_RING_RADII: number[] = (() => {
  const raw = [
    ...RING_RADII,
    ...MID_RING_RADII,
    ...OUTER_RING_RADII,
    ...Array.from({ length: HUD_TUNNEL_COUNT }, (_, i) => 7.4 - (i / (HUD_TUNNEL_COUNT - 1)) * 5.4),
  ].filter((r) => r >= REACTOR_KEEP_R).sort((a, b) => a - b);
  const out: number[] = [];
  for (const r of raw) if (!out.length || r - out[out.length - 1] > 0.15) out.push(r);
  return out;
})();
const SHIELD_INNER_R0 = SHIELD_RING_RADII[2] / SHIELD_R; // ring3
const SHIELD_INNER_R1 = SHIELD_RING_RADII[3] / SHIELD_R; // ring4
const SHIELD_NESTED = 0.55;      // nested cell outline, fraction of the cell
const SHIELD_NESTED_A = 0.25;    // nested alpha, fraction of the cell line alpha
const SHIELD_NESTED_HASH = 0.55; // ~45 percent of cells carry a nested outline
const SHIELD_LIT_HASH = 0.86;    // edge is lit above this hash
const SHIELD_LIT_A = 0.25;       // lit-edge gain
const SHIELD_PULSE_A = 0.6;      // circuit pulse gain
// layer B — large cells behind layer A, opposite spin, no wave/flicker
const SHIELD_B_RO = -3;
const SHIELD_B_DENSITY = 3.6;
const SHIELD_B_LINE_PX = 0.7;
const SHIELD_B_SPIN = -0.011;
const SHIELD_B_DOME = 0.55;
const SHIELD_B_BASE = 0.18;

// ─── Step 2c — outer complexity ───────────────────────────────────────────────
// Thin lines, dots and plates only (no fills, no glow planes), additive,
// depthWrite false, renderOrder OUTER_RO = 0 so everything new draws behind the
// nucleus and the 3 KeyArcs. Numbers are reference px / world units.
const OUTER_RO = 0;                              // renderOrder for every new element
const OUTER_DEG = Math.PI / 180;
const OUTER_ZK = 0.1;                            // stack z ramp, same as HUD/extra rings
const outerZ = (r: number) => HUD_Z_INNER - OUTER_ZK * r;

// side arcs: 4 face-on partial rings, only within ±35° of the horizontal axis
const OUTER_SIDE_RADII = [10.2, 11.4, 12.6, 13.6];
const OUTER_SIDE_ALPHAS = [0.53, 0.44, 0.34, 0.24];
// deg/s, alternating direction (the solid pattern is rotation-invariant)
const OUTER_SIDE_SPEED_DEG = [2.0, -2.2, 2.4, -2.6];
const OUTER_SIDE_WINDOW_DEG = 35;                // ±35° around 0° and 180°
const OUTER_SIDE_FADE_FRAC = 0.30;               // alpha reaches 0 over the last 30% at each end
const OUTER_SIDE_STROKE_PX = 1;
const OUTER_SIDE_EDGE_PX = 40;                   // arcs stay ≥40 px inside the left/right zone edge
const OUTER_SIDE_DASH_DOT_DEG = 3.6;             // dash + dot motif period (group 1)
const OUTER_SIDE_DASH_LEN_DEG = 1.6;             // dash length inside the motif
const OUTER_SIDE_DOT_PX = 1.8;                   // round dot diameter
const OUTER_SIDE_TICK_DEG = 1.2;                 // one tick per 1.2° (group 2)
const OUTER_SIDE_TICK_LONG_EVERY = 10;           // every 10th tick is longer
const OUTER_SIDE_TICK_PX = 4;                    // short tick length
const OUTER_SIDE_TICK_LONG_PX = 8;
const OUTER_SIDE_TICK_W_PX = 1;
const OUTER_SIDE_SLOT_DEG = 3.6;                 // dash slot pitch (group 3)
const OUTER_SIDE_SLOT_DASH_DEG = 1.4;            // white dash length inside its slot
const OUTER_SIDE_SLOT_AMBER_EVERY = 10;          // 1 amber slot per 10 (~10% amber, ~2 per window)
const OUTER_SIDE_SLOT_AMBER_DEG = 3.6;           // amber segment fills its whole slot

// full-circle outer layers (kept only as large as the clearance rule allows)
const OUTER_DOT_R = 9.7;                         // dotted ring
const OUTER_DOT_COUNT = 200;                     // dots around the full circle (notch removed)
const OUTER_DOT_PX = 1.5;
const OUTER_DOT_ALPHA = 0.56;
const OUTER_DIAL_R = 9.95;                       // fine dial ring
const OUTER_DIAL_TICKS = 240;                    // every 10th longer (notch removed)
const OUTER_DIAL_LONG_EVERY = 10;
const OUTER_DIAL_ALPHA = 0.45;
const OUTER_FC_CLEAR_PX = 12;                    // min clearance of full-circle layers to top/bottom
const OUTER_MAX_RING_RESIZE = 0.04;              // existing rings must not shrink >4% (never resized)

// satellites: 8 bright points with short comet trails on 4 outer rings
const OUTER_SAT_COUNT = 8;
const OUTER_SAT_PX = 3;
const OUTER_SAT_TRAIL_PX = 12;
const OUTER_SAT_W_PX = 1.4;
const OUTER_SAT_ALPHA = 0.9;
const OUTER_SAT_AMBER_IDX = 6;                   // exactly one amber satellite
const OUTER_SAT_SPEED_DEG = [6.5, -8, 10, -12.5, 15, -17.5, 20, -22];
// 2 per ring on 4 outer rings, all with ≥12 px top/bottom zone clearance
const OUTER_SAT_RADII = [9, 9.5, 9.7, 10, 9, 9.5, 9.7, 10];
const OUTER_SAT_PHASE = [0.45, 2.1, 4.2, 5.5, 1.25, 3.4, 0.9, 2.85];
const OUTER_SAT_NOTCH_FADE_DEG = 10;             // fade band on both sides of the label notch

// OUTER2 — second outer layer: every ring group with 6.4 <= r < 8.8 is
// rebuilt as one of five mechanical line-art designs (O1..O5). The old plain
// thin rings (6.941 / 7.733 / 8.57) and the 7.4 depth-tunnel ring are folded
// into this layer; radii 6.557 / 7.326 / 8.14 are kept.
const OUTER2_RADII: number[] = [
  RING_RADII[12],
  (RING_RADII[12] + RING_RADII[13]) / 2,
  RING_RADII[13],
  (RING_RADII[13] + RING_RADII[14]) / 2,
  RING_RADII[14],
];
const isOuter2Radius = (r: number) => r >= 6.4 && r < 8.8;
// neighbours rotate in opposite directions, 1.5-6 deg/s (signs kept from the
// ring they replace: O1 +, O3 -, O5 +)
const OUTER2_SPEED_DEG = [2.2, -3.2, 4.4, -5.2, 6.0];
// static line alphas — lighter than the pre-redesign layer to keep precision
const OUTER2_ALPHA = [0.90, 0.86, 0.92, 0.84, 0.90];
const OUTER2_GLOW_GAIN = 0.34;
const OUTER2_GLOW_W = 0.35;
const OUTER2_STRUT_COUNT = 8;
const OUTER2_STRUT_DEG = 0.6;
const OUTER2_DIM_COUNT = 4;
const OUTER2_DIM_SPEED_DEG = -1;
const OUTER2_DIM_R = (RING_RADII[13] + (RING_RADII[13] + RING_RADII[14]) / 2) / 2;
const OUTER2_DIM_START_DEG = [30, 120, 210, 300];
const OUTER2_DIM_SPAN_DEG = [20, 20, 20, 20];
const OUTER2_SLIDER_SPEED_DEG = [7, -5.5, 9, -4.5, 11, -8];

// Shield ring knockout: every concentric ring group at r >= ring3 (reactor
// excluded), normalised by SHIELD_R, sorted, at most 16. Includes the main
// grid, middle rings, outer extras, depth tunnels and the OUTER2 stack.
const SHIELD_KNOCK_W = 0.010;
const SHIELD_KNOCK_RADII: number[] = (() => {
  const raw = [
    ...RING_RADII.filter((r) => !isOuter2Radius(r)),
    ...MID_RING_RADII,
    ...OUTER_RING_RADII,
    ...OUTER2_RADII,
    ...Array.from({ length: HUD_TUNNEL_COUNT }, (_, i) => 7.4 - (i / (HUD_TUNNEL_COUNT - 1)) * 5.4)
      .filter((r) => !isOuter2Radius(r)),
  ].filter((r) => r >= SHIELD_RING_RADII[2]).sort((a, b) => a - b);
  const out: number[] = [];
  for (const r of raw) if (!out.length || r - out[out.length - 1] > 0.06) out.push(r);
  return out.slice(0, 16).map((r) => r / SHIELD_R);
})();

// ─── M5.2 — ring dissolution / listening dust field ─────────────────────────
// Every ring layer with a home radius >= ~3.4 breaks into a dense band of
// extremely small luminous particles while activating. The innermost layer
// detaches first and the cascade travels outward; each ring group is frozen
// and hidden once its particle layer has spawned. Each particle is a single
// soft instanced dot (no miniature nuclei, orbital ribbons or electrons), and
// travels radially past the live camera frustum. A deterministic subset stays
// in view and drifts around the enlarged nucleus in the listening phase. The
// same trajectory runs backwards on reconstruction; homes are exact ring poses.
// No React state, no per-frame allocation, deterministic (no random) motion.
const DISP_STAGGER = 0.62;          // global value spent on the per-layer cascade
const DISP_SPAN = 1 - DISP_STAGGER;
const DISP_RING_HIDE_P = 0.05;      // ring art hands over to its particle layer here
const DISP_DETAIL_FADE = 0.12;      // decorative overlays dissolve before this value
const DISP_AMBIENT_FADE = 0.5;      // background fields dissolve over this value
const DISP_ESCAPE_MARGIN = 1.6;     // world units past the viewport edge
const DISP_ESCAPE_PAD = 0.12;       // extra per-layer travel (staggered depth)
const DISP_ESCAPE_FADE = 0.86;      // fade the last stretch so exit never pops
const DISP_PARTICLE_PX = 8.0;       // base dot diameter in screen pixels (~1.4x)
// Ring pitch when the layer detaches. Tightened from 9px only enough for the
// 17 layers to carry the 3200-resident maximum-density globe as real instance
// slots (the table below sums to 3201), so no resident is dropped or doubled.
const DISP_PARTICLE_SPACING_PX = 8.84;
// Listening composition: a deterministic subset of every layer settles onto
// the spherical protective grid around the enlarged nucleus instead of escaping.
// The resident total and its uniform Fibonacci distribution live in
// core/animation/globeResidents.
const DISP_AUDIO_FLOOR = 0.03;      // ignore mic noise below this RMS
const DISP_AUDIO_ATTACK = 7;        // smoothing rate while the voice rises
const DISP_AUDIO_RELEASE = 2.2;     // slower settle when the voice stops
const DISP_AUDIO_BRIGHT_GAIN = 0.34; // resident brightness gain at full input
const DISP_AUDIO_BRIGHT_BASE = 0.07; // faint overall lift while the mic is live
// Scaled with the brighter globe dot band (1.39 × max depth shade 1.10 =
// 1.529): the brightest silent dot stays just under the cap, so the voice lift
// remains readable before the cap turns it into a point that never blooms.
const DISP_AUDIO_BRIGHT_MAX = 1.53;   // cap: hot dots stay points, never blobs
const DISP_AUDIO_SIZE_GAIN = 0.08;  // restrained size lift at full input
const DISP_AUDIO_DISPLACE = 0.14;  // world-unit push along each particle's radius
const DISP_AUDIO_SNAP = 0.0015;     // snap smoothed audio to exactly zero when silent
// Voice-reactive layer — the microphone only ever modulates the baseline
// orbital clock, it never decides whether a particle moves.
const DISP_AUDIO_SPEED_GAIN = 0.35; // orbital clock speed-up at full input
const DISP_RECON_DUR = 1.5;         // listening -> processing
const DISP_IDLE_DUR = 1.6;          // deactivation -> idle
const DISP_FALLBACK_DUR = 0.9;      // any other exit from an active phase
const DISP_DIRECT_DUR = 1.2;        // listening entered directly from idle
const DISP_Z_LIFT = 0.02;

// Spherical protective grid: every resident settles onto a shared globe shell
// surrounding the enlarged nucleus instead of independent orbital lanes.
const DISP_GLOBE_R = 6.4;           // globe shell radius (world units)
const DISP_GLOBE_PERSPECTIVE = 0.6; // perspective softening exponent
const DISP_GLOBE_MIN_SCALE = 0.78;  // far-side size clamp
const DISP_GLOBE_MAX_SCALE = 1.30;  // near-side size clamp

// One owner writes all fields in DispersionDriver; every consumer reads them.
// `time` is the baseline orbital clock: it advances on its own, every frame,
// whether the microphone is live or silent. The voice layer only scales its
// rate, so the globe can never be frozen by the audio signal.
type DispRef = { current: number; audio: number; time: number };

interface DispLayerDef {
  r: number; count: number; z: number; alpha: number; phase: number;
}

const DISP_LAYERS: DispLayerDef[] = (() => {
  const radii = [
    RING_RADII[7],        // M1 ladder
    MID_RING_RADII[2],    // M2 segments
    RING_RADII[8],        // M3 + inner key arc
    RING_RADII[9],        // M4
    MID_RING_RADII[3],    // M5
    RING_RADII[10],       // M6
    RING_RADII[11],       // HUD tile ring
    MID_RING_RADII[4],    // extra segmented ring
    ...OUTER2_RADII,      // O1..O5
    RING_RADII[15],       // HUD double ring
    ...OUTER_RING_RADII,  // outer dash / dial stack
  ];
  return radii.map((r, k) => ({
    r,
    // ~8.84px pitch at the reference camera: the ring dissolves into a dense
    // band of specks instead of a handful of large units.
    count: Math.max(24, Math.round((Math.PI * 2 * r * PPU_REF) / DISP_PARTICLE_SPACING_PX)),
    z: HUD_Z_INNER - 0.1 * r, // same z ramp as HUD/Middle/Outer2
    // Slightly stronger opacity than before: the dots carry their own light
    // instead of relying on a wide bloom halo around them.
    alpha: Math.max(0.68, 0.8 - k * 0.008),
    phase: (k * 0.41) % (Math.PI * 2),
  }));
})();
const DISP_LAYER_COUNT = DISP_LAYERS.length;

const dispLayerIndex = (r: number): number =>
  DISP_LAYERS.findIndex((l) => Math.abs(l.r - r) < 0.002);

// Retained dots keep the listening field alive. Every resident starts on an
// exact ring position, then blends onto the shared spherical protective grid
// as its layer disperses. On the grid each resident follows its own small
// orbital circle (deterministic orientation, speed and start phase), so the
// globe moves continuously and never freezes. The resident set is composed in
// core/animation/globeResidents: the total is an exact target, the directions
// come from one Fibonacci sphere, so the shell is filled uniformly with no
// gaps, sparse bands or clustering.
const DISP_RESIDENTS: GlobeResident[][] = buildGlobeResidents(
  DISP_LAYERS.map((def) => ({ count: def.count, phase: def.phase })),
);

function dispSmooth(x: number): number {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

// Innermost particle layer deploys first and the cascade travels outward;
// every escaping dot only ever moves outward, and by value = 1 all of them
// are beyond the camera frustum.
function dispLayerProgress(value: number, layer: number): number {
  if (layer < 0 || DISP_LAYER_COUNT < 2) return 0;
  const delay = (layer / (DISP_LAYER_COUNT - 1)) * DISP_STAGGER;
  return dispSmooth((value - delay) / DISP_SPAN);
}

function dispDetailFade(value: number): number {
  return 1 - dispSmooth(value / DISP_DETAIL_FADE);
}

function dispAmbientFade(value: number): number {
  return 1 - dispSmooth(value / DISP_AMBIENT_FADE);
}

// One shared 1x1 quad. The fragment shader turns it into a soft round speck;
// per-instance scale sets its screen size and instanceColor its brightness.
function buildParticleGeometry(): THREE.BufferGeometry {
  return new THREE.PlaneGeometry(1, 1);
}

// One InstancedMesh per ring layer. Particle homes sit at the exact ring pitch
// (p = 0); each dot is then nudged tangentially and carried outward until it is
// beyond the live camera frustum (p = 1). Escape distance is measured against
// the camera every frame, so specks genuinely leave the viewport instead of
// forming another visible shell. A deterministic resident subset instead
// blends onto the spherical grid around the nucleus, where every dot follows
// its own small orbital circle — the globe moves continuously whether the
// microphone is live or silent.
function ParticleLayer({ def, layer, dispRef, geo, reduced }: {
  def: DispLayerDef; layer: number; dispRef: DispRef; geo: THREE.BufferGeometry;
  reduced: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const prevP = useRef(-1);
  const fullEscaped = useRef(false);
  const prevAudio = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const dotColor = useMemo(() => new THREE.Color(), []);
  const orbit = useMemo<GlobeVec3>(() => ({ x: 0, y: 0, z: 0 }), []);
  const drift = useMemo(() => new Float32Array(9), []);
  const { camera, size } = useThree();
  const residents = DISP_RESIDENTS[layer];
  const residentN = residents.length;
  const residentSlots = useMemo(() => {
    const slots = new Uint8Array(def.count);
    for (let i = 0; i < residentN; i++) slots[residents[i].slot] = 1;
    return slots;
  }, [def.count, residents, residentN]);
  // Exact ring homes are static, so their cosine/sine pair is resolved once
  // instead of twice per resident per frame.
  const homePos = useMemo(() => {
    const xy = new Float32Array(residentN * 2);
    for (let i = 0; i < residentN; i++) {
      const a = residents[i].homeAng;
      xy[i * 2] = Math.cos(a) * def.r;
      xy[i * 2 + 1] = Math.sin(a) * def.r;
    }
    return xy;
  }, [residents, residentN, def.r]);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vTint;
      void main() {
        vUv = uv;
        vTint = vec3(1.0);
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #endif
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vTint;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        if (d > 1.0) discard;
        // Crisp core with a thin rim. The hard inner edge keeps every dot a
        // defined point of light; the narrow rim only antialiases it, so no
        // dot smears into a soft glowing blob.
        float core = 1.0 - smoothstep(0.46, 0.66, d);
        float rim = 1.0 - smoothstep(0.66, 1.0, d);
        float a = core * 0.94 + rim * 0.22;
        gl_FragColor = vec4(vTint, uOpacity * a);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }), []);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    for (let i = 0; i < def.count; i++) {
      dotColor.setScalar(0.65 + 0.5 * dispHash(i * 3.17 + layer * 9.4));
      m.setColorAt(i, dotColor);
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    // The orbital baseline rewrites matrices (and the drifting depth shade
    // rewrites colors) every visible frame, so both buffers are dynamic.
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (m.instanceColor) m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    // Ensure the shader is compiled with USE_INSTANCING_COLOR on first draw.
    mat.needsUpdate = true;
  }, [def.count, layer, dotColor, mat]);

  useFrame(() => {
    const p = dispLayerProgress(dispRef.current, layer);
    const alive = p > 0.0005;
    const fadeIn = Math.min(1, p / DISP_RING_HIDE_P);
    // Baseline orbital clock: advanced by the DispersionDriver every frame,
    // with or without microphone input. The voice layer only scales its rate.
    const t = dispRef.time;
    // DispersionDriver owns the single smoothed mic value; every layer reads
    // the same frame snapshot instead of smoothing independently.
    const audio = reduced ? 0 : dispRef.audio;
    mat.uniforms.uOpacity.value = alive ? def.alpha * fadeIn : 0;
    if (mesh.current) mesh.current.visible = alive;
    if (!alive || !mesh.current) return;

    const pChanged = Math.abs(p - prevP.current) >= 0.0002;
    const audioWasActive = prevAudio.current > 0;
    // Baseline movement never stops, so the resident set is rewritten every
    // frame. Reduced motion freezes it and only re-writes on a state change.
    const baselineMoving = !reduced;
    const residentsMoving = baselineMoving || pChanged || audio > 0 || (audio === 0 && audioWasActive);
    if (!pChanged && !residentsMoving) return;
    if (pChanged) prevP.current = p;
    prevAudio.current = audio;

    const cam = camera as THREE.PerspectiveCamera;
    const z = def.z + DISP_Z_LIFT * p;
    const camDist = Math.max(0.1, cam.position.z - z);
    const halfH = Math.tan((cam.fov * Math.PI) / 360) * camDist;
    const halfW = halfH * (cam.aspect || 1);
    // Corner distance, not the larger half-extent, so even diagonal specks
    // leave the rectangular frustum at every viewport aspect.
    const escapeR = Math.hypot(halfW, halfH) + DISP_ESCAPE_MARGIN + layer * DISP_ESCAPE_PAD;
    // Keep the dot readable on phones and 4K alike (screen-space size).
    const ppu = size.height / Math.max(0.001, halfH * 2);
    const baseScale = (0.75 + 0.25 * Math.min(1, p / DISP_RING_HIDE_P))
      * (DISP_PARTICLE_PX / Math.max(0.001, ppu));
    // Globe dots tighten from the ring-band speck to the crisp globe size as
    // they settle on the shell, so the handoff from ring to globe never pops.
    const globeMix = dispSmooth(Math.min(1, p / 0.35));
    const globeScale = (0.75 + 0.25 * Math.min(1, p / DISP_RING_HIDE_P))
      * ((DISP_PARTICLE_PX + (GLOBE_DOT_PX - DISP_PARTICLE_PX) * globeMix)
        / Math.max(0.001, ppu));

    if (pChanged) {
      if (p < 0.999) fullEscaped.current = false;
      if (!fullEscaped.current || p >= 0.999) {
        for (let i = 0; i < def.count; i++) {
          if (residentSlots[i]) continue;
          const h = dispHash(i * 1.71 + layer * 5.3);
          // Slight per-dot start delay keeps the band from peeling off in
          // lockstep; it reads as a loose, granular dissolve.
          const delay = 0.10 * dispHash(i * 2.03 + layer * 3.7);
          const pp = Math.min(1, Math.max(0, (p - delay) / (1 - delay)));
          const fade = pp > DISP_ESCAPE_FADE
            ? 1 - dispSmooth((pp - DISP_ESCAPE_FADE) / (1 - DISP_ESCAPE_FADE))
            : 1;
          const homeAng = def.phase + (i / def.count) * Math.PI * 2;
          const ang = homeAng + pp * (0.18 + 0.35 * h);
          const radius = def.r + (escapeR + h * 1.4 - def.r) * pp;
          dummy.position.set(
            Math.cos(ang) * radius,
            Math.sin(ang) * radius,
            z + (h - 0.5) * 1.6 * pp,
          );
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(baseScale * (0.55 + 0.9 * h) * fade);
          dummy.updateMatrix();
          mesh.current.setMatrixAt(i, dummy.matrix);
        }
        if (p >= 0.999) fullEscaped.current = true;
      }
    }

    if (pChanged || residentsMoving) {
      // Rigid drift of the whole field — it keeps the shell uniformly filled.
      globeDriftMatrix(t, drift);
      const m0 = drift[0], m1 = drift[1], m2 = drift[2];
      const m3 = drift[3], m4 = drift[4], m5 = drift[5];
      const m6 = drift[6], m7 = drift[7], m8 = drift[8];
      const camZ = cam.position.z;
      dummy.rotation.set(0, 0, 0);
      for (let i = 0; i < residentN; i++) {
        const r = residents[i];
        // ── Baseline layer ────────────────────────────────────────────────
        // The resident's own small orbital circle on the globe shell. It is a
        // pure function of the clock, so it runs identically whether the
        // microphone is live or silent and can never be frozen.
        globeOrbitDirection(r, t, audio, orbit);
        const ux = m0 * orbit.x + m1 * orbit.y + m2 * orbit.z;
        const uy = m3 * orbit.x + m4 * orbit.y + m5 * orbit.z;
        const uz = m6 * orbit.x + m7 * orbit.y + m8 * orbit.z;

        // ── Voice-reactive layer ──────────────────────────────────────────
        // Coherent travelling brightness bands across the moving globe: only
        // fired while the mic is live; computed from the live direction + the
        // clock so particles in the same band brighten and displace together.
        const band = audio > 0 ? globeVoiceWave(ux, uy, uz, t) : 0;
        // Small outward push along each particle's own radius; it decays back
        // to zero with the smoothed mic value and never resets a position.
        const push = audio * DISP_AUDIO_DISPLACE * band;
        const gx = ux * (DISP_GLOBE_R + push);
        const gy = uy * (DISP_GLOBE_R + push);
        const gz = uz * (DISP_GLOBE_R + push);

        // Start on the exact ring pose, then ease onto the globe as the layer
        // disperses. The blend keeps reconstruction continuous at p = 0.
        const homeX = homePos[i * 2];
        const homeY = homePos[i * 2 + 1];
        const x = homeX + (gx - homeX) * p;
        const y = homeY + (gy - homeY) * p;
        const z = def.z * (1 - p) + gz * p;
        dummy.position.set(x, y, z);

        // Perspective depth: nearer particles read larger, far-side particles
        // smaller, so the globe reads as a sphere around the nucleus. Shade the
        // far side darker for the same reason, fading both in with dispersion.
        const camDist = Math.max(0.1, camZ - z);
        const persp = Math.pow(camZ / camDist, DISP_GLOBE_PERSPECTIVE);
        const perspClamped = Math.min(
          DISP_GLOBE_MAX_SCALE,
          Math.max(DISP_GLOBE_MIN_SCALE, persp),
        );
        const depthShade = 0.82 + 0.28 * ((gz / DISP_GLOBE_R + 1) / 2);
        const shadeMix = 1 + (depthShade - 1) * p;
        const brightMix = 1 + audio * DISP_AUDIO_BRIGHT_GAIN * band;
        const brightBase = 1 + audio * DISP_AUDIO_BRIGHT_BASE;
        const brightness = Math.min(
          DISP_AUDIO_BRIGHT_MAX,
          r.bright * shadeMix * brightBase * brightMix,
        );

        dotColor.setScalar(brightness);
        mesh.current.setColorAt(r.slot, dotColor);
        dummy.scale.setScalar(
          globeScale * r.size * perspClamped * (1 + audio * DISP_AUDIO_SIZE_GAIN * band),
        );
        dummy.updateMatrix();
        mesh.current.setMatrixAt(r.slot, dummy.matrix);
      }
      if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
    }

    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[geo, mat, def.count]}
      frustumCulled={false} renderOrder={16} visible={false} />
  );
}

// Single owner of the dispersion timeline. Registered before the particle
// layers so every layer reads the current frame's value.
function DispersionDriver({ c, reduced, dispRef }: {
  c: CoreStateController; reduced: boolean; dispRef: DispRef;
}) {
  const st = useRef({ prev: c.phase, atStart: 0, idleFrom: 0 });
  useFrame((_, dt) => {
    const phase = c.phase;
    const step = clampDt(dt);
    // Real mic input only. The floor removes room tone and the asymmetric
    // smoothing gives a quick, restrained lift without a jittery tail.
    const raw = !reduced && phase === 'listening'
      ? Math.min(1, Math.max(0, c.activeAudio))
      : 0;
    const target = raw > DISP_AUDIO_FLOOR
      ? (raw - DISP_AUDIO_FLOOR) / (1 - DISP_AUDIO_FLOOR)
      : 0;
    if (reduced) dispRef.audio = 0;
    else {
      const rate = target > dispRef.audio ? DISP_AUDIO_ATTACK : DISP_AUDIO_RELEASE;
      dispRef.audio += (target - dispRef.audio) * Math.min(1, step * rate);
      // Snap smoothed audio to exactly zero once the voice has faded so the
      // globe returns to its exact baseline orbit and stays there.
      if (target === 0 && dispRef.audio < DISP_AUDIO_SNAP) dispRef.audio = 0;
    }
    // Baseline orbital clock. It advances every frame, in every phase, and is
    // never gated by the microphone: the voice only scales its rate, so the
    // globe keeps moving while the user is silent.
    if (!reduced) {
      dispRef.time += step * (1 + DISP_AUDIO_SPEED_GAIN * dispRef.audio);
    }
    if (reduced) {
      dispRef.current = phase === 'activating' || phase === 'listening' ? 1 : 0;
      st.current.prev = phase;
      st.current.atStart = dispRef.current;
      st.current.idleFrom = dispRef.current;
      return;
    }
    const s = st.current;
    if (phase !== s.prev) {
      if (phase === 'activating') s.atStart = 0;
      else s.atStart = dispRef.current;
      if (phase === 'idle') s.idleFrom = dispRef.current;
      s.prev = phase;
    }
    let v = dispRef.current;
    switch (phase) {
      case 'activating':
        v = Math.min(1, s.atStart + c.phaseElapsed / PHASE_DURATIONS.activating);
        break;
      case 'listening':
        v = Math.max(v, Math.min(1, s.atStart + c.phaseElapsed / DISP_DIRECT_DUR));
        break;
      case 'processing':
        v = s.atStart * Math.max(0, 1 - c.phaseElapsed / DISP_RECON_DUR);
        break;
      case 'idle':
        v = s.idleFrom * Math.max(0, 1 - c.phaseElapsed / DISP_IDLE_DUR);
        break;
      case 'paused':
        break;
      default:
        v = s.atStart * Math.max(0, 1 - c.phaseElapsed / DISP_FALLBACK_DUR);
    }
    dispRef.current = Math.min(1, Math.max(0, v));
  });
  return null;
}

function AtomicDispersion({ c, reduced, dispRef }: {
  c: CoreStateController; reduced: boolean; dispRef: DispRef;
}) {
  const particleGeo = useMemo(() => buildParticleGeometry(), []);
  return (
    <group>
      <DispersionDriver c={c} reduced={reduced} dispRef={dispRef} />
      {DISP_LAYERS.map((def, k) => (
        <ParticleLayer key={k} def={def} layer={k} dispRef={dispRef} geo={particleGeo}
          reduced={reduced} />
      ))}
    </group>
  );
}

// Translucent glass quad with a bright 1px border. Works on InstancedMesh:
// per-instance fill alpha is read from instanceColor.r. uI tracks state intensity.
function glassShardMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uI: { value: 0.5 }, uEdgeA: { value: HUD_TILE_EDGE_A },
      uFill: { value: new THREE.Color(ICE_BLUE) }, uEdge: { value: new THREE.Color('#FFFFFF') },
    },
    vertexShader: `
      varying vec2 vUv; varying float vFill;
      void main(){
        vUv=uv; vFill=1.0;
        #ifdef USE_INSTANCING_COLOR
          vFill=instanceColor.r;
        #endif
        vec4 p=vec4(position,1.0);
        #ifdef USE_INSTANCING
          p=instanceMatrix*p;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*p;
      }`,
    fragmentShader: `
      uniform float uI,uEdgeA; uniform vec3 uFill,uEdge;
      varying vec2 vUv; varying float vFill;
      void main(){
        float b=min(min(vUv.x,1.0-vUv.x),min(vUv.y,1.0-vUv.y));
        float edge=1.0-smoothstep(0.0,0.09,b);
        gl_FragColor=vec4(mix(uFill,uEdge,edge),mix(vFill,uEdgeA,edge)*(0.8+uI*0.3));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
}

// ─── Nucleus — pure white radial core (no glow layers, no blue) ─────────────
// The listening nucleus grows from the same approved quad: a soft, layered
// halo quad sits behind the core and both scale with the dispersion value, so
// the growth stays continuous with the ring-to-particle transformation.
const NUCLEUS_HALO_R = NUCLEUS_CORE_R * NUCLEUS_HALO_SIZE;

function Nucleus({ c, dispRef }: { c: CoreStateController; dispRef: DispRef }) {
  const mesh = useRef<THREE.Mesh>(null);
  const halo = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const geo = useMemo(() => new THREE.PlaneGeometry(NUCLEUS_CORE_R * 2, NUCLEUS_CORE_R * 2), []);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0.5 }, uPeak: { value: NUCLEUS_CORE_PEAK }, uFalloff: { value: 3.0 } },
    vertexShader: `varying vec2 vP; void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform float uI,uPeak,uFalloff; varying vec2 vP;
      void main(){
        float r=length(vP);
        float a=pow(max(0.0,1.0-r/${NUCLEUS_CORE_R.toFixed(1)}),uFalloff);
        gl_FragColor=vec4(1.0,1.0,1.0,a*uPeak*(0.75+uI*0.45));
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }), []);
  const haloGeo = useMemo(
    () => new THREE.PlaneGeometry(NUCLEUS_HALO_R * 2, NUCLEUS_HALO_R * 2),
    [],
  );
  const haloMat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uA: { value: 0 } },
    vertexShader: `varying vec2 vP; void main(){vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `
      uniform float uA; varying vec2 vP;
      void main(){
        float r=length(vP)/${NUCLEUS_HALO_R.toFixed(2)};
        float soft=pow(max(0.0,1.0-r),2.8);
        float core=pow(max(0.0,1.0-r*2.4),3.2);
        gl_FragColor=vec4(1.0,1.0,1.0,(soft*0.20+core*0.34)*uA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const cfg = c.cfg();
    const a = c.activeAudio;
    const disp = dispRef.current;
    const listening = c.phase === 'listening';
    // Controlled listening rhythm: one slow brightness swell, no flashing.
    const pulse = listening ? Math.sin(t * 1.15) : 0;
    const breath = 1 + Math.sin(t * cfg.pulseFrequency * 0.5)
      * (cfg.breathingAmplitude + disp * 0.02);
    const growth = 1 + (NUCLEUS_LISTEN_SCALE - 1) * disp;
    const scale = growth * breath * (1 + pulse * 0.012 + a * 0.02);
    // Soft, concentrated illumination: the dispersed state adds only a faint
    // lift so the particle globe stays the brightest, densest element.
    mat.uniforms.uI.value = Math.min(1, c._intensity + a * 0.3 + disp * 0.07);
    mat.uniforms.uPeak.value =
      (NUCLEUS_CORE_PEAK + (NUCLEUS_LISTEN_PEAK - NUCLEUS_CORE_PEAK) * disp)
      * (1 + pulse * 0.04);
    // Steeper falloff while dispersed: the nucleus concentrates into a single
    // crisp white core that matches the dots of the globe around it.
    mat.uniforms.uFalloff.value = 3.0 + (NUCLEUS_LISTEN_FALLOFF - 3.0) * disp;
    haloMat.uniforms.uA.value = (1 - disp) * NUCLEUS_HALO_IDLE
      + disp * (NUCLEUS_HALO_PEAK + pulse * 0.004 + a * 0.015);
    if (mesh.current) {
      mesh.current.quaternion.copy(camera.quaternion);
      mesh.current.scale.setScalar(scale);
    }
    if (halo.current) {
      halo.current.quaternion.copy(camera.quaternion);
      halo.current.scale.setScalar(scale);
    }
  });

  return (
    <group userData={{ nucleusGroup: true }}>
      <mesh ref={halo} geometry={haloGeo} material={haloMat} renderOrder={4} />
      <mesh ref={mesh} geometry={geo} material={mat} renderOrder={6} />
    </group>
  );
}

// ─── NucleusStar — one camera-facing quad: two 45°/135° tapered spikes + core ──
const NSTAR_FRAG = `
  uniform float uA; varying vec2 vUv;
  void main(){
    vec2 p = (vUv - 0.5) * 2.0;
    float c = 0.7071, s = 0.7071;
    p = mat2(c, -s, s, c) * p;
    float h = exp(-abs(p.y) * 38.0) * exp(-abs(p.x) * 3.4);
    float v = exp(-abs(p.x) * 38.0) * exp(-abs(p.y) * 3.4);
    float core = exp(-dot(p, p) * 70.0);
    float a = clamp(h + v + core, 0.0, 1.0) * uA * (1.0 - smoothstep(0.72, 1.0, length(p)));
    gl_FragColor = vec4(vec3(0.94), a);
  }`;

function NucleusStar({ c, reduced, dispRef }: {
  c: CoreStateController; reduced: boolean; dispRef: DispRef;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const base = useRef(NSTAR_A_IDLE);
  const { camera } = useThree();
  const geo = useMemo(() => new THREE.PlaneGeometry(px(NSTAR_PX), px(NSTAR_PX)), []);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uA: { value: NSTAR_A_IDLE } },
    vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NSTAR_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  }), []);

  useFrame(({ clock }) => {
    // The four glowing lines are the two crossed tapered spikes of this quad.
    // They are suppressed outright while the core reads as one luminous body
    // (standby, activation and listening); the nucleus disc and its soft halo
    // are unaffected. Every other phase keeps the flare exactly as before.
    if (!nucleusFlareVisible(c.phase)) {
      base.current = 0;
      mat.uniforms.uA.value = 0;
      if (mesh.current) mesh.current.visible = false;
      return;
    }
    if (mesh.current) mesh.current.visible = true;
    const disp = dispRef.current;
    const target = NSTAR_A_IDLE * (1 - Math.min(1, disp * 4));
    if (reduced) base.current = target;
    else base.current += (target - base.current) * 0.06;
    const t = clock.elapsedTime;
    mat.uniforms.uA.value = base.current * (reduced ? 1 : 0.9 + 0.1 * Math.sin(t * 0.8));
    if (mesh.current) {
      mesh.current.quaternion.copy(camera.quaternion);
      mesh.current.scale.setScalar(1);
    }
  });

  return <mesh ref={mesh} geometry={geo} material={mat} renderOrder={8} userData={{ nucleusStar: true }} />;
}

// ─── NucleusRingPulse — one 1px circle line pulsing outward every 3.2s ───────
function NucleusRingPulse({ c, reduced, dispRef }: {
  c: CoreStateController; reduced: boolean; dispRef: DispRef;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useMemo(
    () => new THREE.RingGeometry(NUCLEUS_RING_R - px(0.5), NUCLEUS_RING_R + px(0.5), 96),
    [],
  );
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: ICE_BLUE, transparent: true, opacity: NUCLEUS_RING_A, side: THREE.DoubleSide,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }), []);

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const detail = dispDetailFade(dispRef.current);
    ref.current.visible = detail > 0.01;
    if (!ref.current.visible) return;
    if (reduced) {
      ref.current.scale.setScalar(1);
      mat.opacity = NUCLEUS_RING_A * detail;
      return;
    }
    const period = NUCLEUS_RING_PERIOD;
    const p = (clock.elapsedTime % period) / period;
    const e = 1 - Math.pow(1 - p, 3);
    const r = NUCLEUS_RING_R + (1.6 - NUCLEUS_RING_R) * e;
    ref.current.scale.setScalar(r / NUCLEUS_RING_R);
    mat.opacity = NUCLEUS_RING_A * (1 - e) * detail;
  });

  return <mesh ref={ref} geometry={geo} material={mat} renderOrder={9} userData={{ nucleusRingPulse: true }} />;
}

// ─── ArcReactor — flat line-art reactor layers centered on the nucleus ─────
// Line primitives live in core/animation/reactorGeometry; this section only
// turns their flat position/colour arrays into renderable geometry.
const rsMat = (a: number) => new THREE.LineBasicMaterial({
  color: '#ffffff', vertexColors: true, transparent: true, opacity: a,
  blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
});
const rsGeo = (s: ReactorSeg) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
  return g;
};

function buildCoil() {
  const s = rsNew();
  const dr = REACTOR_COIL_R2 - REACTOR_COIL_R1;
  const N = 4;
  for (let i = 0; i < REACTOR_COIL_N; i++) {
    const a = (i / REACTOR_COIL_N) * Math.PI * 2;
    const hw1 = 0.16, hw2 = 0.21;
    const pts: [number, number][] = [];
    for (let k = 0; k <= N; k++) { const t = a - hw1 + (2 * hw1 * k) / N; pts.push([Math.cos(t) * REACTOR_COIL_R1, Math.sin(t) * REACTOR_COIL_R1]); }
    for (let k = 0; k <= N; k++) { const t = a + hw2 - (2 * hw2 * k) / N; pts.push([Math.cos(t) * REACTOR_COIL_R2, Math.sin(t) * REACTOR_COIL_R2]); }
    rsLoop(s, pts, i % 3 === 0 ? 5 : undefined);
    const r1 = REACTOR_COIL_R1 + dr * 0.12, r2 = REACTOR_COIL_R2 - dr * 0.12;
    const q1 = hw1 * 0.76, q2 = hw2 * 0.76;
    const qs: [number, number][] = [];
    for (let k = 0; k <= N; k++) { const t = a - q1 + (2 * q1 * k) / N; qs.push([Math.cos(t) * r1, Math.sin(t) * r1]); }
    for (let k = 0; k <= N; k++) { const t = a + q2 - (2 * q2 * k) / N; qs.push([Math.cos(t) * r2, Math.sin(t) * r2]); }
    rsLoop(s, qs);
  }
  return rsGeo(s);
}

function buildGear() {
  const s = rsNew();
  const p = (Math.PI * 2) / REACTOR_GEAR_TEETH;
  const r0 = REACTOR_GEAR_R, r1 = REACTOR_GEAR_R + REACTOR_GEAR_DEPTH;
  for (let i = 0; i < REACTOR_GEAR_TEETH; i++) {
    const a = i * p;
    const b1 = a + p * 0.75, t1 = a + p * 1.25;
    rsArc(s, r0, a + p * 0.25, b1, 2);
    rsPush(s, Math.cos(b1) * r0, Math.sin(b1) * r0, Math.cos(b1) * r1, Math.sin(b1) * r1);
    rsArc(s, r1, b1, t1, 2, i % 9 === 0);
    rsPush(s, Math.cos(t1) * r1, Math.sin(t1) * r1, Math.cos(t1) * r0, Math.sin(t1) * r0);
  }
  rsArc(s, REACTOR_GEAR_INNER_R, 0, Math.PI * 2, 96);
  return rsGeo(s);
}

function buildGearDots() {
  const arr: number[] = [];
  for (let i = 0; i < REACTOR_GEAR_DOTS; i++) {
    const a = (i / REACTOR_GEAR_DOTS) * Math.PI * 2;
    arr.push(Math.cos(a) * REACTOR_GEAR_R, Math.sin(a) * REACTOR_GEAR_R, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
  return g;
}

function buildIris() {
  const s = rsNew();
  const rot = REACTOR_IRIS_DEFAULT * (Math.PI / 8);
  const inner: [number, number][] = [];
  const outer: [number, number][] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    inner.push([Math.cos(a) * REACTOR_IRIS_R1, Math.sin(a) * REACTOR_IRIS_R1]);
    const b = a + rot;
    outer.push([Math.cos(b) * REACTOR_IRIS_R2, Math.sin(b) * REACTOR_IRIS_R2]);
  }
  rsLoop(s, inner);
  rsLoop(s, outer, 0);
  for (let i = 0; i < 8; i++) rsPush(s, inner[i][0], inner[i][1], outer[i][0], outer[i][1], i % 4 === 0);
  return rsGeo(s);
}

function buildDashRing() {
  const s = rsNew();
  const p = (Math.PI * 2) / REACTOR_DASH_N;
  for (let i = 0; i < REACTOR_DASH_N; i++) {
    const a = i * p;
    rsArc(s, REACTOR_DASH_R, a - p * 0.2, a + p * 0.2, 2, i % 15 === 0);
  }
  for (let m = 0; m < 4; m++) {
    const a = (m * Math.PI) / 2;
    const tipR = REACTOR_DASH_R - 0.16, baseR = REACTOR_DASH_R + 0.04, hw = 0.035;
    rsLoop(s, [
      [Math.cos(a) * tipR, Math.sin(a) * tipR],
      [Math.cos(a - hw) * baseR, Math.sin(a - hw) * baseR],
      [Math.cos(a + hw) * baseR, Math.sin(a + hw) * baseR],
    ]);
  }
  return rsGeo(s);
}

function buildCheckRing() {
  const s = rsNew();
  const p = (Math.PI * 2) / REACTOR_CHECK_N;
  for (let i = 0; i < REACTOR_CHECK_N; i++) {
    const a = i * p;
    const r1 = REACTOR_CHECK_R - 0.045, r2 = REACTOR_CHECK_R + 0.045;
    rsPush(s, Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a) * r2, Math.sin(a) * r2, i % 6 === 0);
  }
  return rsGeo(s);
}

// Inner detailing — fine segmented layers, radial markings, micro-ticks, small
// index details and subtle depth that scale with the retained reactor and keep
// mechanical texture while the HUD dissolves. The geometry itself lives in
// core/animation/reactorGeometry.
function ArcReactor({ dispRef }: { dispRef: DispRef }) {
  const coil = useRef<THREE.Group>(null);
  const gear = useRef<THREE.Group>(null);
  const dash = useRef<THREE.Group>(null);
  const check = useRef<THREE.Group>(null);
  const retained = useRef<THREE.Group>(null);
  const detailLayer = useRef<THREE.Group>(null);
  const fineRef = useRef<THREE.Group>(null);
  const indexRef = useRef<THREE.Group>(null);
  const nodesRef = useRef<THREE.Group>(null);
  const geos = useMemo(() => {
    const nodes = new THREE.BufferGeometry();
    nodes.setAttribute('position', new THREE.Float32BufferAttribute(buildInnerNodes(), 3));
    return {
      coil: buildCoil(), gear: buildGear(), dots: buildGearDots(),
      iris: buildIris(), dash: buildDashRing(), check: buildCheckRing(),
      fine: rsGeo(buildInnerFine()), index: rsGeo(buildInnerIndex()), nodes,
    };
  }, []);
  const mats = useMemo(() => ({
    coil: rsMat(REACTOR_COIL_A), gear: rsMat(REACTOR_GEAR_A), iris: rsMat(REACTOR_IRIS_A),
    dash: rsMat(REACTOR_DASH_A), check: rsMat(REACTOR_CHECK_A),
    dots: new THREE.PointsMaterial({
      color: '#FFFFFF', size: 2, sizeAttenuation: false, transparent: true, opacity: REACTOR_DOTS_A,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }),
    fine: rsMat(REACTOR_FINE_A),
    index: rsMat(REACTOR_INDEX_A),
    nodes: new THREE.PointsMaterial({
      color: '#FFFFFF', size: 1.4, sizeAttenuation: false, transparent: true, opacity: REACTOR_NODES_A,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }),
  }), []);
  useEffect(() => () => {
    Object.values(geos).forEach((g) => g.dispose());
    Object.values(mats).forEach((m) => m.dispose());
  }, [geos, mats]);
  useFrame((_, dt) => {
    const d = clampDt(dt) * (Math.PI / 180);
    const disp = dispRef.current;
    const detailFade = dispDetailFade(disp);
    const growth = 1 + (NUCLEUS_LISTEN_SCALE - 1) * disp;

    // The retained inner layers belong to the standby mechanism. While the
    // core disperses into the particle globe they dissolve with the rest of
    // the rings, so the final Listening state shows only the nucleus and the
    // globe of dots. Nothing replaces them.
    const presence = retainedInnerRingsPresence(disp);
    const present = presence > 0.01;
    if (retained.current) {
      retained.current.visible = present;
      retained.current.scale.set(growth, growth, 1);
    }
    mats.coil.opacity = REACTOR_COIL_A * presence;
    mats.gear.opacity = REACTOR_GEAR_A * presence;
    mats.iris.opacity = REACTOR_IRIS_A * presence;
    mats.check.opacity = REACTOR_CHECK_A * presence;
    mats.dots.opacity = REACTOR_DOTS_A * presence;
    mats.fine.opacity = REACTOR_FINE_A * presence;
    mats.index.opacity = REACTOR_INDEX_A * presence;
    mats.nodes.opacity = REACTOR_NODES_A * presence;

    // The outer dash ring remains a decorative overlay and dissolves early.
    if (detailLayer.current) detailLayer.current.visible = detailFade > 0.01;
    mats.dash.opacity = REACTOR_DASH_A * detailFade;

    if (coil.current) coil.current.rotation.z += d * 3;
    if (gear.current) gear.current.rotation.z -= d * 5;
    if (detailLayer.current?.visible && dash.current) dash.current.rotation.z += d * 2;
    if (check.current) check.current.rotation.z -= d * 8;
    if (fineRef.current) fineRef.current.rotation.z += d * INNER_FINE_SPEED;
    if (indexRef.current) indexRef.current.rotation.z += d * INNER_INDEX_SPEED;
  });
  return (
    <group userData={{ reactorGroup: true }}>
      <group ref={retained} userData={{ reactorRetained: true }}>
        <group ref={coil} position={[0, 0, 0.06]} userData={{ reactorLayer: 'coil', ...ringTag('reactor coil r2.3', REACTOR_COIL_R2) }}>
          <lineSegments geometry={geos.coil} material={mats.coil} renderOrder={5} />
        </group>
        <group ref={gear} position={[0, 0, 0.07]} userData={{ reactorLayer: 'gear', ...ringTag('reactor gear r2.65', REACTOR_GEAR_R) }}>
          <lineSegments geometry={geos.gear} material={mats.gear} renderOrder={5} />
          <points geometry={geos.dots} material={mats.dots} renderOrder={5} />
        </group>
        <group position={[0, 0, 0.09]} userData={{ reactorLayer: 'iris', ...ringTag('reactor iris r1.45', REACTOR_IRIS_R2) }}>
          <lineSegments geometry={geos.iris} material={mats.iris} renderOrder={5} />
        </group>
        <group ref={check} position={[0, 0, 0.08]} userData={{ reactorLayer: 'check', ...ringTag('reactor check r1.05', REACTOR_CHECK_R) }}>
          <lineSegments geometry={geos.check} material={mats.check} renderOrder={5} />
        </group>
        <group ref={fineRef} position={[0, 0, 0.05]} userData={{ reactorLayer: 'detail fine' }}>
          <lineSegments geometry={geos.fine} material={mats.fine} renderOrder={5} />
        </group>
        <group ref={indexRef} position={[0, 0, 0.06]} userData={{ reactorLayer: 'detail index' }}>
          <lineSegments geometry={geos.index} material={mats.index} renderOrder={5} />
        </group>
        <group ref={nodesRef} position={[0, 0, 0.055]} userData={{ reactorLayer: 'detail nodes' }}>
          <points geometry={geos.nodes} material={mats.nodes} renderOrder={5} />
        </group>
      </group>
      <group ref={detailLayer} userData={{ reactorDetail: true }}>
        <group ref={dash} position={[0, 0, 0.05]} userData={{ reactorLayer: 'dash', ...ringTag('reactor dash r3.0', REACTOR_DASH_R) }}>
          <lineSegments geometry={geos.dash} material={mats.dash} renderOrder={5} />
        </group>
      </group>
    </group>
  );
}

// ─── Far-field contract rings (Step 2b): face-on, on the same RING_RADII grid
// as the HUD stack. Colors + state animations kept; stroke/alpha/speed follow
// the shared tiers so no ring deviates. ───────────────────────────────────────
interface RDef { r: number; strokePx: number; alpha: number; spd: number; wobX: number; wobY: number; col: string; emi: string; ei: number; key: boolean }

const CONTRACT_TONES: { col: string; emi: string; ei: number }[] = [
  { col: '#0c0c0c', emi: '#ffffff', ei: 2.9 },
  { col: '#0b0b0b', emi: '#e2e2e2', ei: 1.75 },
  { col: '#090909', emi: '#cfcfcf', ei: 1.38 },
  { col: '#080808', emi: '#a8a8a8', ei: 1.24 },
  { col: '#070707', emi: '#ffffff', ei: 1.44 },
  { col: '#050505', emi: '#9a9a9a', ei: 1.09 },
  { col: '#020202', emi: '#8a8a8a', ei: 0.88 },
];

const RINGS: RDef[] = CONTRACT_SLOTS.filter((slot) => RING_RADII[slot] >= REACTOR_KEEP_R
  && !isMRing(RING_RADII[slot]) && !isOuter2Radius(RING_RADII[slot])).map((slot, i) => {
  const r = RING_RADII[slot];
  const key = ringKey(slot);
  const tone = CONTRACT_TONES[i % CONTRACT_TONES.length];
  return {
    r, key, strokePx: ringStrokePx(r, key), alpha: ringAlpha(r),
    spd: ringSpeedRad(r, slot), wobX: ringWobble(slot, 0), wobY: ringWobble(slot, 1),
    col: tone.col, emi: tone.emi, ei: tone.ei,
  };
});

function Ring({ d, i, c, dispRef, layer }: {
  d: RDef; i: number; c: CoreStateController; dispRef: DispRef; layer: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const grp = useRef<THREE.Group>(null);
  // High tessellation so the largest rings read as circles, not polygons.
  const geo = useMemo(() => (labelGap(d.r)
    ? new THREE.RingGeometry(d.r - px(d.strokePx) / 2, d.r + px(d.strokePx) / 2, 160, 1, LABEL_ARC_START, LABEL_ARC_LEN)
    : new THREE.TorusGeometry(d.r, px(d.strokePx) / 2, 8, d.r >= 5 ? 256 : 128)), [d]);
  const bright = d.emi === '#ffffff' ? 1.25 : 1;
  const ei = d.ei * bright * (d.key ? 1.3 : 1);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({
    color: d.col, emissive: d.emi, emissiveIntensity: ei,
    roughness: 0.15, metalness: 0.9, transparent: true, opacity: d.alpha,
    side: THREE.DoubleSide,
  }), [d]);
  const baseEmissive = useMemo(() => new THREE.Color(d.emi), [d]);
  const tintCol = useMemo(() => new THREE.Color(), []);

  useFrame((_, dt) => {
    if (!ref.current) return;
    const p = dispLayerProgress(dispRef.current, layer);
    const visible = p <= DISP_RING_HIDE_P;
    if (grp.current) grp.current.visible = visible;
    if (!visible) return;
    const mul = c.cfg().ringSpeedMultiplier;
    const a = c.activeAudio;
    const b = c.activeBeat ? 0.4 : 0;
    // face-on spin only — the stack stays concentric with the nucleus
    ref.current.rotation.z += clampDt(dt) * d.spd * mul * (1 + a * 0.3 + b * 0.15);
    mat.emissiveIntensity = ei * c._intensity * (1 + a * 0.6 + b);
    // state tint (e.g. gaming violet) mixed into ring emissive
    const { rgb, strength } = currentRingTint(c);
    if (strength > 0.001) {
      tintCol.setRGB(rgb[0], rgb[1], rgb[2]);
      mat.emissive.copy(baseEmissive).lerp(tintCol, strength);
    } else {
      mat.emissive.copy(baseEmissive);
    }
  });

  return (
    <group ref={grp} rotation={[d.wobX, d.wobY, 0]} userData={ringTag(`contract r${d.r.toFixed(3)}`, d.r)}>
      <mesh ref={ref} geometry={geo} material={mat} renderOrder={10 + i} />
    </group>
  );
}

function Rings({ c, dispRef }: { c: CoreStateController; dispRef: DispRef }) {
  return (
    <group>
      {RINGS.map((d, i) => (
        <Ring key={i} d={d} i={i} c={c} dispRef={dispRef} layer={dispLayerIndex(d.r)} />
      ))}
    </group>
  );
}

interface ShieldMatOpts {
  base: number; wave: number; period: number; flicker: number;
  density: number; linePx: number; dome: number; spin: number; detail: number;
}

function shieldMaterial(o: ShieldMatOpts): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBase: { value: o.base },
      uWaveA: { value: o.wave },
      uPeriod: { value: o.period },
      uWaveW: { value: SHIELD_WAVE_W },
      uFlicker: { value: o.flicker },
      uDensity: { value: o.density },
      uLinePx: { value: o.linePx },
      uDome: { value: o.dome },
      uSpin: { value: o.spin },
      uDetail: { value: o.detail },
      uInner0: { value: SHIELD_INNER_R0 },
      uInner1: { value: SHIELD_INNER_R1 },
      uRingR: { value: new Float32Array(SHIELD_KNOCK_RADII) },
      uRingN: { value: SHIELD_KNOCK_RADII.length },
      uKnockW: { value: SHIELD_KNOCK_W },
      uDisp: { value: 1 },
    },
    vertexShader: `
      varying vec2 vP;
      void main() {
        vP = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime, uBase, uWaveA, uPeriod, uWaveW, uFlicker, uDensity, uLinePx, uDome, uSpin, uDetail, uInner0, uInner1;
      uniform float uRingR[16];
      uniform int uRingN;
      uniform float uKnockW;
      uniform float uDisp;
      varying vec2 vP;
      const vec2 S = vec2(1.0, 1.7320508);
      float hexd(vec2 p){ p = abs(p); return max(dot(p, vec2(0.5, 0.8660254)), p.x); }
      vec4 hexCell(vec2 p){
        vec2 k = floor(p / S);
        vec2 a = (k + 0.5) * S;
        vec2 b = floor(p / S + 0.5) * S;
        vec2 ha = p - a;
        vec2 hb = p - b;
        return dot(ha, ha) < dot(hb, hb) ? vec4(ha, a) : vec4(hb, b);
      }
      float hash21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float r = length(vP);
        if (r > 1.0) discard;
        float k = inversesqrt(max(0.18, 1.0 - uDome * r * r));
        vec2 q = vP * k;
        float cs = cos(uTime * uSpin), sn = sin(uTime * uSpin);
        q = mat2(cs, -sn, sn, cs) * q;
        vec4 c = hexCell(q * uDensity);
        float d = hexd(c.xy);
        float w = max(fwidth(d), 1e-4) * uLinePx;
        float edge = 1.0 - smoothstep(0.0, 1.0, (0.5 - d) / w);
        float wr = fract(uTime / uPeriod) * 1.12;
        float wave = exp(-pow((r - wr) / uWaveW, 2.0)) + 0.25 * exp(-pow((r - wr + 0.10) / (uWaveW * 2.5), 2.0));
        float waveVis = wave * min(uWaveA, 1.0);
        float fl = step(1.0 - uFlicker, hash21(c.zw + floor(uTime * 6.0)));
        float cellA = edge * (uBase + uWaveA * wave + 0.25 * fl);

        // nested hexagon outline at 0.55 of the cell (both layers)
        float d2 = hexd(c.xy / ${SHIELD_NESTED});
        float w2 = max(fwidth(d2), 1e-4) * uLinePx;
        float nestedMask = step(${SHIELD_NESTED_HASH}, hash21(c.zw));
        float inner = (1.0 - smoothstep(0.0, 1.0, (0.5 - d2) / w2)) * ${SHIELD_NESTED_A} * cellA * nestedMask;

        // layer A: lit edges + travelling circuit pulses (skipped by layer B)
        float detailA = 0.0;
        if (uDetail > 0.5) {
          float ka = floor(mod(atan(c.y, c.x) + 0.5236, 6.2832) / 1.0472);
          float leh = hash21(c.zw * 7.0 + ka);
          float litMask = step(${SHIELD_LIT_HASH}, leh);
          float along = dot(c.xy, vec2(-sin(ka * 1.0472), cos(ka * 1.0472)));
          float pulse = exp(-pow((fract(along * 1.1 + uTime * 0.55 + leh * 9.0) - 0.5) / 0.10, 2.0));
          detailA = uDetail * (edge * litMask * (${SHIELD_LIT_A} + ${SHIELD_PULSE_A} * pulse));
        }

        float fade = smoothstep(1.0, 0.86, r) * smoothstep(uInner0, uInner1, r);
        float a = (cellA + inner + detailA) * fade;
        float depthCue = mix(0.75, 1.0, smoothstep(0.95, 0.30, r));
        a = clamp(a * depthCue, 0.0, 0.9);
        // rings read in front: hex lines vanish within a small band around each
        float knock = 1.0;
        for (int i = 0; i < 16; i++) {
          if (i >= uRingN) break;
          float dr = abs(r - uRingR[i]);
          knock *= smoothstep(uKnockW * 0.5, uKnockW, dr);
        }
        a *= mix(0.08, 1.0, knock) * uDisp;
        vec3 col = mix(vec3(0.86), vec3(1.0), clamp(waveVis, 0.0, 1.0));
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
}

function HexShield({ c, reduced = false, dispRef }: {
  c: CoreStateController; reduced?: boolean; dispRef: DispRef;
}) {
  const geo = useMemo(() => new THREE.CircleGeometry(1, 96), []);
  const meshRef = useRef<THREE.Mesh>(null);
  const meshBRef = useRef<THREE.Mesh>(null);
  const { scene, gl, camera, size, clock } = useThree();
  const mat = useMemo(() => shieldMaterial({
    base: SHIELD_STATES.idle.base, wave: SHIELD_STATES.idle.wave,
    period: SHIELD_STATES.idle.period, flicker: SHIELD_STATES.idle.flicker,
    density: SHIELD_DENSITY, linePx: SHIELD_LINE_PX, dome: SHIELD_DOME,
    spin: SHIELD_SPIN, detail: 1,
  }), []);
  const matB = useMemo(() => shieldMaterial({
    base: SHIELD_B_BASE, wave: 0, period: SHIELD_STATES.idle.period, flicker: 0,
    density: SHIELD_B_DENSITY, linePx: SHIELD_B_LINE_PX, dome: SHIELD_B_DOME,
    spin: SHIELD_B_SPIN, detail: 0,
  }), []);
  useFrame(({ clock }) => {
    const target = c.state === 'listening' ? SHIELD_STATES.listening
      : SHIELD_STATES.idle;
    const u = mat.uniforms;
    const k = 0.06;
    u.uBase.value += (target.base - u.uBase.value) * k;
    u.uWaveA.value += (target.wave - u.uWaveA.value) * k;
    u.uPeriod.value += (target.period - u.uPeriod.value) * k;
    const flickerTarget = reduced ? 0 : target.flicker;
    u.uFlicker.value += (flickerTarget - u.uFlicker.value) * k;
    u.uSpin.value = reduced ? 0 : SHIELD_SPIN;
    u.uTime.value = reduced ? SHIELD_FROZEN_T : clock.elapsedTime;
    const ub = matB.uniforms;
    ub.uTime.value = u.uTime.value;
    ub.uSpin.value = reduced ? 0 : SHIELD_B_SPIN;
    const ambient = dispAmbientFade(dispRef.current);
    u.uDisp.value = ambient;
    ub.uDisp.value = ambient;
  });
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __shieldProbe?: Record<string, unknown> };
    w.__shieldProbe = {
      scene, gl, camera, size, clock, controller: c, material: mat, materialB: matB,
      shield: () => meshRef.current,
      shieldB: () => meshBRef.current,
      uniform: (name: string) => (mat.uniforms[name] as { value: number }).value,
      setUniform: (name: string, value: number) => {
        (mat.uniforms[name] as { value: number }).value = value;
      },
      uniformB: (name: string) => (matB.uniforms[name] as { value: number }).value,
      setUniformB: (name: string, value: number) => {
        (matB.uniforms[name] as { value: number }).value = value;
      },
      capture: () => gl.domElement.toDataURL('image/png'),
    };
    return () => { delete w.__shieldProbe; };
  }, [scene, gl, camera, size, clock, c, mat, matB]);
  return (
    <>
      <mesh ref={meshBRef} geometry={geo} material={matB} scale={SHIELD_R} position={[0, 0, SHIELD_Z - 0.01]}
        renderOrder={SHIELD_B_RO} userData={{ hexShield: true, shieldLayer: 'B' }} />
      <mesh ref={meshRef} geometry={geo} material={mat} scale={SHIELD_R} position={[0, 0, SHIELD_Z]}
        renderOrder={SHIELD_RO} userData={{ hexShield: true, shieldLayer: 'A' }} />
    </>
  );
}

// ─── Face-on HUD rings — 9 detailed rings rotating in the screen plane ───────
interface HudRingDef { r: number; z: number; spd: number; style: number; wobX: number; wobY: number; key: boolean; strokePx: number; alpha: number }

const HUD_RINGS: HudRingDef[] = HUD_SLOTS.map((slot, i) => {
  const r = RING_RADII[slot];
  const key = ringKey(slot);
  return {
    r,
    z: HUD_Z_INNER + (HUD_Z_OUTER - HUD_Z_INNER) * (slot / (RING_GRID_COUNT - 1)),
    spd: ringSpeedRad(r, slot), // sign alternates per neighbour
    style: i + 1,
    wobX: ringWobble(slot, 0),
    wobY: ringWobble(slot, 1),
    key, strokePx: ringStrokePx(r, key), alpha: ringAlpha(r),
  };
}).filter((d) => d.r >= REACTOR_KEEP_R && !isMRing(d.r) && !isOuter2Radius(d.r));

// Step 2b stage B — detail rings in the gaps of the RING_RADII grid.
const extraDef = (r: number, style: number, dir: number, i: number): HudRingDef => ({
  r,
  z: HUD_Z_INNER + (HUD_Z_OUTER - HUD_Z_INNER) * (r / 9),
  spd: dir * (2 + 10 * (r / 9)) * (Math.PI / 180),
  style,
  wobX: ringWobble(40 + i, 0),
  wobY: ringWobble(40 + i, 1),
  key: false, strokePx: ringStrokePx(r, false), alpha: ringAlpha(r),
});

const EXTRA_RINGS: HudRingDef[] = [
  // 3 small inner rings with fine ticks (inside the grid: 0.5-1.0)
  ...INNER_RING_RADII.map((r, i) => extraDef(r, 10, i % 2 ? 1 : -1, i)),
  // 4 mid rings with segmented arcs, between grid slots
  ...MID_RING_RADII.map((r, i) => extraDef(r, 11, i % 2 ? -1 : 1, 3 + i)),
  // 3 outer rings with dashes + amber segments (9-10.5); the outermost is the dial
  ...OUTER_RING_RADII.map((r, i) =>
    extraDef(r, i === OUTER_RING_RADII.length - 1 ? 13 : 12, i % 2 ? -1 : 1, 7 + i)),
].filter((d) => d.r >= REACTOR_KEEP_R && !isMRing(d.r) && !isOuter2Radius(d.r));

// state-reactive brightness factor shared by the HUD materials
const hudFactor = (c: CoreStateController) => 0.72 + c._intensity * 0.7 + c.activeAudio * 0.15;

// style 1 / 6 — fine tick ring (instanced radial ticks)
function TickRing({ c, r, n, alpha, w }: { c: CoreStateController; r: number; n: number; alpha: number; w: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.PlaneGeometry(px(w), px(6)), [w]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: alpha, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), [alpha]);
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      dummy.rotation.set(0, 0, a + Math.PI / 2);
      dummy.scale.set(1, i % 10 === 0 ? 1.6 : 0.7, 1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [n, r]);
  useFrame(() => { mat.opacity = Math.min(1, alpha * hudFactor(c)); });
  return <instancedMesh ref={ref} args={[geo, mat, n]} frustumCulled={false} renderOrder={13} />;
}

// style 3 — dashed ring
function DashRing({ c, r, n, alpha, w }: { c: CoreStateController; r: number; n: number; alpha: number; w: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.PlaneGeometry(px(4), px(w)), [w]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: alpha, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), [alpha]);
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
      dummy.rotation.set(0, 0, a + Math.PI / 2);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
  }, [n, r]);
  useFrame(() => { mat.opacity = Math.min(1, alpha * hudFactor(c)); });
  return <instancedMesh ref={ref} args={[geo, mat, n]} frustumCulled={false} renderOrder={13} />;
}

// style 2 — n segmented arcs with bright round end caps (label notch honored)
function SegArcs({ c, r, w, alpha, n = HUD_SEG_COUNT }: { c: CoreStateController; r: number; w: number; alpha: number; n?: number }) {
  const hw = px(w) / 2;
  const step = (Math.PI * 2) / n;
  const gap = step * 0.3;
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: alpha, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), [alpha]);
  const capMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), []);
  const segs = useMemo(() => Array.from({ length: n }, (_, k) => {
    const s = k * step + gap / 2;
    return { s, e: k * step + step - gap / 2 };
  }).filter((g) => !(labelGap(r) && inLabelGap((g.s + g.e) / 2))), [r, step, gap, n]);
  const geos = useMemo(() => segs.map((g) =>
    new THREE.RingGeometry(r - hw, r + hw, 24, 1, g.s, g.e - g.s)), [segs, r, hw]);
  const capGeo = useMemo(() => new THREE.CircleGeometry(px(w * 0.62), 10), [w]);
  const capRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!capRef.current) return;
    const dummy = new THREE.Object3D();
    let k = 0;
    for (const g of segs) {
      for (const a of [g.s, g.e]) {
        dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        capRef.current.setMatrixAt(k++, dummy.matrix);
      }
    }
    capRef.current.instanceMatrix.needsUpdate = true;
  }, [r, segs]);
  useFrame(() => {
    mat.opacity = Math.min(1, alpha * hudFactor(c));
    capMat.opacity = Math.min(1, 0.95 * hudFactor(c));
  });
  return (
    <group>
      {geos.map((g, k) => <mesh key={k} geometry={g} material={mat} renderOrder={13} />)}
      <instancedMesh ref={capRef} args={[capGeo, capMat, segs.length * 2]} frustumCulled={false} renderOrder={14} />
    </group>
  );
}

// Mechanized key arcs — two thin segmented assemblies replace the old broad
// 3px arcs and their glow. One line geometry, alternating bright/dim sections,
// paired rails, end plates, radial index teeth and centre dowels.
function KeyArcs({ c, dispRef }: { c: CoreStateController; dispRef: DispRef }) {
  const geo = useMemo(() => {
    const p: number[] = [];
    const col: number[] = [];
    const DEG = Math.PI / 180;
    const railOff = 0.018;
    const seg = (bright: boolean, x1: number, y1: number, x2: number, y2: number, mul = 1) => {
      const v = bright ? mul : mul * 0.76;
      mSeg(p, col, x1, y1, x2, y2, [v, v, v], 1);
    };
    const arc = (r: number, a0: number, a1: number, bright: boolean) => {
      const steps = Math.max(8, Math.round((a1 - a0) * r * 14));
      for (let s = 0; s < steps; s++) {
        const t0 = a0 + ((a1 - a0) * s) / steps;
        const t1 = a0 + ((a1 - a0) * (s + 1)) / steps;
        for (const off of [-railOff, railOff]) {
          seg(bright, Math.cos(t0) * (r + off), Math.sin(t0) * (r + off),
            Math.cos(t1) * (r + off), Math.sin(t1) * (r + off));
        }
      }
    };
    KEY_ARCS.forEach((a, ai) => {
      const span = a.deg * DEG;
      const pitch = span / a.sections;
      for (let s = 0; s < a.sections; s++) {
        const gap = 2.2 * DEG;
        const s0 = a.start + s * pitch + gap / 2;
        const s1 = a.start + (s + 1) * pitch - gap / 2;
        const bright = (s + ai) % 2 === 0;
        arc(a.r, s0, s1, bright);
        for (const t of [s0, s1]) {
          seg(bright, Math.cos(t) * (a.r - 0.03), Math.sin(t) * (a.r - 0.03),
            Math.cos(t) * (a.r + 0.03), Math.sin(t) * (a.r + 0.03), 0.9);
        }
        for (const f of [0.28, 0.5, 0.72]) {
          const t = s0 + (s1 - s0) * f;
          const inner = a.r + railOff;
          const outer = inner + (f === 0.5 ? 0.055 : 0.032);
          seg(bright, Math.cos(t) * inner, Math.sin(t) * inner,
            Math.cos(t) * outer, Math.sin(t) * outer, 0.9);
        }
        const tm = (s0 + s1) / 2;
        const cx = Math.cos(tm) * a.r;
        const cy = Math.sin(tm) * a.r;
        const d = 0.022;
        seg(bright, cx - d, cy, cx, cy - d, 0.85);
        seg(bright, cx, cy - d, cx + d, cy, 0.85);
        seg(bright, cx + d, cy, cx, cy + d, 0.85);
        seg(bright, cx, cy + d, cx - d, cy, 0.85);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  }, []);
  const mat = useMemo(() => new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 1, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false,
  }), []);
  useFrame(() => {
    mat.opacity = Math.min(1, hudFactor(c)) * dispDetailFade(dispRef.current);
  });
  return (
    <lineSegments geometry={geo} material={mat} renderOrder={15} position={[0, 0, 0.12]}
      userData={ringTag('keyArc mechanical', RING_RADII[8])} />
  );
}

// style 5 — plain thin face-on ring (a KeyArc overlays this key ring)
function PlainRing({ c, r, w, alpha }: { c: CoreStateController; r: number; w: number; alpha: number }) {
  const geo = useMemo(() => new THREE.TorusGeometry(r, px(w) / 2, 6, r >= 5 ? 256 : 128), [r, w]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: alpha, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), [alpha]);
  useFrame(() => { mat.opacity = Math.min(1, alpha * hudFactor(c)); });
  return <mesh geometry={geo} material={mat} renderOrder={13} />;
}

// style 8 — 12 arcs, alternating tone (single stroke tier)
function AltArcs({ c, r, w, alpha }: { c: CoreStateController; r: number; w: number; alpha: number }) {
  const thickMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: alpha, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), [alpha]);
  const thinMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#dcdcdc', transparent: true, opacity: alpha, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), [alpha]);
  const geos = useMemo(() => {
    const step = (Math.PI * 2) / HUD_ARCS_12;
    const gap = step * 0.25;
    const hw = px(w) / 2;
    return Array.from({ length: HUD_ARCS_12 }, (_, k) => {
      const s = k * step + gap / 2;
      const thick = k % 2 === 0;
      return { geo: new THREE.RingGeometry(r - hw, r + hw, 20, 1, s, step - gap), thick };
    }).filter((g, k) => !(labelGap(r) && inLabelGap(k * step + step / 2)));
  }, [r, w]);
  useFrame(() => {
    thickMat.opacity = Math.min(1, alpha * hudFactor(c));
    thinMat.opacity = Math.min(1, alpha * hudFactor(c));
  });
  return (
    <group>
      {geos.map((g, k) => <mesh key={k} geometry={g.geo} material={g.thick ? thickMat : thinMat} renderOrder={13} />)}
    </group>
  );
}

// style 9 — outer double thin ring with a few amber arc segments (~10% of length)
function DoubleRing({ c, r, w, alpha }: { c: CoreStateController; r: number; w: number; alpha: number }) {
  const off = px(4);
  const arc = labelGap(r);
  const geoA = useMemo(() => (arc
    ? new THREE.RingGeometry(r - off - px(w) / 2, r - off + px(w) / 2, 160, 1, LABEL_ARC_START, LABEL_ARC_LEN)
    : new THREE.TorusGeometry(r - off, px(w) / 2, 4, 160)), [r, off, w, arc]);
  const geoB = useMemo(() => (arc
    ? new THREE.RingGeometry(r + off - px(w) / 2, r + off + px(w) / 2, 160, 1, LABEL_ARC_START, LABEL_ARC_LEN)
    : new THREE.TorusGeometry(r + off, px(w) / 2, 4, 160)), [r, off, w, arc]);
  const matA = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: alpha, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), [alpha]);
  const matB = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#dcdcdc', transparent: true, opacity: alpha, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), [alpha]);
  const amberMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: AMBER, transparent: true, opacity: alpha, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), [alpha]);
  const amberGeos = useMemo(() => {
    const seg = (HUD_AMBER_FRAC * Math.PI * 2) / 3;
    return [0.7, 2.8, 4.9]
      .filter((s) => !(arc && inLabelGap(s + seg / 2)))
      .map((s) => new THREE.RingGeometry(r - px(w) / 2, r + px(w) / 2, 16, 1, s, seg));
  }, [r, w, arc]);
  useFrame(() => {
    matA.opacity = Math.min(1, alpha * hudFactor(c));
    matB.opacity = Math.min(1, alpha * hudFactor(c));
    amberMat.opacity = Math.min(1, alpha * hudFactor(c));
  });
  return (
    <group>
      <mesh geometry={geoA} material={matA} renderOrder={13} />
      <mesh geometry={geoB} material={matB} renderOrder={13} />
      {amberGeos.map((g, i) => <mesh key={i} geometry={g} material={amberMat} renderOrder={14} />)}
    </group>
  );
}

// three amber arc segments (~10% of length total) on the outer rings
function AmberArcs({ c, r, w, alpha }: { c: CoreStateController; r: number; w: number; alpha: number }) {
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: AMBER, transparent: true, opacity: alpha, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), [alpha]);
  const geos = useMemo(() => {
    const seg = (HUD_AMBER_FRAC * Math.PI * 2) / 3;
    return [0.7, 2.8, 4.9].map((s) => new THREE.RingGeometry(r - px(w) / 2, r + px(w) / 2, 16, 1, s, seg));
  }, [r, w]);
  useFrame(() => { mat.opacity = Math.min(1, alpha * hudFactor(c)); });
  return <group>{geos.map((g, i) => <mesh key={i} geometry={g} material={mat} renderOrder={14} />)}</group>;
}

// style 4 / 7 — glass tile ring: thin tangential plates (0.5–0.9 long, 0.12
// thick, tangent-aligned), evenly spaced with a constant arc gap, one tiny
// radial tick inside each. Fill alpha 0.07, 1px bright edge alpha 0.6.
function TileRing({ c, r, n, tickW }: { c: CoreStateController; r: number; n: number; tickW: number }) {
  const len = plateLen(r);
  const tileRef = useRef<THREE.InstancedMesh>(null);
  const tickRef = useRef<THREE.InstancedMesh>(null);
  const tileGeo = useMemo(() => new THREE.PlaneGeometry(len, PLATE_THICK), [len]);
  const tileMat = useMemo(() => glassShardMaterial(), []);
  const tickGeo = useMemo(() => new THREE.PlaneGeometry(px(tickW), px(2.6)), [tickW]);
  const tickMat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.72, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), []);
  useEffect(() => {
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    if (tileRef.current) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
        dummy.rotation.set(0, 0, a + Math.PI / 2);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        tileRef.current.setMatrixAt(i, dummy.matrix);
        col.setScalar(HUD_TILE_FILL);
        tileRef.current.setColorAt(i, col);
      }
      tileRef.current.instanceMatrix.needsUpdate = true;
      if (tileRef.current.instanceColor) tileRef.current.instanceColor.needsUpdate = true;
    }
    if (tickRef.current) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.002);
        dummy.rotation.set(0, 0, a);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        tickRef.current.setMatrixAt(i, dummy.matrix);
      }
      tickRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [n, r, len, tickW]);
  useFrame(() => {
    tileMat.uniforms.uI.value = c._intensity;
    tileMat.uniforms.uEdgeA.value = HUD_TILE_EDGE_A * (0.7 + c._intensity * 0.5);
    tickMat.opacity = Math.min(1, 0.72 * hudFactor(c));
  });
  return (
    <group>
      <instancedMesh ref={tileRef} args={[tileGeo, tileMat, n]} frustumCulled={false} renderOrder={14} />
      <instancedMesh ref={tickRef} args={[tickGeo, tickMat, n]} frustumCulled={false} renderOrder={15} />
    </group>
  );
}

// free glass fragments — thin tangential plates (same shape/spacing rules) on
// the 2 outermost rings, 9 each
function Fragments({ c, r }: { c: CoreStateController; r: number }) {
  const n = HUD_FRAG_COUNT / 2;
  const len = plateLen(r);
  const ref = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.PlaneGeometry(len, PLATE_THICK), [len]);
  const mat = useMemo(() => glassShardMaterial(), []);
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / 6;
      if (labelGap(r) && inLabelGap(a)) {
        dummy.position.set(0, 0, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        ref.current.setMatrixAt(i, dummy.matrix);
        col.setScalar(0);
        ref.current.setColorAt(i, col);
        continue;
      }
      dummy.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.001);
      dummy.rotation.set(0, 0, a + Math.PI / 2);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
      col.setScalar(HUD_TILE_FILL);
      ref.current.setColorAt(i, col);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [n, r, len]);
  useFrame(() => {
    mat.uniforms.uI.value = c._intensity;
    mat.uniforms.uEdgeA.value = HUD_TILE_EDGE_A * (0.7 + c._intensity * 0.5);
  });
  return <instancedMesh ref={ref} args={[geo, mat, n]} frustumCulled={false} renderOrder={16} />;
}

// faint scaled-down rings behind the stack (tunnel depth)
function TunnelRings({ dispRef }: { dispRef: DispRef }) {
  return (
    <group>
      {Array.from({ length: HUD_TUNNEL_COUNT }, (_, i) => {
        const f = i / (HUD_TUNNEL_COUNT - 1);
        const r = 7.4 - f * 5.4;
        const z = HUD_TUNNEL_Z_MAX + (HUD_TUNNEL_Z_MIN - HUD_TUNNEL_Z_MAX) * f;
        const alpha = HUD_TUNNEL_A_MIN + (HUD_TUNNEL_A_MAX - HUD_TUNNEL_A_MIN) * ((i % 3) / 2);
        return r >= REACTOR_KEEP_R && !isOuter2Radius(r)
          ? <TunnelRing key={i} r={r} z={z} alpha={alpha} dispRef={dispRef} /> : null;
      })}
    </group>
  );
}

function TunnelRing({ r, z, alpha, dispRef }: {
  r: number; z: number; alpha: number; dispRef: DispRef;
}) {
  const geo = useMemo(() => new THREE.TorusGeometry(r, px(1), 4, 96), [r]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: alpha, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), [alpha]);
  useFrame(() => { mat.opacity = alpha * dispAmbientFade(dispRef.current); });
  return <mesh geometry={geo} material={mat} position={[0, 0, z]} renderOrder={9}
    userData={ringTag(`tunnel r${r.toFixed(3)}`, r)} />;
}

function HudRing({ d, c, dispRef, layer }: { d: HudRingDef; c: CoreStateController; dispRef: DispRef; layer: number }) {
  const spin = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (!spin.current) return;
    const p = dispLayerProgress(dispRef.current, layer);
    spin.current.visible = p <= DISP_RING_HIDE_P;
    // Frozen while its particle layer is deployed; rotation resumes only after
    // the layer is fully reconstructed.
    if (p > 0.0001) return;
    const mul = c.cfg().ringSpeedMultiplier;
    const a = c.activeAudio;
    const b = c.activeBeat ? 0.4 : 0;
    spin.current.rotation.z += clampDt(dt) * d.spd * mul * (1 + a * 0.3 + b * 0.15);
  });
  const { r } = d;
  return (
    <group rotation={[d.wobX, d.wobY, 0]} position={[0, 0, d.z]}
      userData={ringTag(`hud ${d.style} r${r.toFixed(3)}`, r)}>
      <group ref={spin}>
        {d.style === 1 && <TickRing c={c} r={r} n={HUD_TICKS_FINE} alpha={d.alpha} w={d.strokePx} />}
        {d.style === 2 && <SegArcs c={c} r={r} w={d.strokePx} alpha={d.alpha} />}
        {d.style === 3 && <DashRing c={c} r={r} n={HUD_DASH_COUNT} alpha={d.alpha} w={d.strokePx} />}
        {d.style === 4 && <TileRing c={c} r={r} n={HUD_TILES_A} tickW={d.strokePx} />}
        {d.style === 5 && <PlainRing c={c} r={r} w={d.strokePx} alpha={d.alpha} />}
        {d.style === 6 && <TickRing c={c} r={r} n={HUD_TICKS_DENSE} alpha={d.alpha} w={d.strokePx} />}
        {d.style === 7 && <TileRing c={c} r={r} n={HUD_TILES_B} tickW={d.strokePx} />}
        {d.style === 8 && <AltArcs c={c} r={r} w={d.strokePx} alpha={d.alpha} />}
        {d.style === 9 && <DoubleRing c={c} r={r} w={d.strokePx} alpha={d.alpha} />}
        {d.style === 10 && <TickRing c={c} r={r} n={INNER_TICKS} alpha={d.alpha} w={d.strokePx} />}
        {d.style === 11 && <SegArcs c={c} r={r} w={d.strokePx} alpha={d.alpha} n={MID_ARC_SEGS} />}
        {d.style === 12 && <DashRing c={c} r={r} n={OUTER_DASH_COUNT} alpha={d.alpha} w={d.strokePx} />}
        {d.style === 13 && <TickRing c={c} r={r} n={SCALE_TICKS} alpha={d.alpha} w={d.strokePx} />}
        {d.style >= 12 && <AmberArcs c={c} r={r} w={d.strokePx} alpha={d.alpha} />}
        {(d.style === 8 || d.style === 9) && <Fragments c={c} r={r} />}
      </group>
    </group>
  );
}

// ─── Middle-band rings M1..M6 — six rich line-art designs, face-on ───────────
const M_ICE_COL: [number, number, number] = [0.92, 0.92, 0.92];
const M_WHITE_COL: [number, number, number] = [1, 1, 1];

function mSeg(p: number[], c: number[], x1: number, y1: number, x2: number, y2: number,
  col: [number, number, number], mul = 1) {
  p.push(x1, y1, 0, x2, y2, 0);
  c.push(col[0] * mul, col[1] * mul, col[2] * mul, col[0] * mul, col[1] * mul, col[2] * mul);
}

function mArc(p: number[], c: number[], r: number, a0: number, a1: number, steps: number,
  col: [number, number, number], mul = 1) {
  for (let s = 0; s < steps; s++) {
    const t0 = a0 + (a1 - a0) * (s / steps);
    const t1 = a0 + (a1 - a0) * ((s + 1) / steps);
    mSeg(p, c, Math.cos(t0) * r, Math.sin(t0) * r, Math.cos(t1) * r, Math.sin(t1) * r, col, mul);
  }
}

function mDot(p: number[], c: number[], cx: number, cy: number, rad: number,
  col: [number, number, number], mul = 1) {
  for (let k = 0; k < 4; k++) {
    const a0 = (k * Math.PI) / 2;
    const a1 = ((k + 1) * Math.PI) / 2;
    mSeg(p, c, cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad,
      cx + Math.cos(a1) * rad, cy + Math.sin(a1) * rad, col, mul);
  }
}

interface MRingBuild { geo: THREE.BufferGeometry; mat: THREE.LineBasicMaterial; kind: string; count: number; dotAngles?: Float32Array }

function buildMiddleRing(i: number, r: number): MRingBuild {
  const p: number[] = [];
  const c: number[] = [];
  const kinds = ['ladder', 'segments', 'chevrons', 'scale', 'brackets', 'pearls'];
  const finish = (dotAngles?: Float32Array): MRingBuild => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    const mat = new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, opacity: M_RING_ALPHA[i],
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const count = dotAngles ? dotAngles.length : p.length / 6;
    return { geo, mat, kind: kinds[i], count, dotAngles };
  };
  if (i === 0) {
    // M1 LADDER: two concentric lines 0.07 apart + 60 radial bridges
    // (every 5th twice as long), phase shifted off both axes.
    mArc(p, c, r - 0.035, 0, Math.PI * 2, 128, M_ICE_COL, 0.88);
    mArc(p, c, r + 0.035, 0, Math.PI * 2, 128, M_ICE_COL, 0.88);
    for (let b = 0; b < M1_BRIDGES; b++) {
      const a = 0.03 + (b / M1_BRIDGES) * Math.PI * 2;
      const r0 = b % 5 === 0 ? r - 0.105 : r - 0.035;
      const white = b % 10 === 0;
      mSeg(p, c, Math.cos(a) * r0, Math.sin(a) * r0,
        Math.cos(a) * (r + 0.035), Math.sin(a) * (r + 0.035),
        white ? M_WHITE_COL : M_ICE_COL, white ? 0.95 : 0.88);
    }
  } else if (i === 1) {
    // M2 SEGMENT: 12 arcs, double/single alternating, 3 dots in every gap.
    const pitch = (Math.PI * 2) / M2_ARCS;
    const gap = (8 * Math.PI) / 180;
    const len = pitch - gap;
    const phase = (7 * Math.PI) / 180;
    for (let a = 0; a < M2_ARCS; a++) {
      const a0 = phase + a * pitch + gap / 2;
      const a1 = a0 + len;
      const white = a % 4 === 0;
      mArc(p, c, r, a0, a1, 16, white ? M_WHITE_COL : M_ICE_COL, white ? 0.95 : 0.92);
      if (a % 2 === 0) mArc(p, c, r + 0.04, a0, a1, 16, M_ICE_COL, 0.75);
      const gc = phase + a * pitch;
      for (let d = -1; d <= 1; d++) {
        mDot(p, c, Math.cos(gc + d * 0.030) * r, Math.sin(gc + d * 0.030) * r, 0.014, M_ICE_COL, 0.9);
      }
    }
  } else if (i === 2) {
    // M3 CHEVRON: 36 small ">" outlines pointing along the rotation direction.
    const dir = Math.sign(M_RING_SPEED_DEG[2]);
    for (let k = 0; k < M3_CHEVRONS; k++) {
      const a = (4 * Math.PI) / 180 + (k / M3_CHEVRONS) * Math.PI * 2;
      const nx = Math.cos(a), ny = Math.sin(a);
      const tx = -Math.sin(a) * dir, ty = Math.cos(a) * dir;
      const tipX = nx * r + tx * 0.08, tipY = ny * r + ty * 0.08;
      const b1x = nx * r - tx * 0.08 + nx * 0.055, b1y = ny * r - ty * 0.08 + ny * 0.055;
      const b2x = nx * r - tx * 0.08 - nx * 0.055, b2y = ny * r - ty * 0.08 - ny * 0.055;
      const white = k % 6 === 0;
      mSeg(p, c, tipX, tipY, b1x, b1y, white ? M_WHITE_COL : M_ICE_COL, white ? 0.95 : 0.92);
      mSeg(p, c, tipX, tipY, b2x, b2y, white ? M_WHITE_COL : M_ICE_COL, white ? 0.95 : 0.92);
    }
  } else if (i === 3) {
    // M4 SCALE: 180 ticks, every 10th longer, every 30th a tiny triangle.
    for (let k = 0; k < M4_TICKS; k++) {
      const a = 0.012 + (k / M4_TICKS) * Math.PI * 2;
      const long = k % 10 === 0;
      const tri = k % 30 === 0;
      const r2 = r + (long ? 0.10 : 0.05);
      mSeg(p, c, Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * r2, Math.sin(a) * r2,
        long ? M_WHITE_COL : M_ICE_COL, long ? 0.95 : 0.90);
      if (tri) {
        const rc = r + 0.135, half = 0.022;
        const px = Math.cos(a) * rc, py = Math.sin(a) * rc;
        const mx = Math.cos(a + half) * rc, my = Math.sin(a + half) * rc;
        const qx = Math.cos(a - half) * rc, qy = Math.sin(a - half) * rc;
        mSeg(p, c, px, py, mx, my, M_WHITE_COL, 0.95);
        mSeg(p, c, mx, my, qx, qy, M_WHITE_COL, 0.95);
        mSeg(p, c, qx, qy, px, py, M_WHITE_COL, 0.95);
      }
    }
  } else if (i === 4) {
    // M5 BRACKET: 8 bracket pairs (open toward the center) + 3 ticks each.
    const phase = (3 * Math.PI) / 180;
    const w = 0.075;
    for (let b = 0; b < M5_BRACKETS; b++) {
      const a = phase + (b / M5_BRACKETS) * Math.PI * 2;
      const nx = Math.cos(a), ny = Math.sin(a);
      const tx = -Math.sin(a), ty = Math.cos(a);
      const bracket = (rLo: number, rHi: number) => {
        mSeg(p, c, nx * rHi + tx * w, ny * rHi + ty * w, nx * rHi - tx * w, ny * rHi - ty * w, M_ICE_COL, 0.92);
        mSeg(p, c, nx * rHi + tx * w, ny * rHi + ty * w, nx * rLo + tx * w, ny * rLo + ty * w, M_ICE_COL, 0.92);
        mSeg(p, c, nx * rHi - tx * w, ny * rHi - ty * w, nx * rLo - tx * w, ny * rLo - ty * w, M_ICE_COL, 0.92);
      };
      bracket(r - 0.14, r - 0.07);
      bracket(r + 0.03, r + 0.10);
      for (let t2 = -1; t2 <= 1; t2++) {
        const off = t2 * 0.04;
        mSeg(p, c, nx * (r - 0.06) + tx * off, ny * (r - 0.06) + ty * off,
          nx * (r + 0.02) + tx * off, ny * (r + 0.02) + ty * off,
          t2 === 0 ? M_WHITE_COL : M_ICE_COL, t2 === 0 ? 0.95 : 0.88);
      }
    }
  } else {
    // M6 PEARL: 120 tiny 4-segment dot circles (pulse recolours them live).
    const phase = (1.5 * Math.PI) / 180;
    const angles = new Float32Array(M6_DOTS);
    for (let d = 0; d < M6_DOTS; d++) {
      const a = phase + (d / M6_DOTS) * Math.PI * 2;
      angles[d] = a;
      mDot(p, c, Math.cos(a) * r, Math.sin(a) * r, 0.028, M_ICE_COL, 0.70);
    }
    return finish(angles);
  }
  return finish();
}

function MiddleRings({ c, reduced = false, dispRef }: { c: CoreStateController; reduced?: boolean; dispRef: DispRef }) {
  const builds = useMemo(() => M_RING_RADII.map((r, i) => buildMiddleRing(i, r)), []);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const pearlAttr = useMemo(
    () => builds[5].geo.getAttribute('color') as THREE.BufferAttribute, [builds]);
  useFrame(({ clock }, dt) => {
    const st = c.state === 'listening' ? SHIELD_STATES.listening
      : SHIELD_STATES.idle;
    const t = reduced ? SHIELD_FROZEN_T : clock.elapsedTime;
    // same wave as the shield: waveRadius = fract(t / period) * 1.12 * SHIELD_R
    const waveR = ((t / st.period) % 1) * 1.12 * SHIELD_R;
    const mul = c.cfg().ringSpeedMultiplier;
    const v = dispRef.current;
    for (let i = 0; i < builds.length; i++) {
      const g = groups.current[i];
      const p = dispLayerProgress(v, dispLayerIndex(M_RING_RADII[i]));
      if (g) {
        g.visible = p <= DISP_RING_HIDE_P;
        if (!reduced && p <= 0.0001) g.rotation.z += clampDt(dt) * (M_RING_SPEED_DEG[i] * Math.PI) / 180 * mul;
      }
      builds[i].mat.opacity = reduced ? M_RING_ALPHA[i]
        : Math.min(1, M_RING_ALPHA[i] + M_GLOW_GAIN * Math.exp(-Math.pow((M_RING_RADII[i] - waveR) / M_GLOW_W, 2)));
    }
    // M6 travelling pulse + short trail
    const angles = builds[5].dotAngles;
    if (angles) {
      const pulse = (((t * M6_PULSE_DEG * Math.PI) / 180) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      const trail = (M6_TRAIL_DEG * Math.PI) / 180;
      const arr = pearlAttr.array as Float32Array;
      for (let d = 0; d < angles.length; d++) {
        let da = angles[d] - pulse;
        da = ((da % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const b = da < trail ? 1 - da / trail : 0;
        const m = 0.70 + 1.35 * b * b;
        const rr = (0.78 + 0.22 * b) * m;
        const gg = rr;
        const bb = rr;
        for (let v = 0; v < 8; v++) {
          const idx = (d * 8 + v) * 3;
          arr[idx] = rr;
          arr[idx + 1] = gg;
          arr[idx + 2] = bb;
        }
      }
      pearlAttr.needsUpdate = true;
    }
  });
  return (
    <group>
      {builds.map((b, i) => (
        <group key={i} ref={(el) => { groups.current[i] = el; }}
          position={[0, 0, HUD_Z_INNER + (HUD_Z_OUTER - HUD_Z_INNER) * (M_RING_RADII[i] / 9)]}
          userData={{
            ...ringTag(`middle M${i + 1} r${M_RING_RADII[i].toFixed(3)}`, M_RING_RADII[i]),
            middleRing: { id: `M${i + 1}`, r: M_RING_RADII[i], kind: b.kind, count: b.count },
          }}>
          <lineSegments geometry={b.geo} material={b.mat} renderOrder={13} />
        </group>
      ))}
    </group>
  );
}

// ─── OUTER2 — five mechanical rings, struts and dimension marks ──────────────
type O2Col = [number, number, number];
const O2_ICE: O2Col = [0.9, 0.9, 0.9];
const O2_WHITE: O2Col = [1, 1, 1];
const O2_DEG = Math.PI / 180;

function o2Circle(p: number[], c: number[], r: number, col: O2Col, mul: number, steps = 180) {
  for (let k = 0; k < steps; k++) {
    const a0 = (k / steps) * Math.PI * 2;
    const a1 = ((k + 1) / steps) * Math.PI * 2;
    mSeg(p, c, Math.cos(a0) * r, Math.sin(a0) * r,
      Math.cos(a1) * r, Math.sin(a1) * r, col, mul);
  }
}

interface O2FlashRange { start: number; count: number; base: Float32Array }
interface O2Build { geo: THREE.BufferGeometry; mat: THREE.LineBasicMaterial; count: number; flash?: O2FlashRange[] }

function o2Base(p: number[], c: number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geo;
}

function o2Material(alpha: number) {
  return new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: alpha,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false,
  });
}

function buildOuter2Ring(k: number, r: number): O2Build {
  const p: number[] = [];
  const c: number[] = [];
  const P = (rr: number, aa: number): [number, number] => [Math.cos(aa) * rr, Math.sin(aa) * rr];
  const seg = (a: [number, number], b: [number, number], col: O2Col, mul = 1) =>
    mSeg(p, c, a[0], a[1], b[0], b[1], col, mul);
  const arc = (rr: number, a0: number, a1: number, col: O2Col, mul: number, steps?: number) => {
    const n = steps ?? Math.max(6, Math.round((a1 - a0) * rr * 14));
    for (let s = 0; s < n; s++) {
      const t0 = a0 + ((a1 - a0) * s) / n;
      const t1 = a0 + ((a1 - a0) * (s + 1)) / n;
      seg(P(rr, t0), P(rr, t1), col, mul);
    }
  };
  let flash: O2FlashRange[] | undefined;
  if (k === 0) {
    // O1 INDEXED BEARING RAIL: two clean rails, 60 uniform index teeth
    // (every fifth longer), and 12 tangential alignment marks on the outer rail.
    const railIn = r - 0.055;
    const railOut = r + 0.055;
    o2Circle(p, c, railIn, O2_ICE, 0.88, 240);
    o2Circle(p, c, railOut, O2_ICE, 0.78, 240);
    for (let t = 0; t < 60; t++) {
      const a = 0.5 * O2_DEG + (t / 60) * Math.PI * 2;
      const long = t % 5 === 0;
      seg(P(railIn, a), P(railIn - (long ? 0.075 : 0.045), a),
        long ? O2_WHITE : O2_ICE, long ? 0.9 : 0.73);
    }
    for (let m = 0; m < 12; m++) {
      const a = m * 30 * O2_DEG;
      const rr = r + 0.078;
      seg(P(rr, a - 0.018 / rr), P(rr, a + 0.018 / rr),
        m % 3 === 0 ? O2_WHITE : O2_ICE, 0.73);
    }
  } else if (k === 1) {
    // O2 SEGMENTED ORBITAL COLLAR: 18 equal arc plates on paired rails with
    // radial end plates and a centre dowel; every third plate is bright.
    const plates = 18;
    const pitch = (Math.PI * 2) / plates;
    const gap = 3.2 * O2_DEG;
    o2Circle(p, c, r - 0.11, O2_ICE, 0.50, 220);
    for (let b = 0; b < plates; b++) {
      const a0 = b * pitch + gap / 2;
      const a1 = (b + 1) * pitch - gap / 2;
      const bright = b % 3 === 0;
      const col = bright ? O2_WHITE : O2_ICE;
      const mul = bright ? 0.9 : 0.8;
      for (const off of [-0.04, 0.04]) arc(r + off, a0, a1, col, mul);
      for (const t of [a0, a1]) seg(P(r - 0.055, t), P(r + 0.055, t), col, 0.90);
      const am = (a0 + a1) / 2;
      const cx = Math.cos(am) * r;
      const cy = Math.sin(am) * r;
      const d = 0.018;
      seg([cx - d, cy], [cx, cy - d], bright ? O2_WHITE : O2_ICE, 0.9);
      seg([cx, cy - d], [cx + d, cy], bright ? O2_WHITE : O2_ICE, 0.9);
      seg([cx + d, cy], [cx, cy + d], bright ? O2_WHITE : O2_ICE, 0.9);
      seg([cx, cy + d], [cx - d, cy], bright ? O2_WHITE : O2_ICE, 0.9);
    }
  } else if (k === 2) {
    // O3 ENCODER INDEX DISC: 48 uniform radial ticks (every sixth long) and
    // eight clamp blocks; one block indexes brighter per 0.35 s step.
    for (let t = 0; t < 48; t++) {
      const a = (t / 48) * Math.PI * 2;
      const long = t % 6 === 0;
      const ext = long ? 0.075 : 0.045;
      seg(P(r - ext, a), P(r + ext, a), long ? O2_WHITE : O2_ICE, long ? 0.90 : 0.70);
    }
    flash = [];
    for (let b = 0; b < 8; b++) {
      const a = (10 + b * 45) * O2_DEG;
      const w = 0.6 * O2_DEG;
      const start = p.length / 3;
      const A = P(r - 0.02, a - w), B = P(r - 0.02, a + w);
      const C = P(r + 0.13, a + w), D = P(r + 0.13, a - w);
      seg(A, B, O2_ICE, 0.73);
      seg(B, C, O2_ICE, 0.73);
      seg(C, D, O2_WHITE, 0.73);
      seg(D, A, O2_ICE, 0.73);
      seg(P(r - 0.02, a), P(r + 0.13, a), O2_ICE, 0.58);
      const cm = P(r + 0.065, a);
      for (let q = 0; q < 4; q++) {
        const q0 = (q * Math.PI) / 2;
        const q1 = ((q + 1) * Math.PI) / 2;
        mSeg(p, c, cm[0] + Math.cos(q0) * 0.016, cm[1] + Math.sin(q0) * 0.016,
          cm[0] + Math.cos(q1) * 0.016, cm[1] + Math.sin(q1) * 0.016, O2_WHITE, 0.63);
      }
      const end = p.length / 3;
      flash.push({ start, count: end - start, base: Float32Array.from(c.slice(start * 3, end * 3)) });
    }
  } else if (k === 3) {
    // O4 RADIAL ALIGNMENT GAUGE: 24 identical spokes with a mid tick and one
    // clean outer guide rail; every fourth spoke is bright.
    for (let t = 0; t < 24; t++) {
      const a = t * 15 * O2_DEG;
      const long = t % 4 === 0;
      seg(P(r - 0.15, a), P(r + 0.15, a), long ? O2_WHITE : O2_ICE, long ? 0.90 : 0.73);
      const tw = 0.018 / r;
      seg(P(r, a - tw), P(r, a + tw), O2_ICE, 0.63);
    }
    o2Circle(p, c, r + 0.2, O2_ICE, 0.63, 240);
  } else {
    // O5 INDEX BELT: paired rails, 96 uniform cross ticks (every eighth long)
    // and three identical clamp brackets at exact 120° spacing.
    o2Circle(p, c, r - 0.045, O2_ICE, 0.83, 240);
    o2Circle(p, c, r + 0.045, O2_ICE, 0.83, 240);
    for (let t = 0; t < 96; t++) {
      const a = (t / 96) * Math.PI * 2;
      const long = t % 8 === 0;
      const ext = long ? 0.085 : 0.05;
      seg(P(r - ext, a), P(r + ext, a), long ? O2_WHITE : O2_ICE, long ? 0.90 : 0.70);
    }
    for (const aDeg of [0, 120, 240]) {
      const a = aDeg * O2_DEG;
      const dT = 0.22 / r;
      const inA = P(r - 0.105, a - dT), inB = P(r - 0.105, a + dT);
      const outA = P(r + 0.105, a - dT), outB = P(r + 0.105, a + dT);
      seg(inA, inB, O2_WHITE, 0.87);
      seg(inA, outA, O2_WHITE, 0.87);
      seg(inB, outB, O2_WHITE, 0.87);
      seg(outA, P(r + 0.16, a - 0.045 / r), O2_WHITE, 0.87);
      seg(outB, P(r + 0.16, a + 0.045 / r), O2_WHITE, 0.87);
      seg(P(r - 0.105, a), P(r + 0.105, a), O2_WHITE, 0.70);
    }
  }
  const geo = o2Base(p, c);
  return { geo, mat: o2Material(OUTER2_ALPHA[k]), count: geo.getAttribute('position').count / 2, flash };
}

function buildOuter2Struts() {
  const p: number[] = [];
  const c: number[] = [];
  const r0 = OUTER2_RADII[0];
  const r1 = OUTER2_RADII[OUTER2_RADII.length - 1];
  for (let k = 0; k < OUTER2_STRUT_COUNT; k++) {
    const a = (22.5 + k * 45) * O2_DEG;
    const tx = -Math.sin(a), ty = Math.cos(a);
    for (const off of [-0.018, 0.018]) {
      mSeg(p, c, Math.cos(a) * r0 + tx * off, Math.sin(a) * r0 + ty * off,
        Math.cos(a) * r1 + tx * off, Math.sin(a) * r1 + ty * off, O2_ICE, 0.76);
    }
    for (const rr of OUTER2_RADII) {
      const cx = Math.cos(a) * rr, cy = Math.sin(a) * rr;
      const dr = 0.045;
      mSeg(p, c, cx - dr, cy, cx, cy - dr, O2_WHITE, 0.90);
      mSeg(p, c, cx, cy - dr, cx + dr, cy, O2_WHITE, 0.90);
      mSeg(p, c, cx + dr, cy, cx, cy + dr, O2_WHITE, 0.90);
      mSeg(p, c, cx, cy + dr, cx - dr, cy, O2_WHITE, 0.90);
    }
  }
  return o2Base(p, c);
}

function buildOuter2Dims() {
  const p: number[] = [];
  const c: number[] = [];
  const r = OUTER2_DIM_R;
  for (let k = 0; k < OUTER2_DIM_COUNT; k++) {
    const a0 = OUTER2_DIM_START_DEG[k] * O2_DEG;
    const a1 = (OUTER2_DIM_START_DEG[k] + OUTER2_DIM_SPAN_DEG[k]) * O2_DEG;
    const steps = Math.max(10, Math.round(OUTER2_DIM_SPAN_DEG[k] * 1.5));
    for (let s = 0; s < steps; s++) {
      const t0 = a0 + ((a1 - a0) * s) / steps;
      const t1 = a0 + ((a1 - a0) * (s + 1)) / steps;
      mSeg(p, c, Math.cos(t0) * r, Math.sin(t0) * r,
        Math.cos(t1) * r, Math.sin(t1) * r, O2_ICE, 0.87);
    }
    for (const [ae, dir] of [[a0, 1], [a1, -1]] as [number, number][]) {
      mSeg(p, c, Math.cos(ae) * (r - 0.07), Math.sin(ae) * (r - 0.07),
        Math.cos(ae) * (r + 0.07), Math.sin(ae) * (r + 0.07), O2_WHITE, 0.90);
      const tip = 2.5 * O2_DEG * dir;
      mSeg(p, c, Math.cos(ae) * r, Math.sin(ae) * r,
        Math.cos(ae + tip) * (r + 0.035), Math.sin(ae + tip) * (r + 0.035), O2_WHITE, 0.87);
      mSeg(p, c, Math.cos(ae) * r, Math.sin(ae) * r,
        Math.cos(ae + tip) * (r - 0.035), Math.sin(ae + tip) * (r - 0.035), O2_WHITE, 0.87);
    }
  }
  return o2Base(p, c);
}

function Outer2Rings({ c, reduced = false, dispRef }: { c: CoreStateController; reduced?: boolean; dispRef: DispRef }) {
  const builds = useMemo(() => OUTER2_RADII.map((r, i) => buildOuter2Ring(i, r)), []);
  const sliderGeos = useMemo(() => Array.from({ length: 6 }, (_, i) => {
    const p: number[] = [];
    const cc: number[] = [];
    const rs = OUTER2_RADII[0] - 0.06;
    const x0 = rs - 0.06, x1 = rs + 0.06, y0 = -0.25, y1 = 0.25;
    const sg = (x1a: number, y1a: number, x2a: number, y2a: number, col: O2Col, mul: number) =>
      mSeg(p, cc, x1a, y1a, x2a, y2a, col, mul);
    sg(x0, y0, x1, y0, O2_ICE, 0.9);
    sg(x1, y0, x1, y1, O2_ICE, 0.9);
    sg(x1, y1, x0, y1, O2_ICE, 0.9);
    sg(x0, y1, x0, y0, O2_ICE, 0.9);
    sg(rs, y0, rs, y1, O2_ICE, 0.70);
    sg(x0, y0 + 0.05, x1, y0 + 0.05, i % 3 === 0 ? O2_WHITE : O2_ICE, 0.88);
    sg(x0, y1 - 0.05, x1, y1 - 0.05, i % 3 === 0 ? O2_WHITE : O2_ICE, 0.88);
    return o2Base(p, cc);
  }), []);
  const strutGeo = useMemo(() => buildOuter2Struts(), []);
  const dimGeo = useMemo(() => buildOuter2Dims(), []);
  const strutMat = useMemo(() => o2Material(0.88), []);
  const dimMat = useMemo(() => o2Material(0.90), []);
  const ringRefs = useRef<(THREE.Group | null)[]>([]);
  const sliderRefs = useRef<(THREE.Group | null)[]>([]);
  const strutRef = useRef<THREE.Group>(null);
  const dimRef = useRef<THREE.Group>(null);
  const lastFlash = useRef(-1);
  useFrame(({ clock }, dt) => {
    const st = c.state === 'listening' ? SHIELD_STATES.listening
      : SHIELD_STATES.idle;
    const t = reduced ? SHIELD_FROZEN_T : clock.elapsedTime;
    const waveR = ((t / st.period) % 1) * 1.12 * SHIELD_R;
    const mul = c.cfg().ringSpeedMultiplier;
    const v = dispRef.current;
    const detail = dispDetailFade(v);
    for (let i = 0; i < builds.length; i++) {
      const g = ringRefs.current[i];
      const p = dispLayerProgress(v, dispLayerIndex(OUTER2_RADII[i]));
      if (g) {
        g.visible = p <= DISP_RING_HIDE_P;
        if (!reduced && p <= 0.0001) g.rotation.z += clampDt(dt) * ((OUTER2_SPEED_DEG[i] * Math.PI) / 180) * mul;
      }
      builds[i].mat.opacity = reduced ? OUTER2_ALPHA[i]
        : OUTER2_ALPHA[i] + OUTER2_GLOW_GAIN * Math.exp(-Math.pow((OUTER2_RADII[i] - waveR) / OUTER2_GLOW_W, 2));
    }
    strutMat.opacity = (reduced ? 0.88
      : 0.88 + OUTER2_GLOW_GAIN * Math.exp(-Math.pow((7.35 - waveR) / OUTER2_GLOW_W, 2))) * detail;
    dimMat.opacity = (reduced ? 0.90
      : 0.90 + OUTER2_GLOW_GAIN * Math.exp(-Math.pow((OUTER2_DIM_R - waveR) / OUTER2_GLOW_W, 2))) * detail;
    if (!reduced && v <= 0.0001) {
      for (let i = 0; i < sliderRefs.current.length; i++) {
        const g = sliderRefs.current[i];
        if (g) g.rotation.z += clampDt(dt) * ((OUTER2_SLIDER_SPEED_DEG[i] * Math.PI) / 180) * mul;
      }
      if (strutRef.current) strutRef.current.rotation.z += clampDt(dt) * OUTER2_STRUT_DEG * O2_DEG;
      if (dimRef.current) dimRef.current.rotation.z += clampDt(dt) * OUTER2_DIM_SPEED_DEG * O2_DEG;
      const flash = builds[2].flash;
      if (flash) {
        const idx = Math.floor(t / 0.35) % flash.length;
        if (idx !== lastFlash.current) {
          lastFlash.current = idx;
          const attr = builds[2].geo.getAttribute('color') as THREE.BufferAttribute;
          const arr = attr.array as Float32Array;
          for (let b = 0; b < flash.length; b++) {
            const f = flash[b];
            const gain = b === idx ? 0.95 / 0.6 : 1;
            for (let j = 0; j < f.count * 3; j++) arr[f.start * 3 + j] = f.base[j] * gain;
          }
          attr.needsUpdate = true;
        }
      }
    }
  });
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __outer2Probe?: Record<string, unknown> };
    w.__outer2Probe = {
      radii: [...OUTER2_RADII],
      alpha: [...OUTER2_ALPHA],
      count: builds.map((b) => b.count),
      opacity: () => builds.map((b) => b.mat.opacity),
      glow: (waveR: number) => OUTER2_RADII.map((r, i) =>
        OUTER2_ALPHA[i] + OUTER2_GLOW_GAIN * Math.exp(-Math.pow((r - waveR) / OUTER2_GLOW_W, 2))),
      struts: OUTER2_STRUT_COUNT,
      dims: OUTER2_DIM_COUNT,
    };
    return () => { delete w.__outer2Probe; };
  }, [builds]);
  return (
    <group>
      {builds.map((b, i) => (
        <group key={i} ref={(el) => { ringRefs.current[i] = el; }}
          position={[0, 0, outerZ(OUTER2_RADII[i])]}
          userData={{
            ...ringTag(`outer2 O${i + 1} r${OUTER2_RADII[i].toFixed(3)}`, OUTER2_RADII[i]),
            outer2: { id: `O${i + 1}`, r: OUTER2_RADII[i], count: b.count },
          }}>
          <lineSegments geometry={b.geo} material={b.mat} renderOrder={13}
            userData={{ outer2Part: `O${i + 1}` }} />
          {i === 0 && sliderGeos.map((g, si) => (
            <group key={si} ref={(el) => { sliderRefs.current[si] = el; }}
              rotation={[0, 0, (15 + si * 60) * O2_DEG]}>
              <lineSegments geometry={g} material={b.mat} renderOrder={13}
                userData={{ outer2Part: 'O1-slider' }} />
            </group>
          ))}
        </group>
      ))}
      <group ref={strutRef} position={[0, 0, outerZ(7.35)]}
        userData={{ outer2: { id: 'STRUTS', r: 7.35, count: OUTER2_STRUT_COUNT } }}>
        <lineSegments geometry={strutGeo} material={strutMat} renderOrder={13}
          userData={{ outer2Part: 'STRUTS' }} />
      </group>
      <group ref={dimRef} position={[0, 0, outerZ(OUTER2_DIM_R)]}
        userData={{ outer2: { id: 'DIM', r: OUTER2_DIM_R, count: OUTER2_DIM_COUNT } }}>
        <lineSegments geometry={dimGeo} material={dimMat} renderOrder={13}
          userData={{ outer2Part: 'DIM' }} />
      </group>
    </group>
  );
}

function HudRings({ c, reduced = false, dispRef }: { c: CoreStateController; reduced?: boolean; dispRef: DispRef }) {
  return (
    <group>
      <HexShield c={c} reduced={reduced} dispRef={dispRef} />
      <TunnelRings dispRef={dispRef} />
      <MiddleRings c={c} reduced={reduced} dispRef={dispRef} />
      {HUD_RINGS.map((d, i) => (
        <HudRing key={i} d={d} c={c} dispRef={dispRef} layer={dispLayerIndex(d.r)} />
      ))}
      {EXTRA_RINGS.map((d, i) => (
        <HudRing key={`x${i}`} d={d} c={c} dispRef={dispRef} layer={dispLayerIndex(d.r)} />
      ))}
      <KeyArcs c={c} dispRef={dispRef} />
    </group>
  );
}

// ─── Step 2c — outer complexity ──────────────────────────────────────────────
// Window material: instances are placed around the full circle; fragment alpha
// is the angular distance to the horizontal axis (fixed ±OUTER_SIDE_WINDOW_DEG
// window, fading to 0 over the last OUTER_SIDE_FADE_FRAC at both ends). uRot
// slides the (periodic) pattern inside that fixed window.
function outerWindowMaterial(color: string): THREE.ShaderMaterial {
  const half = OUTER_SIDE_WINDOW_DEG * OUTER_DEG;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uRot: { value: 0 }, uHalf: { value: half },
      uFade: { value: OUTER_SIDE_FADE_FRAC * 2 * half },
      uAlpha: { value: 0 }, uColor: { value: new THREE.Color(color) },
    },
    vertexShader: `
      varying vec2 vP; varying vec3 vTint;
      void main() {
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        vP = p.xy;
        #ifdef USE_INSTANCING_COLOR
          vTint = instanceColor;
        #else
          vTint = vec3(1.0);
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }`,
    fragmentShader: `
      uniform float uRot; uniform float uHalf; uniform float uFade; uniform float uAlpha;
      uniform vec3 uColor; varying vec2 vP; varying vec3 vTint;
      void main() {
        float a = abs(atan(vP.y, vP.x) + uRot);
        float fold = min(a, 3.14159265 - a);
        float t = clamp((uHalf - fold) / uFade, 0.0, 1.0);
        float fade = t * t * (3.0 - 2.0 * t);
        gl_FragColor = vec4(uColor * vTint * (uAlpha * fade), 1.0);
      }`,
  });
}

// satellite materials (head disc + gradient comet trail), one alpha per instance
function satHeadMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: 0 } },
    vertexShader: `
      attribute float aAlpha;
      varying vec3 vTint; varying float vA;
      void main() {
        vA = aAlpha;
        vTint = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uA; varying vec3 vTint; varying float vA;
      void main() { gl_FragColor = vec4(vTint * (uA * vA), 1.0); }`,
  });
}
function satTrailMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: 0 } },
    vertexShader: `
      attribute float aAlpha;
      varying vec3 vTint; varying float vA; varying vec2 vUv;
      void main() {
        vA = aAlpha; vUv = uv; vTint = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float uA; varying vec3 vTint; varying float vA; varying vec2 vUv;
      void main() {
        float g = pow(vUv.x, 1.5);
        gl_FragColor = vec4(vTint * (uA * vA * g), 1.0);
      }`,
  });
}

const smoothstep01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

interface OuterPat { a: number; sx: number; sy: number; rz: number; amber?: boolean }

// one dash + one dot per OUTER_SIDE_DASH_DOT_DEG motif, around the full circle
const OUTER_DASH_DOT_PAT: OuterPat[] = (() => {
  const out: OuterPat[] = [];
  const r = OUTER_SIDE_RADII[1];
  const step = OUTER_SIDE_DASH_DOT_DEG * OUTER_DEG;
  for (let k = 0; k < Math.round(360 / OUTER_SIDE_DASH_DOT_DEG); k++) {
    const a = k * step;
    out.push({ a, sx: r * OUTER_SIDE_DASH_LEN_DEG * OUTER_DEG, sy: 1, rz: a });
    const ad = a + step / 2;
    out.push({ a: ad, sx: px(OUTER_SIDE_DOT_PX), sy: OUTER_SIDE_DOT_PX, rz: ad });
  }
  return out;
})();

// one radial tick per OUTER_SIDE_TICK_DEG, every 10th longer
const OUTER_TICK_PAT: OuterPat[] = (() => {
  const out: OuterPat[] = [];
  for (let i = 0; i < Math.round(360 / OUTER_SIDE_TICK_DEG); i++) {
    const a = i * OUTER_SIDE_TICK_DEG * OUTER_DEG;
    out.push({
      a, sx: 1, rz: a + Math.PI / 2,
      sy: px(i % OUTER_SIDE_TICK_LONG_EVERY === 0 ? OUTER_SIDE_TICK_LONG_PX : OUTER_SIDE_TICK_PX),
    });
  }
  return out;
})();

// dashes with one longer amber segment per OUTER_SIDE_SLOT_AMBER_EVERY slots
// (~10% amber; a window shows ~2 of them)
const OUTER_SLOT_PAT: OuterPat[] = (() => {
  const out: OuterPat[] = [];
  const r = OUTER_SIDE_RADII[3];
  for (let i = 0; i < Math.round(360 / OUTER_SIDE_SLOT_DEG); i++) {
    const a = i * OUTER_SIDE_SLOT_DEG * OUTER_DEG;
    const amber = i % OUTER_SIDE_SLOT_AMBER_EVERY === 5;
    out.push({
      a, sy: 1, rz: a, amber,
      sx: r * (amber ? OUTER_SIDE_SLOT_AMBER_DEG : OUTER_SIDE_SLOT_DASH_DEG) * OUTER_DEG,
    });
  }
  return out;
})();

// rotation wrap period (deg) per side-arc group; 0 = solid (rotation-invariant)
const OUTER_PAT_PERIOD_DEG = [
  0,
  OUTER_SIDE_DASH_DOT_DEG,
  OUTER_SIDE_TICK_DEG * OUTER_SIDE_TICK_LONG_EVERY,
  OUTER_SIDE_SLOT_DEG * OUTER_SIDE_SLOT_AMBER_EVERY,
];

function OuterInstancedPattern({ mat, pat, geo, r, z }: {
  mat: THREE.ShaderMaterial; pat: OuterPat[]; geo: THREE.BufferGeometry; r: number; z: number;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    const blue = new THREE.Color('#e8e8e8');
    const amber = new THREE.Color(AMBER);
    pat.forEach((p, k) => {
      dummy.position.set(Math.cos(p.a) * r, Math.sin(p.a) * r, 0);
      dummy.rotation.set(0, 0, p.rz);
      dummy.scale.set(p.sx, p.sy, 1);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(k, dummy.matrix);
      ref.current!.setColorAt(k, p.amber ? amber : blue);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [pat, r]);
  return (
    <instancedMesh ref={ref} args={[geo, mat, pat.length]} frustumCulled={false}
      position={[0, 0, z]} renderOrder={OUTER_RO}
      userData={ringTag(`side r${r.toFixed(2)}`, r)} />
  );
}

// full-circle dotted ring, 240°–300° notch cut out (static, matches the notch)
function OuterDotRing({ dispRef }: { dispRef: DispRef }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const angs = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < OUTER_DOT_COUNT; i++) {
      const a = (i / OUTER_DOT_COUNT) * Math.PI * 2;
      if (!inLabelGap(a)) out.push(a);
    }
    return out;
  }, []);
  const geo = useMemo(() => new THREE.PlaneGeometry(px(OUTER_DOT_PX), px(OUTER_DOT_PX)), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: OUTER_DOT_ALPHA, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), []);
  useFrame(() => { mat.opacity = OUTER_DOT_ALPHA * dispDetailFade(dispRef.current); });
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    angs.forEach((a, k) => {
      dummy.position.set(Math.cos(a) * OUTER_DOT_R, Math.sin(a) * OUTER_DOT_R, 0);
      dummy.rotation.set(0, 0, a);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(k, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [angs]);
  return <instancedMesh ref={ref} args={[geo, mat, angs.length]} frustumCulled={false}
    position={[0, 0, outerZ(OUTER_DOT_R)]} renderOrder={OUTER_RO}
    userData={ringTag(`dot r${OUTER_DOT_R}`, OUTER_DOT_R)} />;
}

// full-circle fine dial ring, every 10th tick longer, notch cut out (static)
function OuterDialRing({ dispRef }: { dispRef: DispRef }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const ticks = useMemo(() => {
    const out: { a: number; long: boolean }[] = [];
    for (let i = 0; i < OUTER_DIAL_TICKS; i++) {
      const a = (i / OUTER_DIAL_TICKS) * Math.PI * 2;
      if (!inLabelGap(a)) out.push({ a, long: i % OUTER_DIAL_LONG_EVERY === 0 });
    }
    return out;
  }, []);
  const geo = useMemo(() => new THREE.PlaneGeometry(px(OUTER_SIDE_TICK_W_PX), 1), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: '#efefef', transparent: true, opacity: OUTER_DIAL_ALPHA, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }), []);
  useFrame(() => { mat.opacity = OUTER_DIAL_ALPHA * dispDetailFade(dispRef.current); });
  useEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    ticks.forEach((t, k) => {
      dummy.position.set(Math.cos(t.a) * OUTER_DIAL_R, Math.sin(t.a) * OUTER_DIAL_R, 0);
      dummy.rotation.set(0, 0, t.a + Math.PI / 2);
      dummy.scale.set(1, px(t.long ? OUTER_SIDE_TICK_LONG_PX : OUTER_SIDE_TICK_PX), 1);
      dummy.updateMatrix();
      ref.current!.setMatrixAt(k, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [ticks]);
  return <instancedMesh ref={ref} args={[geo, mat, ticks.length]} frustumCulled={false}
    position={[0, 0, outerZ(OUTER_DIAL_R)]} renderOrder={OUTER_RO}
    userData={ringTag(`dial r${OUTER_DIAL_R}`, OUTER_DIAL_R)} />;
}

function OuterComplexity({ c, dispRef }: { c: CoreStateController; dispRef: DispRef }) {
  const { size } = useThree();
  const sideRef = useRef<THREE.Group>(null);
  const fcRef = useRef<THREE.Group>(null);
  const satHeadRef = useRef<THREE.InstancedMesh>(null);
  const satTrailRef = useRef<THREE.InstancedMesh>(null);
  const rot = useRef([0, 0, 0, 0]);
  const sats = useRef(OUTER_SAT_PHASE.map((a, i) => ({ a, spd: OUTER_SAT_SPEED_DEG[i] * OUTER_DEG, r: OUTER_SAT_RADII[i] })));
  const satDummy = useMemo(() => new THREE.Object3D(), []);

  const mats = useMemo(() => [
    outerWindowMaterial('#e8e8e8'),  // solid
    outerWindowMaterial('#ffffff'),  // dash-dot (instance colors)
    outerWindowMaterial('#ffffff'),  // fine ticks
    outerWindowMaterial('#ffffff'),  // dashes + amber
  ], []);
  const solidGeos = useMemo(() => {
    const r = OUTER_SIDE_RADII[0];
    const hw = px(OUTER_SIDE_STROKE_PX) / 2;
    const win = OUTER_SIDE_WINDOW_DEG * OUTER_DEG;
    return [
      new THREE.RingGeometry(r - hw, r + hw, 128, 1, -win, 2 * win),
      new THREE.RingGeometry(r - hw, r + hw, 128, 1, Math.PI - win, 2 * win),
    ];
  }, []);
  const dashDotGeo = useMemo(() => new THREE.PlaneGeometry(1, px(OUTER_SIDE_STROKE_PX)), []);
  const tickGeo = useMemo(() => new THREE.PlaneGeometry(px(OUTER_SIDE_TICK_W_PX), 1), []);
  const slotGeo = useMemo(() => new THREE.PlaneGeometry(1, px(OUTER_SIDE_STROKE_PX)), []);
  const satHeadMat = useMemo(satHeadMaterial, []);
  const satTrailMat = useMemo(satTrailMaterial, []);
  const satHeadGeo = useMemo(() => {
    const g = new THREE.CircleGeometry(px(OUTER_SAT_PX) / 2, 10);
    g.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(new Float32Array(OUTER_SAT_COUNT), 1));
    return g;
  }, []);
  const satTrailGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.setAttribute('aAlpha', new THREE.InstancedBufferAttribute(new Float32Array(OUTER_SAT_COUNT), 1));
    return g;
  }, []);
  useEffect(() => {
    const head = satHeadRef.current;
    const trail = satTrailRef.current;
    if (!head || !trail) return;
    const blue = new THREE.Color('#f0f0f0');
    const amber = new THREE.Color(AMBER);
    for (let i = 0; i < OUTER_SAT_COUNT; i++) {
      const col = i === OUTER_SAT_AMBER_IDX ? amber : blue;
      head.setColorAt(i, col);
      trail.setColorAt(i, col);
    }
    if (head.instanceColor) head.instanceColor.needsUpdate = true;
    if (trail.instanceColor) trail.instanceColor.needsUpdate = true;
  }, []);

  useFrame((_, dt) => {
    const d = clampDt(dt);
    const mul = c.cfg().ringSpeedMultiplier;
    const a = c.activeAudio;
    const b = c.activeBeat ? 0.4 : 0;
    const spinMul = mul * (1 + a * 0.3 + b * 0.15);
    const detail = dispDetailFade(dispRef.current);

    // slide each pattern inside its fixed horizontal window (wrap on the motif)
    for (let i = 0; i < 4; i++) {
      const period = OUTER_PAT_PERIOD_DEG[i] * OUTER_DEG;
      if (period > 0) {
        rot.current[i] = ((rot.current[i] + OUTER_SIDE_SPEED_DEG[i] * OUTER_DEG * spinMul * d) % period + period) % period;
      }
      mats[i].uniforms.uRot.value = rot.current[i];
      mats[i].uniforms.uAlpha.value = OUTER_SIDE_ALPHAS[i] * hudFactor(c) * detail;
    }

    // zone-fit clamp: side arcs ≥OUTER_SIDE_EDGE_PX inside the left/right zone
    // edge, full-circle layers ≥OUTER_FC_CLEAR_PX below the top/bottom edge.
    // Conservative px-per-unit (assumes the 4% intensity zoom-in); existing
    // rings are never resized.
    const minDim = Math.max(1, Math.min(size.width, size.height));
    const ppuMax = ((FIT_FRACTION * minDim) / (2 * FIT_RING_R)) / (1 - 0.04);
    const rOut = OUTER_SIDE_RADII[OUTER_SIDE_RADII.length - 1];
    const sideScale = Math.min(1, Math.max(0.2, (size.width / 2 - OUTER_SIDE_EDGE_PX) / (rOut * ppuMax)));
    const fcScale = Math.min(1, Math.max(0.2, Math.min(
      (size.width / 2 - OUTER_SIDE_EDGE_PX) / (OUTER_DIAL_R * ppuMax),
      (size.height / 2 - OUTER_FC_CLEAR_PX) / (OUTER_DIAL_R * ppuMax),
    )));
    if (sideRef.current) sideRef.current.scale.setScalar(sideScale);
    if (fcRef.current) fcRef.current.scale.setScalar(fcScale);

    // satellites: alternate direction, fade out across the label notch
    const head = satHeadRef.current;
    const trail = satTrailRef.current;
    if (head && trail) {
      const halfTrail = px(OUTER_SAT_TRAIL_PX) / 2;
      const headAlpha = (satHeadGeo.getAttribute('aAlpha') as THREE.InstancedBufferAttribute);
      const trailAlpha = (satTrailGeo.getAttribute('aAlpha') as THREE.InstancedBufferAttribute);
      for (let i = 0; i < OUTER_SAT_COUNT; i++) {
        const s = sats.current[i];
        s.a += d * s.spd * spinMul;
        const dir = s.spd >= 0 ? 1 : -1;
        const z = outerZ(s.r);
        const deg = ((s.a / OUTER_DEG) % 360 + 360) % 360;
        const f0 = 1 - smoothstep01((deg - (240 - OUTER_SAT_NOTCH_FADE_DEG)) / OUTER_SAT_NOTCH_FADE_DEG);
        const f1 = smoothstep01((deg - 300) / OUTER_SAT_NOTCH_FADE_DEG);
        const fade = Math.max(f0, f1);
        headAlpha.array[i] = fade;
        trailAlpha.array[i] = 0.5 * fade;
        satDummy.position.set(Math.cos(s.a) * s.r, Math.sin(s.a) * s.r, z);
        satDummy.rotation.set(0, 0, 0);
        satDummy.scale.setScalar(1);
        satDummy.updateMatrix();
        head.setMatrixAt(i, satDummy.matrix);
        const ta = s.a - dir * (halfTrail / s.r);
        satDummy.position.set(Math.cos(ta) * s.r, Math.sin(ta) * s.r, z);
        satDummy.rotation.set(0, 0, ta + (dir * Math.PI) / 2);
        satDummy.scale.set(px(OUTER_SAT_TRAIL_PX), px(OUTER_SAT_W_PX), 1);
        satDummy.updateMatrix();
        trail.setMatrixAt(i, satDummy.matrix);
      }
      head.instanceMatrix.needsUpdate = true;
      trail.instanceMatrix.needsUpdate = true;
      headAlpha.needsUpdate = true;
      trailAlpha.needsUpdate = true;
      const satA = OUTER_SAT_ALPHA * hudFactor(c) * detail;
      satHeadMat.uniforms.uA.value = satA;
      satTrailMat.uniforms.uA.value = satA;
    }

    if (import.meta.env.DEV) {
      const w = window as unknown as { __coreFit?: Record<string, unknown> };
      if (w.__coreFit) {
        w.__coreFit.outer = { sideScale, fcScale, outerR: rOut * sideScale, fcR: OUTER_DIAL_R * fcScale };
      }
    }
  });

  return (
    <group>
      <group ref={sideRef}>
        <group position={[0, 0, outerZ(OUTER_SIDE_RADII[0])]}
          userData={ringTag(`side r${OUTER_SIDE_RADII[0].toFixed(2)}`, OUTER_SIDE_RADII[0])}>
          {solidGeos.map((g, k) => <mesh key={k} geometry={g} material={mats[0]} renderOrder={OUTER_RO} />)}
        </group>
        <OuterInstancedPattern mat={mats[1]} pat={OUTER_DASH_DOT_PAT} geo={dashDotGeo}
          r={OUTER_SIDE_RADII[1]} z={outerZ(OUTER_SIDE_RADII[1])} />
        <OuterInstancedPattern mat={mats[2]} pat={OUTER_TICK_PAT} geo={tickGeo}
          r={OUTER_SIDE_RADII[2]} z={outerZ(OUTER_SIDE_RADII[2])} />
        <OuterInstancedPattern mat={mats[3]} pat={OUTER_SLOT_PAT} geo={slotGeo}
          r={OUTER_SIDE_RADII[3]} z={outerZ(OUTER_SIDE_RADII[3])} />
      </group>
      <group ref={fcRef}>
        <OuterDotRing dispRef={dispRef} />
        <OuterDialRing dispRef={dispRef} />
      </group>
      <instancedMesh ref={satHeadRef} args={[satHeadGeo, satHeadMat, OUTER_SAT_COUNT]}
        frustumCulled={false} renderOrder={OUTER_RO} />
      <instancedMesh ref={satTrailRef} args={[satTrailGeo, satTrailMat, OUTER_SAT_COUNT]}
        frustumCulled={false} renderOrder={OUTER_RO} />
    </group>
  );
}

// ─── Step 3c — particles: 300 dust + 30 twinkling sparkles (4-point glints) ──
const DUST_COUNT = 300;
const SPARKLE_COUNT = 30;

function Particles({ c, dispRef }: { c: CoreStateController; dispRef: DispRef }) {
  const dustGeo = useMemo(() => {
    const pos = new Float32Array(DUST_COUNT * 3);
    const col = new Float32Array(DUST_COUNT * 3);
    const sz = new Float32Array(DUST_COUNT);
    const al = new Float32Array(DUST_COUNT);
    const ph = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      const r = 1.4 + Math.random() * 5.6;
      const th = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.5;
      pos[i * 3] = r * Math.cos(th) * Math.cos(phi);
      pos[i * 3 + 1] = r * Math.sin(phi) * 0.35;
      pos[i * 3 + 2] = r * Math.sin(th) * Math.cos(phi);
      const bright = Math.random() < 0.1;
      const v = bright ? 1 : 0.82;
      col[i * 3] = v;
      col[i * 3 + 1] = v;
      col[i * 3 + 2] = v;
      sz[i] = 0.07 + Math.random() * 0.06;
      al[i] = 0.1 + Math.random() * 0.3;
      ph[i] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(al, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    return g;
  }, []);

  const dustMat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uI: { value: 0.5 }, uA: { value: 0 }, uD: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `
      attribute float aSize, aAlpha, aPhase;
      uniform float uT, uI, uA, uD;
      varying vec3 vC; varying float vA;
      void main(){
        vC = color;
        // slow parallax drift: gentle orbit plus a small vertical bob
        vec3 p = position;
        float r = length(p.xz);
        float ang = atan(p.z, p.x) + uT * 0.06 * (0.4 + 0.6 * uI) + aPhase * 0.1;
        p.x = r * cos(ang); p.z = r * sin(ang);
        p.y += sin(uT * 0.5 + aPhase * 3.0) * 0.05;
        vA = aAlpha * (0.78 + 0.22 * sin(uT * 1.1 + aPhase * 5.0)) * (0.7 + 0.3 * uI) * (1.0 + uA * 0.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uD * (300.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vC, (1.0 - d * 2.0) * vA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
  }), []);

  const sparkleGeo = useMemo(() => {
    const pos = new Float32Array(SPARKLE_COUNT * 3);
    const col = new Float32Array(SPARKLE_COUNT * 3);
    const sz = new Float32Array(SPARKLE_COUNT);
    const ph = new Float32Array(SPARKLE_COUNT);
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const r = 2 + Math.random() * 4.2;
      const th = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.5;
      pos[i * 3] = r * Math.cos(th) * Math.cos(phi);
      pos[i * 3 + 1] = r * Math.sin(phi) * 0.4;
      pos[i * 3 + 2] = r * Math.sin(th) * Math.cos(phi);
      const bright = Math.random() < 0.2;
      const v = bright ? 1 : 0.9;
      col[i * 3] = v;
      col[i * 3 + 1] = v;
      col[i * 3 + 2] = v;
      sz[i] = 0.12 + Math.random() * 0.14;
      ph[i] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    return g;
  }, []);

  const sparkleMat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uI: { value: 0.5 }, uFade: { value: 1 },
      uD: { value: Math.min(devicePixelRatio, 2) },
    },
    vertexShader: `
      attribute float aSize, aPhase;
      uniform float uT, uI, uFade, uD;
      varying vec3 vC; varying float vA;
      void main(){
        vC = color;
        vec3 p = position;
        float r = length(p.xz);
        float ang = atan(p.z, p.x) + uT * 0.03 + aPhase * 0.08;
        p.x = r * cos(ang); p.z = r * sin(ang);
        p.y += sin(uT * 0.35 + aPhase * 2.0) * 0.08;
        float tw = pow(0.5 + 0.5 * sin(uT * 2.4 + aPhase * 7.0), 3.0);
        vA = (0.15 + 0.85 * tw) * (0.5 + 0.5 * uI) * uFade;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uD * (1.0 + tw * 0.5) * (260.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main(){
        vec2 p = gl_PointCoord - 0.5;
        float d = length(p) * 2.0;
        if (d > 1.0) discard;
        float core = pow(max(1.0 - d, 0.0), 2.5);
        float arm = (1.0 - smoothstep(0.0, 0.09, abs(p.y))) * (1.0 - smoothstep(0.12, 0.5, abs(p.x)))
                  + (1.0 - smoothstep(0.0, 0.09, abs(p.x))) * (1.0 - smoothstep(0.12, 0.5, abs(p.y)));
        gl_FragColor = vec4(vC, (core + arm * 0.55) * vA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
  }), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (const m of [dustMat, sparkleMat]) {
      m.uniforms.uT.value = t;
      m.uniforms.uI.value = c._intensity;
    }
    dustMat.uniforms.uA.value = c.activeAudio;
    // The four-point glints are retired while the core is a particle globe:
    // the globe must read as independent round dots, never as stars.
    sparkleMat.uniforms.uFade.value = retainedInnerRingsPresence(dispRef.current);
  });

  return (
    <>
      <points geometry={dustGeo} material={dustMat} renderOrder={20} />
      <points geometry={sparkleGeo} material={sparkleMat} renderOrder={20} />
    </>
  );
}

// ─── Data trail particles (for processing / research / file states) ───────────
function DataTrails({ c }: { c: CoreStateController }) {
  const count = 70;
  const { pos, col, sz, ph } = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const r = 3 + Math.random() * 4;
      const th = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.4;
      pos[i * 3] = r * Math.cos(th) * Math.cos(phi);
      pos[i * 3 + 1] = r * Math.sin(phi);
      pos[i * 3 + 2] = r * Math.sin(th) * Math.cos(phi);
      const bright = Math.random() < 0.1;
      const v = bright ? 1 : 0.82;
      col[i * 3] = v;
      col[i * 3 + 1] = v;
      col[i * 3 + 2] = v;
      sz[i] = 0.02 + Math.random() * 0.04;
      ph[i] = Math.random() * Math.PI * 2;
    }
    return { pos, col, sz, ph };
  }, []);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    return g;
  }, [pos, col, sz, ph]);

  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uI: { value: 0 }, uA: { value: 0 }, uD: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `
      attribute float aSize, aPhase;
      uniform float uT, uI, uA, uD;
      varying vec3 vC; varying float vA;
      void main(){
        vC = color;
        vec3 p = position;
        float outward = fract(uT * 0.3 + aPhase) * 4.0;
        p += normalize(p) * outward;
        float fade = 1.0 - fract(uT * 0.3 + aPhase);
        vA = fade * uI * (0.5 + uA * 0.5);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uD * (280.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vC, (1.0 - d * 2.0) * vA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
  }), []);

  useFrame(({ clock }) => {
    const cfg = c.cfg();
    mat.uniforms.uT.value = clock.elapsedTime;
    mat.uniforms.uI.value = cfg.enableDataTrails ? c._intensity : 0;
    mat.uniforms.uA.value = c.activeAudio;
  });

  return <points geometry={geo} material={mat} renderOrder={21} />;
}

// ─── Background star / dust field ─────────────────────────────────────────────
function DustField() {
  const count = 400;
  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 30;
      pos[i * 3 + 2] = -5 - Math.random() * 20;
      const bright = Math.random() < 0.1;
      const b = 0.3 + Math.random() * 0.7;
      const v = bright ? b : b * 0.82;
      col[i * 3] = v;
      col[i * 3 + 1] = v;
      col[i * 3 + 2] = v;
      sz[i] = 0.02 + Math.random() * 0.06;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    return g;
  }, []);

  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uD: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `
      attribute float aSize;
      uniform float uD;
      varying vec3 vC;
      void main(){
        vC = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uD * (400.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vC;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vC, (1.0 - d * 2.0) * 0.3);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
  }), []);

  return <points geometry={geo} material={mat} renderOrder={-1} />;
}

// ─── Inward energy pulses — spiral convergence toward the core ────────────────
// While the core is a particle globe the converging spiral is retired: the
// globe itself carries the energy, and the spiral would read as rays around
// the nucleus. It returns with the rest of the mechanism when the core closes.
function InwardPulses({ c, dispRef }: { c: CoreStateController; dispRef: DispRef }) {
  const count = 60;
  const { sz, ph } = useMemo(() => {
    const sz = new Float32Array(count);
    const ph = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      sz[i] = 0.03 + Math.random() * 0.03;
      ph[i] = Math.random();
    }
    return { sz, ph };
  }, []);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const th = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      pos[i * 3] = Math.cos(th) * Math.cos(phi);
      pos[i * 3 + 1] = Math.sin(phi);
      pos[i * 3 + 2] = Math.sin(th) * Math.cos(phi);
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    return g;
  }, [sz, ph]);
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uO: { value: 0 }, uD: { value: Math.min(devicePixelRatio, 2) } },
    vertexShader: `
      attribute float aSize, aPhase;
      uniform float uT, uO, uD;
      varying float vA;
      void main(){
        float f = fract(uT * 0.45 + aPhase);
        float r = mix(7.0, 0.55, f);
        vec3 dir = normalize(position);
        float rad = length(dir.xz);
        float ang = atan(dir.z, dir.x) + (1.0 - f) * 2.2;
        vec3 p = vec3(cos(ang) * rad, dir.y, sin(ang) * rad) * r;
        vA = (1.0 - f) * uO;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = aSize * uD * (300.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vec3(1.0, 1.0, 1.0), (1.0 - d * 2.0) * vA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }), []);
  useFrame(({ clock }) => {
    mat.uniforms.uT.value = clock.elapsedTime;
    const presence = retainedInnerRingsPresence(dispRef.current);
    const target = flag(c, 'inwardPulses') ? (0.5 + c._intensity * 0.4) * presence : 0;
    mat.uniforms.uO.value += (target - mat.uniforms.uO.value) * 0.06;
  });
  return <points geometry={geo} material={mat} renderOrder={22} />;
}

// ─── Orbital source node markers (web research) ───────────────────────────────
function NodeMarkers({ c }: { c: CoreStateController }) {
  const count = 14;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.05, 0), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: ICE_BLUE, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() =>
    Array.from({ length: count }, () => ({
      r: 2.2 + Math.random() * 4,
      th: Math.random() * Math.PI * 2,
      y: (Math.random() - 0.5) * 2.4,
      spd: 0.05 + Math.random() * 0.1,
      ph: Math.random() * Math.PI * 2,
    })), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const target = flag(c, 'nodeMarkers') ? 0.85 : 0;
    mat.opacity += (target - mat.opacity) * 0.05;
    if (!mesh.current || mat.opacity < 0.01) return;
    seeds.forEach((s, i) => {
      const ang = s.th + t * s.spd;
      const r = s.r;
      dummy.position.set(Math.cos(ang) * r, s.y + Math.sin(t * 0.8 + s.ph) * 0.2, Math.sin(ang) * r);
      const pulse = 0.7 + Math.sin(t * 3 + s.ph) * 0.3;
      dummy.scale.setScalar(pulse);
      dummy.rotation.set(t * 0.5, ang, 0);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geo, mat, count]} renderOrder={23} />;
}

// ─── Result illumination flash (file search finds results near the core) ─────
function ResultFlash({ c, resultKey }: { c: CoreStateController; resultKey: number }) {
  const geo = useMemo(() => new THREE.RingGeometry(0.45, 0.52, 64), []);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({
    color: AMBER, transparent: true, opacity: 0, side: THREE.DoubleSide,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }), []);
  const flash = useRef(0);
  const prevKey = useRef(resultKey);
  const prevState = useRef(c.state);

  useFrame((_, dt) => {
    if (prevKey.current !== resultKey || (prevState.current !== 'fileSearch' && c.state === 'fileSearch')) {
      flash.current = 1;
      prevKey.current = resultKey;
    }
    prevState.current = c.state;
    flash.current = Math.max(0, flash.current - clampDt(dt) * 1.6);
    mat.opacity = flash.current * 0.56 * (c.state === 'fileSearch' ? 1 : 0.6);
  });

  return <mesh geometry={geo} material={mat} renderOrder={19} />;
}

// ─── HUD status overlay ───────────────────────────────────────────────────────
export interface CoreContext {
  stage?: string;
  detail?: string;
  resultCount?: number;
  sourceCount?: number;
  error?: string;
  progress?: number;
}

const HUD_LABEL: Partial<Record<AIState, string>> = {
  idle: 'STANDBY',
  listening: 'LISTENING',
  processing: 'PROCESSING',
  screenAnalysis: 'SCREEN ANALYSIS ACTIVE',
  fileSearch: 'SEARCHING FILES',
  webResearch: 'WEB RESEARCH',
  speaking: 'SPEAKING · EN',
  automation: 'AUTOMATION',
  gaming: 'GAMING MODE',
  success: 'COMPLETE',
  error: 'ERROR',
};

function CoreHUD({ c, ctx }: { c: CoreStateController; ctx: CoreContext }) {
  const [, setTick] = useState(0);
  // re-render only on state/context changes, never per frame
  useEffect(() => c.subscribe(() => setTick((t) => t + 1)), [c]);
  const state = c.state;
  const label = HUD_LABEL[state] ?? state.toUpperCase();
  const showFrames = state === 'screenAnalysis';
  const progress = ctx.progress;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none" aria-live="polite" data-testid="core-hud">
      {/* tracking rectangles (screen analysis) */}
      {showFrames && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[420px] h-[300px] max-w-[46vw] max-h-[40vh]">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="absolute border border-white/20"
              style={{
                left: `${8 + i * 6}%`, top: `${10 + i * 5}%`,
                width: `${34 - i * 6}%`, height: `${40 - i * 8}%`,
                animation: `trackDrift ${6 + i * 2.4}s ease-in-out ${i * 0.6}s infinite alternate`,
              }}
            >
              <span className="absolute -top-4 left-0 t-micro tracking-[0.2em] text-white/80 font-mono">
                OBJ-{String(i + 1).padStart(2, '0')}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* status pill */}
      <div className="absolute left-1/2 bottom-[19%] -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-2 px-3 py-1 rounded-full border border-white/10 bg-black/45 backdrop-blur-md">
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{
              background: state === 'error' ? '#9A9A9A' : state === 'success' ? '#FFFFFF' : '#D4D4D4',
              boxShadow: `0 0 6px ${state === 'error' ? '#9A9A9A' : state === 'success' ? '#FFFFFF' : '#D4D4D4'}`,
              animation: state === 'idle' ? 'none' : 'corePulse 1.6s ease-in-out infinite',
            }}
          />
          <span className="t-label tracking-[0.25em] text-white/78 font-mono uppercase">{label}</span>
          {state === 'listening' && (
            <span className="t-label text-white/90 font-mono">MIC LIVE</span>
          )}
        </div>
        {ctx.stage && (state === 'processing' || state === 'automation') && (
          <span className="t-label tracking-[0.15em] text-white/88 font-mono">{ctx.stage}</span>
        )}
        {ctx.detail && (
          <span className="t-label tracking-[0.1em] text-white/88 font-mono">{ctx.detail}</span>
        )}
        {typeof ctx.resultCount === 'number' && state === 'fileSearch' && (
          <span className="t-label tracking-[0.15em] text-[#D8D8D8]/95 font-mono">
            {ctx.resultCount} RESULTS
          </span>
        )}
        {typeof ctx.sourceCount === 'number' && state === 'webResearch' && (
          <span className="t-label tracking-[0.15em] text-[#B8B8B8]/95 font-mono">
            {ctx.sourceCount} SOURCES
          </span>
        )}
        {typeof progress === 'number' && (state === 'automation' || state === 'processing') && (
          <div className="w-40 h-[3px] rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-white/90 transition-[width] duration-500"
              style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }}
            />
          </div>
        )}
        {state === 'error' && ctx.error && (
          <span className="t-label tracking-[0.1em] text-[#C8C8C8]/95 font-mono">{ctx.error}</span>
        )}
      </div>
    </div>
  );
}

// ─── Dev-only concentricity probe (window.__coreCheck) ────────────────────────
// Projects 8 vertices (45° apart) of every tagged ring circle through the live
// camera, fits the ring center as the mean of those points, and reports its
// offset from the nucleus's projected center. Dev builds only.
function CoreCheck() {
  const { scene, camera, size } = useThree();
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const vec = new THREE.Vector3();
    const project = (p: THREE.Vector3): [number, number] => {
      vec.copy(p).project(camera);
      return [
        +(((vec.x * 0.5 + 0.5) * size.width).toFixed(2)),
        +(((0.5 - vec.y * 0.5) * size.height).toFixed(2)),
      ];
    };
    const r2 = (x: number) => +x.toFixed(2);
    const w = window as unknown as { __coreCheck?: () => unknown };
    w.__coreCheck = () => {
      scene.updateMatrixWorld(true);
      const nucleus = project(new THREE.Vector3(0, 0, 0));
      const rings: { label: string; r: number; center: [number, number]; off: number }[] = [];
      const ringPts: [number, number][][] = [];
      scene.traverse((o) => {
        const tag = (o.userData as { coreRing?: { label: string; r: number } }).coreRing;
        if (!tag) return;
        const m = o.matrixWorld.elements;
        const c = new THREE.Vector3(m[12], m[13], m[14]);
        const ex = new THREE.Vector3(m[0], m[1], m[2]);
        const ey = new THREE.Vector3(m[4], m[5], m[6]);
        const s = ex.length();
        ex.normalize(); ey.normalize();
        const pts: [number, number][] = [];
        let sx = 0, sy = 0;
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const p = c.clone()
            .addScaledVector(ex, Math.cos(ang) * tag.r * s)
            .addScaledVector(ey, Math.sin(ang) * tag.r * s);
          const xy = project(p);
          pts.push(xy);
          sx += xy[0]; sy += xy[1];
        }
        ringPts.push(pts);
        const cx = sx / 8, cy = sy / 8;
        rings.push({
          label: tag.label, r: tag.r,
          center: [r2(cx), r2(cy)],
          off: r2(Math.hypot(cx - nucleus[0], cy - nucleus[1])),
        });
      });
      const reactor: { label: string; lineSegments: number; points: number; filled: number }[] = [];
      scene.traverse((o) => {
        const rl = (o.userData as { reactorLayer?: string }).reactorLayer;
        if (!rl) return;
        let lineSegments = 0, points = 0, filled = 0;
        o.traverse((ch) => {
          if (ch.type === 'LineSegments') lineSegments++;
          else if (ch.type === 'Points') points++;
          else if (ch.type === 'Mesh') filled++;
        });
        reactor.push({ label: rl, lineSegments, points, filled });
      });
      return {
        zone: [r2(size.width), r2(size.height)],
        nucleus,
        rings,
        worst3: [...rings].sort((a, b) => b.off - a.off).slice(0, 3).map((x) => ({ label: x.label, off: x.off })),
        reactor,
        ringPts,
      };
    };
    return () => { delete w.__coreCheck; };
  }, [scene, camera, size]);
  return null;
}

// ─── Camera Rig ───────────────────────────────────────────────────────────────
// Scale-to-fit: the full outer ring (r = 9, the faint far one) spans at most
// 92% of the smaller zone dimension, fully inside the canvas edge-fade mask.
// The camera sits ON the Z axis ([0, 0, d], lookAt [0, 0, 0]) so every ring
// center projects to the same screen pixel regardless of its z offset. The
// core is moved up the screen by camera.setViewOffset (a pure screen-space
// shift), never by moving the camera.
const FIT_RING_R = 10.5; // includes the 9-10.5 outer dash rings + dial
const FIT_FRACTION = 0.92;
const FIT_BASE_DIST = 11.84;
const CAM_FOV = 50;
const CAM_UP_FRAC = 0.015; // core 1.5% above the zone middle (48.5% from top)

function CameraRig({ c, snap = false }: { c: CoreStateController; snap?: boolean }) {
  const { camera, size, scene } = useThree();
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const cfg = c.cfg();
    const minDim = Math.max(1, Math.min(size.width, size.height));
    const fitDist = (FIT_RING_R * size.height)
      / (FIT_FRACTION * minDim * Math.tan((CAM_FOV * Math.PI) / 360));
    const dist = fitDist * (1 - 0.04 * cfg.intensity);
    const k = dist / FIT_BASE_DIST;
    target.set(0, 0, dist);
    if (snap) camera.position.copy(target);
    else camera.position.lerp(target, 0.015);
    camera.lookAt(0, 0, 0);
    (camera as THREE.PerspectiveCamera).setViewOffset(
      size.width, size.height, 0, CAM_UP_FRAC * size.height, size.width, size.height);
    const fog = scene.fog as THREE.Fog | null;
    if (fog) { fog.near = 10 * k; fog.far = 30 * k; }
    // dev-only projection hook so number checks can sample pixels at exact
    // screen positions (never used in production builds)
    if (import.meta.env.DEV) {
      const w = window as unknown as { __coreFit?: Record<string, unknown> };
      if (!w.__coreFit) {
        const tmp = new THREE.Vector3();
        w.__coreFit = {
          project: (x: number, y: number, z: number): [number, number] => {
            const dim = w.__coreFit as unknown as { width: number; height: number };
            tmp.set(x, y, z).project(camera);
            return [(tmp.x * 0.5 + 0.5) * dim.width, (0.5 - tmp.y * 0.5) * dim.height];
          },
          width: size.width,
          height: size.height,
        };
      }
      const dim = w.__coreFit as unknown as { width: number; height: number };
      dim.width = size.width;
      dim.height = size.height;
    }
  });
  return null;
}

// Single per-frame driver for the core state machine. Reads the shared audio
// bus in the same frame (no React state), and invalidates on state changes so
// reduced-motion / hidden-tab demand frames still pick up transitions.
function CoreDriver({ c }: { c: CoreStateController }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => c.subscribe(() => invalidate()), [c, invalidate]);
  useEffect(() => coreEvents.subscribe((event) => { c.dispatch(event); }), [c]);
  useFrame((_, dt) => {
    c.setAudio(audioBus.input.amplitude, audioBus.input.beat, audioBus.input.active);
    c.setOutputAudio(audioBus.output.amplitude, audioBus.output.beat, audioBus.output.active);
    c.tick(dt);
  });
  return null;
}

// ─── Main AICore3D ────────────────────────────────────────────────────────────
export interface AICore3DProps {
  state: AIState;
  taskProgress?: number;
  performance?: PerformanceSettings;
  context?: CoreContext;
  /** Bumped whenever a new file-search result batch arrives; triggers illumination flash. */
  resultKey?: number;
  className?: string;
  /** Optional externally managed CoreStateController. If not provided, one is created internally. */
  controller?: CoreStateController;
}

export function AICore3D({
  state,
  taskProgress = 0,
  performance: perf,
  context,
  resultKey = 0,
  className = '',
  controller: externalController,
}: AICore3DProps) {
  const ctrlRef = useRef<CoreStateController>(null);
  if (!ctrlRef.current && !externalController) ctrlRef.current = new CoreStateController();
  const ctrl = externalController ?? ctrlRef.current;

  // Only sync external `state` prop when using the internal controller.
  // When an external controller is provided (driven by AssistantService events),
  // it owns the phase lifecycle; syncing the store's stale `aiState` would
  // overwrite the responding phase and clear the response text.
  useEffect(() => {
    if (!externalController) ctrl.setState(state);
  }, [state, ctrl, externalController]);
  useEffect(() => { ctrl.setProgress(taskProgress); }, [taskProgress, ctrl]);

  // Pause rendering entirely while the tab is hidden.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const onVis = () => setHidden(document.hidden);
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const reduced = perf?.reducedMotion ?? false;
  const low = perf?.lowPerformance ?? false;
  // 0 = compact (idle/processing), 1 = fully dispersed (activation/listening).
  // Owned by DispersionDriver; read by rings, particles and decorative overlays.
  // `time` is the baseline orbital clock of the particle globe.
  const dispRef = useRef<DispRef>({ current: 0, audio: 0, time: 0 }).current;
  // DPR cap 1.5 (spec); render-scale preference can lower it further.
  const dpr: [number, number] = perf?.renderScale
    ? [0.7 * perf.renderScale, Math.min(1.5, 1.4 * perf.renderScale)]
    : [0.7, 1.5];
  const ctx: CoreContext = context ?? {};
  const noBloom = import.meta.env.DEV && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).has('nobloom');
  const useBloom = !reduced && !low && !noBloom;
  const frameloop: 'always' | 'demand' | 'never' = reduced ? 'demand' : hidden ? 'never' : 'always';
  // preserveDrawingBuffer is enabled only for the dev pixel-check load.
  const pixelCheck = import.meta.env.DEV && typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).has('pixelcheck');

  return (
    <>
      <div className={`core-canvas absolute inset-0 z-0 pointer-events-none ${className}`}>
        <Canvas
          dpr={dpr}
          frameloop={frameloop}
          camera={{ position: [0, 0, 21], fov: 50, near: 0.1, far: 80 }}
          gl={{ antialias: !low, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: pixelCheck }}
        >
          <fog attach="fog" args={['#000000', 10, 30]} />

          <ambientLight intensity={0.06} color="#141414" />
          <pointLight position={[0, 0, 0]} intensity={2.5} color="#ffffff" distance={7} decay={2} />
          <pointLight position={[5, 4, 5]} intensity={0.5} color="#e0e0e0" distance={15} />
          <pointLight position={[-5, 3, -4]} intensity={0.35} color="#b8b8b8" distance={12} />
          <pointLight position={[0, -3, 3]} intensity={0.2} color="#a8a8a8" distance={8} />
          <directionalLight position={[0, 6, 2]} intensity={0.12} color="#9a9a9a" />

          <CoreDriver c={ctrl} />
          {!reduced && <AdaptiveResolution min={Math.max(dpr[0], Math.min(1.25, dpr[1]))} max={dpr[1]} />}
          <group>
            <AtomicDispersion c={ctrl} reduced={reduced} dispRef={dispRef} />
            <DustField />
            <Nucleus c={ctrl} dispRef={dispRef} />
            <NucleusStar c={ctrl} reduced={reduced} dispRef={dispRef} />
            <NucleusRingPulse c={ctrl} reduced={reduced} dispRef={dispRef} />
            <ArcReactor dispRef={dispRef} />
            <OuterComplexity c={ctrl} dispRef={dispRef} />
            <Outer2Rings c={ctrl} reduced={reduced} dispRef={dispRef} />
            <Rings c={ctrl} dispRef={dispRef} />
            <HudRings c={ctrl} reduced={reduced} dispRef={dispRef} />
            {!reduced && !low && <Particles c={ctrl} dispRef={dispRef} />}
            {!reduced && !low && <DataTrails c={ctrl} />}
            {!reduced && !low && <InwardPulses c={ctrl} dispRef={dispRef} />}
            {!reduced && !low && <NodeMarkers c={ctrl} />}
            <ResultFlash c={ctrl} resultKey={resultKey} />
            <StateEffects c={ctrl} reduced={reduced} low={low} />
            <TaskEffects c={ctrl} reduced={reduced} />
            <CameraRig c={ctrl} snap={reduced} />
            {import.meta.env.DEV && <CoreCheck />}
          </group>
          {useBloom && (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur intensity={0.32} luminanceThreshold={0.88} luminanceSmoothing={0.12} radius={0.4} />
            </EffectComposer>
          )}
        </Canvas>
      </div>
      <CoreHUD c={ctrl} ctx={ctx} />
    </>
  );
}

export default AICore3D;
