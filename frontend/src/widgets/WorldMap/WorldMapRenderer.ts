import {
  getCoastlines, getGraticule, getLandDots, globeBasis, slerp, toVec,
  type GlobeRotation, type Vec3,
} from './globeGeo';
import type { EventFilters, MapArc, MapDataset, MapEvent, RenderFlags } from './types';
import { EMPTY_DATASET } from './types';

/**
 * Orthographic globe renderer.
 * A dot-matrix Earth (Natural Earth outlines rasterized to lon/lat dots),
 * gentle graticule, pulsing network nodes, lifted great-circle arcs, and
 * event markers — all projected to a sphere and back-face culled.
 */

const COL = {
  sphereLight: '#0B1A33',
  sphereMid: '#071228',
  sphereEdge: '#02050B',
  rim: '191, 217, 255',
  glow: '111, 168, 255',
  dotNear: '191, 217, 255',
  dotMid: '111, 168, 255',
  dotFar: '111, 168, 255',
  grid: '191, 217, 255',
  coast: '25, 227, 192',
  cyan: '101, 207, 255',
  violet: '167, 139, 250',
  teal: '53, 224, 193',
  amber: '255, 190, 112',
  white: '247, 250, 255',
};

const TONE_RGB: Record<MapArc['tone'], string> = {
  cyan: COL.cyan, violet: COL.violet, teal: COL.teal,
};

function nodeRgb(weight: number): string {
  if (weight >= 0.67) return '255, 163, 64';
  if (weight >= 0.34) return '143, 180, 255';
  return '94, 234, 212';
}

export interface RendererSelection { kind: 'node' | 'event'; id: string }

export interface RendererCallbacks {
  onSelect: (sel: RendererSelection | null) => void;
  onHover?: (label: string | null) => void;
}

export interface RendererOptions {
  /** Compact widget globe: 30fps cap, no hover labels, no scan band. */
  compact?: boolean;
}

interface ScreenNode { id: string; x: number; y: number; r: number }
interface ScreenEvent { id: string; x: number; y: number }

const PARTICLE_COUNT = 48;
const RING_PERIOD = 1.6;
const AUTO_ROTATE_DEG_PER_S = 6;
const RESUME_AFTER_MS = 3000;
const GLOBE_FIT = 0.425; // radius = 0.425 * min(w,h) → 85% diameter
const TAU = Math.PI * 2;

export class WorldMapRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private w = 0;
  private h = 0;
  private raf = 0;
  private running = false;
  private t = 0;
  private lastTs = 0;
  private data: MapDataset = EMPTY_DATASET;
  private flags: RenderFlags = {
    paused: false, arcs: true, nodes: true, sweep: true, borders: true,
  };
  private filters: EventFilters = { categories: new Set(), severities: new Set() };
  private selected: RendererSelection | null = null;
  private hoverId: string | null = null;
  private screenNodes: ScreenNode[] = [];
  private screenEvents: ScreenEvent[] = [];
  private particles: { x: number; y: number; vx: number; vy: number; a: number }[] = [];
  private ro: ResizeObserver | null = null;
  private lowPerf = false;
  private compact = false;
  private reduced = false;
  private frameMs = 0;
  private lastDrawTs = 0;
  private resumeAfterVisible = false;
  private rot: GlobeRotation = { lon: -20, lat: 18 };
  private dragging = false;
  private dragMoved = false;
  private hovering = false;
  private resumeAt = 0;
  private lastPX = 0;
  private lastPY = 0;
  private nodeVecs = new Map<string, Vec3>();
  private onVisibility = () => {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      if (this.running) {
        this.running = false;
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
        this.resumeAfterVisible = true;
      }
    } else if (this.resumeAfterVisible) {
      this.resumeAfterVisible = false;
      this.start();
    }
  };
  private callbacks: RendererCallbacks;

  constructor(canvas: HTMLCanvasElement, callbacks: RendererCallbacks, opts?: RendererOptions) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('2d context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.compact = opts?.compact ?? false;
    const rnd = (i: number) => (Math.sin(i * 127.1) * 43758.5453) % 1;
    this.particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const r1 = Math.abs(rnd(i + 1));
      const r2 = Math.abs(rnd(i + 2));
      const r3 = Math.abs(rnd(i + 3));
      const r4 = Math.abs(rnd(i + 4));
      return {
        x: r1, y: r2,
        vx: (r3 - 0.5) * 0.008,
        vy: (r4 - 0.5) * 0.005,
        a: 0.08 + r3 * 0.16,
      };
    });
    this.updateFrameCap();
    this.canvas.style.cursor = 'grab';
    this.resize();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement ?? canvas);
    this.ro.observe(canvas);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
    }
  }

  setData(d: MapDataset) {
    if (d !== this.data) this.nodeVecs.clear();
    this.data = d;
  }
  setFlags(f: Partial<RenderFlags>) { this.flags = { ...this.flags, ...f }; }
  setFilters(f: EventFilters) { this.filters = f; }
  setSelected(s: RendererSelection | null) { this.selected = s; }

  setCompact(v: boolean) {
    if (this.compact === v) return;
    this.compact = v;
    this.updateFrameCap();
  }

  setReducedMotion(v: boolean) { this.reduced = v; }

  /** Low-power mode: 1× pixel ratio, no particles, lighter node rendering. */
  setLowPerf(v: boolean) {
    if (this.lowPerf === v) return;
    this.lowPerf = v;
    this.updateFrameCap();
    this.resize();
  }

  private updateFrameCap() {
    this.frameMs = this.compact || this.lowPerf ? 1000 / 30 : 0;
  }

  resize() {
    const parent = this.canvas.parentElement;
    const cssW = parent?.clientWidth ?? this.canvas.clientWidth;
    const cssH = parent?.clientHeight ?? this.canvas.clientHeight;
    // Ignore zero-size measurement (hidden/detached) — rebuilding for a
    // 0×0 canvas is what left the map blank after some layout changes.
    if (!cssW || !cssH) return;
    this.dpr = this.lowPerf ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.w = cssW;
    this.h = cssH;
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    // Repaint immediately: a resize clears the bitmap, so a paused renderer
    // would otherwise stay blank until the next animation frame.
    this.draw();
  }

  start() {
    if (this.running) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.resumeAfterVisible = true;
      return;
    }
    this.running = true;
    this.lastTs = 0;
    this.lastDrawTs = 0;
    const loop = (ts: number) => {
      if (!this.running) return;
      const dt = this.lastTs ? Math.min((ts - this.lastTs) / 1000, 0.1) : 0.016;
      this.lastTs = ts;
      // Optional frame-rate cap (compact widget / low-power mode).
      if (this.frameMs && this.lastDrawTs && ts - this.lastDrawTs < this.frameMs) {
        this.raf = requestAnimationFrame(loop);
        return;
      }
      this.lastDrawTs = ts;
      if (!this.flags.paused && !this.reduced) this.t += dt;
      const canSpin = !this.flags.paused && !this.reduced
        && !this.dragging && !this.hovering && ts >= this.resumeAt;
      if (canSpin) {
        this.rot.lon += AUTO_ROTATE_DEG_PER_S * dt;
        if (this.rot.lon > 180) this.rot.lon -= 360;
      }
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  dispose() {
    this.stop();
    this.ro?.disconnect();
    this.ro = null;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibility);
    }
  }

  /** Hit-test in CSS pixels; returns selection or null. */
  pick(x: number, y: number): RendererSelection | null {
    let best: ScreenNode | null = null;
    let bestD = 14;
    for (const n of this.screenNodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestD + n.r) { bestD = d; best = n; }
    }
    if (best) return { kind: 'node', id: best.id };
    let bestE: { id: string; d: number } | null = null;
    for (const e of this.screenEvents) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < 10 && (!bestE || d < bestE.d)) bestE = { id: e.id, d };
    }
    if (bestE) return { kind: 'event', id: bestE.id };
    return null;
  }

  private visibleEvents(): MapEvent[] {
    const { categories, severities } = this.filters;
    return this.data.events.filter((e) => {
      const catOk = categories.size === 0 || categories.has(e.category);
      const sevOk = severities.size === 0 || (e.severity !== null && severities.has(e.severity));
      return catOk && sevOk;
    });
  }

  private vecForNode(id: string): Vec3 | null {
    let v = this.nodeVecs.get(id);
    if (v) return v;
    const n = this.data.nodes.find((x) => x.id === id);
    if (!n) return null;
    v = toVec(n.lon, n.lat);
    this.nodeVecs.set(id, v);
    return v;
  }

  private draw() {
    const { ctx, w, h, dpr } = this;
    if (!w || !h) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const R = Math.min(w, h) * GLOBE_FIT;
    const cx = w / 2;
    const cy = h / 2;
    const b = globeBasis(this.rot);
    this.drawSphere(cx, cy, R);
    this.drawGraticule(cx, cy, R, b);
    this.drawLandDots(cx, cy, R, b);
    if (this.flags.borders && !this.compact) this.drawCoastlines(cx, cy, R, b);
    const events = this.visibleEvents();
    const eventById = new Map(events.map((e) => [e.id, e]));
    if (this.flags.arcs) this.drawArcs(eventById, cx, cy, R, b);
    this.drawRings(events, cx, cy, R, b);
    this.screenEvents = [];
    if (this.flags.nodes) this.drawNodes(cx, cy, R, b);
    this.drawEventMarkers(events, cx, cy, R, b);
    if (this.flags.sweep && !this.compact) this.drawSweep();
    this.drawParticles();
  }

  private drawSphere(cx: number, cy: number, R: number) {
    const { ctx } = this;
    // outer atmosphere glow
    const glow = ctx.createRadialGradient(cx, cy, R * 0.86, cx, cy, R * 1.24);
    glow.addColorStop(0, `rgba(${COL.glow}, 0)`);
    glow.addColorStop(0.55, `rgba(${COL.glow}, 0.35)`);
    glow.addColorStop(1, `rgba(${COL.glow}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.24, 0, TAU);
    ctx.fill();
    // sphere body — light from the upper left
    const body = ctx.createRadialGradient(
      cx - R * 0.36, cy - R * 0.4, R * 0.06,
      cx, cy, R * 1.02,
    );
    body.addColorStop(0, COL.sphereLight);
    body.addColorStop(0.55, COL.sphereMid);
    body.addColorStop(1, COL.sphereEdge);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fill();
    // rim light
    ctx.strokeStyle = `rgba(${COL.rim}, 0.5)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.stroke();
  }

  private drawGraticule(cx: number, cy: number, R: number, b: ReturnType<typeof globeBasis>) {
    const { ctx } = this;
    const [rx, ry, rz] = b.right;
    const [ux, uy, uz] = b.up;
    const [fx, fy, fz] = b.front;
    ctx.strokeStyle = `rgba(${COL.grid}, 0.10)`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const line of getGraticule()) {
      let pen = false;
      for (const v of line.v) {
        const z = v[0] * fx + v[1] * fy + v[2] * fz;
        if (z <= 0.02) { pen = false; continue; }
        const x = cx + R * (v[0] * rx + v[1] * ry + v[2] * rz);
        const y = cy - R * (v[0] * ux + v[1] * uy + v[2] * uz);
        if (pen) ctx.lineTo(x, y);
        else { ctx.moveTo(x, y); pen = true; }
      }
    }
    ctx.stroke();
  }

  private drawLandDots(cx: number, cy: number, R: number, b: ReturnType<typeof globeBasis>) {
    const { ctx } = this;
    const [rx, ry, rz] = b.right;
    const [ux, uy, uz] = b.up;
    const [fx, fy, fz] = b.front;
    const near = new Path2D();
    const mid = new Path2D();
    const far = new Path2D();
    for (const d of getLandDots()) {
      const v = d.v;
      const z = v[0] * fx + v[1] * fy + v[2] * fz;
      if (z < 0.12) continue;
      const x = cx + R * (v[0] * rx + v[1] * ry + v[2] * rz);
      const y = cy - R * (v[0] * ux + v[1] * uy + v[2] * uz);
      const p = z >= 0.62 ? near : z >= 0.3 ? mid : far;
      p.rect(x - 0.6, y - 0.6, 1.2, 1.2);
    }
    ctx.fillStyle = `rgba(${COL.dotNear}, 0.82)`; ctx.fill(near);
    ctx.fillStyle = `rgba(${COL.dotMid}, 0.58)`; ctx.fill(mid);
    ctx.fillStyle = `rgba(${COL.dotFar}, 0.30)`; ctx.fill(far);
  }

  private drawCoastlines(cx: number, cy: number, R: number, b: ReturnType<typeof globeBasis>) {
    const { ctx } = this;
    const [rx, ry, rz] = b.right;
    const [ux, uy, uz] = b.up;
    const [fx, fy, fz] = b.front;
    ctx.strokeStyle = `rgba(${COL.coast}, 0.35)`;
    ctx.lineWidth = 1;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const ring of getCoastlines()) {
      let pen = false;
      for (const v of ring) {
        const z = v[0] * fx + v[1] * fy + v[2] * fz;
        if (z <= 0.02) { pen = false; continue; }
        const x = cx + R * (v[0] * rx + v[1] * ry + v[2] * rz);
        const y = cy - R * (v[0] * ux + v[1] * uy + v[2] * uz);
        if (pen) ctx.lineTo(x, y);
        else { ctx.moveTo(x, y); pen = true; }
      }
    }
    ctx.stroke();
  }

  private drawArcs(
    eventById: Map<string, MapEvent>,
    cx: number, cy: number, R: number, b: ReturnType<typeof globeBasis>,
  ) {
    const { ctx, t } = this;
    const [rx, ry, rz] = b.right;
    const [ux, uy, uz] = b.up;
    const [fx, fy, fz] = b.front;
    let selectedPath: string | null = null;
    if (this.selected?.kind === 'event') {
      const selEvent = eventById.get(this.selected.id);
      if (selEvent?.fromId && selEvent?.toId) selectedPath = `${selEvent.fromId}>${selEvent.toId}`;
    }
    const N = 32;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const arc of this.data.arcs) {
      const a = this.vecForNode(arc.fromId);
      const bEnd = this.vecForNode(arc.toId);
      if (!a || !bEnd) continue;
      const p = (t * arc.speed + arc.phase) % 1;
      const env = Math.sin(Math.PI * p);
      const rgb = TONE_RGB[arc.tone];

      // lift the great circle slightly above the surface
      const arr = new Float64Array(3 * (N + 1));
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        const dir = slerp(a, bEnd, s);
        const lift = 1 + 0.07 * Math.sin(Math.PI * s);
        const px = dir[0] * lift, py = dir[1] * lift, pz = dir[2] * lift;
        arr[i * 3] = cx + R * (px * rx + py * ry + pz * rz);
        arr[i * 3 + 1] = cy - R * (px * ux + py * uy + pz * uz);
        arr[i * 3 + 2] = px * fx + py * fy + pz * fz; // z: >0 on near hemisphere
      }

      // interpolated point at parameter s ∈ [0, 1]
      const at = (s: number): [number, number, number] => {
        const f = Math.max(0, Math.min(1, s)) * N;
        const i0 = Math.floor(f);
        const i1 = Math.min(N, i0 + 1);
        const u = f - i0;
        return [
          arr[i0 * 3] + (arr[i1 * 3] - arr[i0 * 3]) * u,
          arr[i0 * 3 + 1] + (arr[i1 * 3 + 1] - arr[i0 * 3 + 1]) * u,
          arr[i0 * 3 + 2] + (arr[i1 * 3 + 2] - arr[i0 * 3 + 2]) * u,
        ];
      };

      // faint full arc
      ctx.beginPath();
      let pen = false;
      for (let i = 0; i <= N; i++) {
        if (arr[i * 3 + 2] <= 0.02) { pen = false; continue; }
        if (pen) ctx.lineTo(arr[i * 3], arr[i * 3 + 1]);
        else { ctx.moveTo(arr[i * 3], arr[i * 3 + 1]); pen = true; }
      }
      ctx.strokeStyle = `rgba(${rgb}, ${0.06 + env * 0.1})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // luminous packet with short trail
      const trail = 0.06;
      ctx.beginPath();
      pen = false;
      for (let i = 0; i <= 8; i++) {
        const [x, y, z] = at(p - trail + (trail * i) / 8);
        if (z <= 0.02) { pen = false; continue; }
        if (pen) ctx.lineTo(x, y);
        else { ctx.moveTo(x, y); pen = true; }
      }
      ctx.strokeStyle = `rgba(${rgb}, ${0.55 * env})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // head glow (only when the head is on the near hemisphere)
      const hi = Math.round(p * N);
      if (arr[hi * 3 + 2] > 0.05) {
        const hx = arr[hi * 3];
        const hy = arr[hi * 3 + 1];
        const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 5);
        g.addColorStop(0, `rgba(${COL.white}, ${0.9 * env})`);
        g.addColorStop(0.4, `rgba(${rgb}, ${0.7 * env})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(hx, hy, 5, 0, TAU);
        ctx.fill();
      }

      // selected-event highlight arc (source → destination)
      if (selectedPath === `${arc.fromId}>${arc.toId}`) {
        const isSim = eventById.get(this.selected!.id as string)?.simulated ?? true;
        ctx.strokeStyle = isSim ? `rgba(${COL.amber}, 0.85)` : `rgba(${COL.teal}, 0.85)`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        pen = false;
        for (let i = 0; i <= N; i++) {
          if (arr[i * 3 + 2] <= 0.02) { pen = false; continue; }
          if (pen) ctx.lineTo(arr[i * 3], arr[i * 3 + 1]);
          else { ctx.moveTo(arr[i * 3], arr[i * 3 + 1]); pen = true; }
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawRings(
    events: MapEvent[],
    cx: number, cy: number, R: number, b: ReturnType<typeof globeBasis>,
  ) {
    const { ctx, t } = this;
    const [rx, ry, rz] = b.right;
    const [ux, uy, uz] = b.up;
    const [fx, fy, fz] = b.front;
    const proj = (v: Vec3) => {
      const z = v[0] * fx + v[1] * fy + v[2] * fz;
      return {
        x: cx + R * (v[0] * rx + v[1] * ry + v[2] * rz),
        y: cy - R * (v[0] * ux + v[1] * uy + v[2] * uz),
        z,
      };
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    const ringFrom = (x: number, y: number, age: number, rgb: string, maxR: number) => {
      const r = 3 + age * maxR;
      const a = (1 - age) * 0.45;
      ctx.strokeStyle = `rgba(${rgb}, ${a})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
    };

    // selected node / event emits expanding signal rings
    if (this.selected) {
      let v: Vec3 | null = null;
      let simulated = true;
      if (this.selected.kind === 'node') {
        const n = this.data.nodes.find((x) => x.id === this.selected!.id);
        if (n) { v = this.vecForNode(n.id); simulated = n.simulated; }
      } else {
        const e = events.find((x) => x.id === this.selected!.id)
          ?? this.data.events.find((x) => x.id === this.selected!.id);
        if (e) { v = toVec(e.lon, e.lat); simulated = e.simulated; }
      }
      if (v) {
        const { x, y, z } = proj(v);
        if (z > 0.05) {
          const age = (t % RING_PERIOD) / RING_PERIOD;
          ringFrom(x, y, age, simulated ? COL.amber : COL.teal, R * 0.3);
        }
      }
    }
    // periodic faint rings from visible events (front hemisphere only)
    events.slice(0, 20).forEach((e, i) => {
      const age = (t / (RING_PERIOD * 2.2) + i * 0.13) % 1;
      if (age > 0.85) return;
      const { x, y, z } = proj(toVec(e.lon, e.lat));
      if (z <= 0.05) return;
      ringFrom(x, y, age / 0.85, e.simulated ? COL.amber : COL.cyan, Math.max(12, R * 0.28));
    });
    ctx.restore();
  }

  private drawNodes(cx: number, cy: number, R: number, b: ReturnType<typeof globeBasis>) {
    const { ctx, t } = this;
    const [rx, ry, rz] = b.right;
    const [ux, uy, uz] = b.up;
    const [fx, fy, fz] = b.front;
    const scale = Math.max(0.55, Math.min(1.35, R / 160));
    this.screenNodes = [];
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const n of this.data.nodes) {
      const v = this.vecForNode(n.id);
      if (!v) continue;
      const z = v[0] * fx + v[1] * fy + v[2] * fz;
      if (z <= 0.05) continue;
      const x = cx + R * (v[0] * rx + v[1] * ry + v[2] * rz);
      const y = cy - R * (v[0] * ux + v[1] * uy + v[2] * uz);
      const pulse = 0.65 + 0.35 * Math.sin(t * n.pulseSpeed + n.pulsePhase);
      const base = (2.2 + n.weight * 3.2) * scale;
      const r = base * pulse;
      this.screenNodes.push({ id: n.id, x, y, r: base + 4 });
      const rgb = nodeRgb(n.weight);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
      g.addColorStop(0, `rgba(${COL.white}, ${0.75 * pulse})`);
      g.addColorStop(0.25, `rgba(${rgb}, ${0.55 * pulse})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 3.2, 0, TAU);
      ctx.fill();
      if (!this.lowPerf) {
        ctx.fillStyle = `rgba(${COL.white}, ${0.85 * pulse})`;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.8, r * 0.45), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // labels for hovered / selected nodes — expanded view only
    if (!this.compact) {
      const focusId = this.hoverId
        ?? (this.selected?.kind === 'node' ? this.selected.id : null);
      if (focusId) {
        const n = this.data.nodes.find((x) => x.id === focusId);
        const v = n ? this.vecForNode(n.id) : null;
        if (n && v) {
          const z = v[0] * fx + v[1] * fy + v[2] * fz;
          if (z > 0.05) {
            const x = cx + R * (v[0] * rx + v[1] * ry + v[2] * rz);
            const y = cy - R * (v[0] * ux + v[1] * uy + v[2] * uz);
            this.drawLabel(n.label, x, y - 10, n.simulated);
          }
        }
      }
    }
  }

  private drawEventMarkers(
    events: MapEvent[],
    cx: number, cy: number, R: number, b: ReturnType<typeof globeBasis>,
  ) {
    const { ctx, t } = this;
    const [rx, ry, rz] = b.right;
    const [ux, uy, uz] = b.up;
    const [fx, fy, fz] = b.front;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const e of events) {
      const v = toVec(e.lon, e.lat);
      const z = v[0] * fx + v[1] * fy + v[2] * fz;
      if (z <= 0.05) continue;
      const x = cx + R * (v[0] * rx + v[1] * ry + v[2] * rz);
      const y = cy - R * (v[0] * ux + v[1] * uy + v[2] * uz);
      this.screenEvents.push({ id: e.id, x, y });
      const selected = this.selected?.kind === 'event' && this.selected.id === e.id;
      const rgb = e.simulated ? COL.amber : COL.teal;
      const pulse = selected ? 0.9 + 0.1 * Math.sin(t * 6) : 0.55;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.PI / 4);
      const s = selected ? 4.5 : 3;
      ctx.strokeStyle = `rgba(${rgb}, ${pulse})`;
      ctx.lineWidth = selected ? 1.6 : 1.1;
      ctx.strokeRect(-s / 2, -s / 2, s, s);
      ctx.restore();
      if (selected) {
        if (!this.compact) this.drawLabel(e.title, x, y - 12, e.simulated);
        // source → destination endpoints highlight
        if (e.fromId && e.toId) {
          for (const id of [e.fromId, e.toId]) {
            const nv = this.vecForNode(id);
            if (!nv) continue;
            const nz = nv[0] * fx + nv[1] * fy + nv[2] * fz;
            if (nz <= 0.05) continue;
            const nx = cx + R * (nv[0] * rx + nv[1] * ry + nv[2] * rz);
            const ny = cy - R * (nv[0] * ux + nv[1] * uy + nv[2] * uz);
            ctx.strokeStyle = e.simulated ? `rgba(${COL.amber}, 0.9)` : `rgba(${COL.teal}, 0.9)`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(nx, ny, 6 + Math.sin(t * 5) * 1.5, 0, TAU);
            ctx.stroke();
          }
        }
      }
    }
    ctx.restore();
  }

  private drawLabel(text: string, x: number, y: number, simulated: boolean) {
    const { ctx } = this;
    const max = 34;
    const label = text.length > max ? `${text.slice(0, max - 1)}…` : text;
    ctx.save();
    ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    const wpx = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(3, 4, 5, 0.82)';
    ctx.strokeStyle = simulated ? `rgba(${COL.amber}, 0.45)` : `rgba(${COL.cyan}, 0.4)`;
    ctx.lineWidth = 1;
    const bx = Math.min(Math.max(x, wpx / 2 + 2), this.w - wpx / 2 - 2);
    ctx.beginPath();
    ctx.roundRect(bx - wpx / 2, y - 11, wpx, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = simulated ? `rgba(${COL.amber}, 0.95)` : `rgba(${COL.white}, 0.92)`;
    ctx.fillText(label, bx, y - 1);
    ctx.restore();
  }

  private drawSweep() {
    const { ctx, w, h, t } = this;
    const span = 1.35;
    const p = (t * 0.085) % span;
    const x = (p - 0.18) * w;
    const bandW = Math.max(36, w * 0.14);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(x - bandW, 0, x + 8, 0);
    g.addColorStop(0, `rgba(${COL.cyan}, 0)`);
    g.addColorStop(0.75, `rgba(${COL.cyan}, 0.07)`);
    g.addColorStop(0.97, `rgba(${COL.cyan}, 0.16)`);
    g.addColorStop(1, `rgba(${COL.white}, 0.0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - bandW, 0, bandW + 8, h);
    ctx.fillStyle = `rgba(${COL.white}, 0.14)`;
    ctx.fillRect(x, 0, 1, h);
    ctx.restore();
  }

  private drawParticles() {
    if (this.lowPerf) return;
    const { ctx, w, h, t } = this;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.particles) {
      const x = (((p.x + p.vx * t) % 1) + 1) % 1 * w;
      const y = (((p.y + p.vy * t + Math.sin(t * 0.3 + p.x * 20) * 0.004) % 1) + 1) % 1 * h;
      ctx.fillStyle = `rgba(${COL.white}, ${p.a})`;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.restore();
  }

  pointerEnter() {
    this.hovering = true;
  }

  pointerLeave() {
    this.hovering = false;
    if (!this.dragging) {
      this.resumeAt = performance.now() + RESUME_AFTER_MS;
      this.canvas.style.cursor = this.hoverId ? 'pointer' : 'grab';
    }
  }

  pointerDown(cssX: number, cssY: number) {
    this.dragging = true;
    this.dragMoved = false;
    this.lastPX = cssX;
    this.lastPY = cssY;
    this.resumeAt = 0;
    this.canvas.style.cursor = 'grabbing';
  }

  pointerMove(cssX: number, cssY: number) {
    if (this.dragging) {
      const dx = cssX - this.lastPX;
      const dy = cssY - this.lastPY;
      if (Math.abs(dx) + Math.abs(dy) > 0.5) this.dragMoved = true;
      this.lastPX = cssX;
      this.lastPY = cssY;
      const R = Math.min(this.w, this.h) * GLOBE_FIT || 1;
      const degPerPx = 90 / R;
      this.rot.lon -= dx * degPerPx;
      this.rot.lat = Math.max(-70, Math.min(70, this.rot.lat + dy * degPerPx));
      if (this.rot.lon > 180) this.rot.lon -= 360;
      if (this.rot.lon < -180) this.rot.lon += 360;
      // instant feedback even between capped animation frames
      this.draw();
      return;
    }
    const hit = this.pick(cssX, cssY);
    const id = hit?.kind === 'node' ? hit.id : null;
    if (id !== this.hoverId) {
      this.hoverId = id;
      const n = id ? this.data.nodes.find((x) => x.id === id) : null;
      this.callbacks.onHover?.(n?.label ?? null);
    }
    this.canvas.style.cursor = hit ? 'pointer' : 'grab';
  }

  pointerUp() {
    if (!this.dragging) return;
    this.dragging = false;
    this.resumeAt = performance.now() + RESUME_AFTER_MS;
    this.canvas.style.cursor = 'grab';
  }

  pointerClick(cssX: number, cssY: number) {
    if (this.dragMoved) { this.dragMoved = false; return; }
    const hit = this.pick(cssX, cssY);
    this.callbacks.onSelect(hit);
  }
}
