/*
 * HUD top bar, "Triple Pod" design.
 *
 * A skin for the existing top bar. The original search box, full-screen button, status
 * and state elements stay in the app and keep their behaviour; this file only moves and
 * restyles them over the new frames, and hides the theme toggle. It never touches the AI
 * core or any widget. If an element cannot be found, the old bar is left as it was.
 *
 *   const bar = startHudTopbar({ bar, status, search, searchIcon, theme, fullscreen, state });
 *   bar.destroy();
 */

const WIDGETS = ['.hud-weather', '#system-core-slot', '#hud-slot-net', '#hud-slot-grid', '#hud-slot-airspace', '#hud-slot-cortex', '#kaira-chat-host'];
const MARK = 'data-hudtb';
const ACTIVE = /listen|process|think|speak|awake|respond|working|plan|generat/i;
const DOWN = /off|disconnect|error|fail|lost/i;

const n = (v) => Math.round(v * 100) / 100;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const d = (pts, close) => 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + (close ? ' Z' : '');
const P = (pts, o = {}) => `<path d="${d(pts, o.close)}" fill="${o.fill || 'none'}" stroke="${o.s || '#fff'}" stroke-width="${o.w ?? 1}" opacity="${o.o ?? 1}" ${o.x || ''}/>`;
const S = (pts, o = {}) => P(pts, { ...o, close: true, s: 'none', fill: o.fill || '#fff' });
const R = (x, y, w, h, o = {}) => `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(0, w))}" height="${n(h)}" fill="${o.fill || '#fff'}" opacity="${o.o ?? 1}" ${o.x || ''}/>`;
const C = (x, y, r, o = {}) => `<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${o.fill || 'none'}" stroke="${o.s || '#fff'}" stroke-width="${o.w ?? 1}" opacity="${o.o ?? 1}" ${o.x || ''}/>`;
const times = (count, fn) => Array.from({ length: Math.max(0, count) }, (_, i) => fn(i)).join('');
const slashes = (x, y, count, step, h, w, o = 1) => times(count, (i) => P([[x + i * step, y + h], [x + i * step + h, y]], { w, o }));
const poly = (cx, cy, r, k, rot = 0) => Array.from({ length: k }, (_, i) => {
  const a = ((rot + (i * 360) / k) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const spin = (cx, cy, inner, cls) => `<g class="${cls}" style="transform-origin:${n(cx)}px ${n(cy)}px">${inner}</g>`;
const title = (x, y, text, size, length, fill = '#000') => `<text class="title" x="${n(x)}" y="${y}" font-size="${size}" letter-spacing="3" text-anchor="middle" fill="${fill}" textLength="${n(length)}" lengthAdjust="spacingAndGlyphs">${esc(text)}</text>`;

/* Frame shared by the two side pods (the right one is mirrored). */
function sideShell(w) {
  const hull = [[0, 12], [8, 4], [w - 18, 4], [w, 22], [w, 46], [w - 10, 56], [230, 56], [222, 51], [126, 51], [118, 56], [10, 56], [0, 46]];
  const inner = [[5, 14], [11, 8], [w - 20, 8], [w - 5, 23], [w - 5, 44], [w - 12, 51.5], [232, 51.5], [224, 46.5], [124, 46.5], [116, 51.5], [12, 51.5], [5, 44]];
  return P(hull, { close: true, w: 1.8, fill: '#040404' }) + P(inner, { close: true, w: 0.7, o: 0.45 })
    + S([[w - 68, 1], [w - 15, 1], [w + 4, 20], [w + 4, 36], [w - 1, 36], [w - 1, 22], [w - 18, 6], [w - 63, 6]])
    + S([[-4, 28], [-4, 48], [8, 60], [52, 60], [48, 55], [10, 55], [1, 46], [1, 33]])
    + slashes(136, 53.5, 11, 6.6, 6, 2.2);
}

function statusPod(w, status) {
  const down = DOWN.test(status);
  const up = /^online|connected|ready/i.test(status) && !down;
  const tone = down ? '#ff5a5a' : up ? '#fff' : '#bdbdbd';
  const cx = 34;
  const cy = 29.5;
  const s = [sideShell(w)];
  s.push(C(cx, cy, 19, { w: 1.2, s: tone }), C(cx, cy, 12.5, { w: 0.8, o: 0.55 }), C(cx, cy, 6, { w: 0.8, o: 0.55 }));
  s.push(P([[cx - 22, cy], [cx + 22, cy]], { w: 0.7, o: 0.45 }), P([[cx, cy - 22], [cx, cy + 22]], { w: 0.7, o: 0.45 }));
  const at = (deg) => [cx + 18.5 * Math.cos((deg * Math.PI) / 180), cy + 18.5 * Math.sin((deg * Math.PI) / 180)];
  const sweep = times(9, (k) => S([[cx, cy], at(-80 + k * 6), at(-74 + k * 6)], { o: 0.06 + k * 0.07, fill: tone })) + P([[cx, cy], at(-26)], { w: 1.4, s: tone });
  s.push(up ? spin(cx, cy, sweep, 'sweep') : sweep);
  s.push(C(cx, cy, 2.6, { fill: tone, s: 'none' }), C(cx - 9, cy + 7, 2.2, { fill: tone, s: 'none', x: up ? 'class="blink"' : '' }));
  s.push(S([[64, 14], [200, 14], [214, 27], [200, 40], [64, 40]], { fill: tone }), R(69, 18, 3.5, 18, { fill: '#040404' }));
  s.push(title(138, 32, status, 14, Math.min(112, status.length * 17)));
  const count = Math.floor((w - 224 - 25) / 8.2);
  const bar = (i, o, x = '') => {
    const at0 = 224 + i * 8.2;
    return P([[at0 + 4, 15], [at0 + 8.6, 15], [at0 + 4.6, 27], [at0, 27]], { close: true, s: 'none', fill: tone, o, x });
  };
  s.push(times(count, (i) => bar(i, up ? 0.75 : 0.18)));
  if (up) s.push(times(count, (i) => bar(i, 1, `class="run" style="animation-delay:${(i * 0.11).toFixed(2)}s"`)));
  const widths = [1, 3, 1, 1, 4, 2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 1, 1, 4, 2];
  for (let x = 226, i = 0; x < w - 24; i++) {
    const wide = widths[i % widths.length];
    s.push(R(x, 32, wide, 8, { o: 0.6 }));
    x += wide + 1.6;
  }
  return s.join('');
}

function statePod(w, state) {
  const s = [`<g transform="translate(${n(w)} 0) scale(-1 1)">${sideShell(w)}</g>`];
  const end = w - 242;
  s.push(P([[16, 29.5], [end, 29.5]], { w: 0.8, o: 0.5 }));
  const heights = [2, 4, 3, 2, 5, 3, 6, 4, 2, 3, 5, 3, 2, 4, 2, 3, 4, 2, 3, 2];
  for (let x = 22, i = 0; x < end - 5; x += 5.6, i++) {
    const h = heights[i % heights.length];
    s.push(ACTIVE.test(state)
      ? R(x, 29.5 - h * 1.7, 2.6, h * 3.4, { x: `class="wave" style="transform-origin:${n(x + 1.3)}px 29.5px;animation-delay:${((i % 7) * 0.11).toFixed(2)}s"` })
      : R(x, 29.5 - h / 2, 2.6, h));
  }
  s.push(S([[w - 214, 14], [w - 72, 14], [w - 72, 40], [w - 214, 40], [w - 228, 27]]), R(w - 80, 18, 3.5, 18, { fill: '#040404' }));
  s.push(title(w - 150, 32, state, 13, Math.min(116, state.length * 14)));
  s.push(P([[w - 48, 12], [w - 20, 12], [w - 12, 20], [w - 12, 46], [w - 40, 46], [w - 48, 38]], { close: true, w: 1.5, fill: '#0c0c0c', x: 'class="fsframe"' }));
  return s.join('');
}

function searchPod() {
  const s = [];
  s.push(P([[8, 16], [22, 6], [146, 6], [158, 13], [358, 13], [370, 6], [488, 6], [508, 24], [508, 52], [492, 66], [374, 66], [362, 72], [154, 72], [142, 66], [24, 66], [8, 52]], { close: true, w: 2, fill: '#040404' }));
  s.push(P([[13, 18], [24, 10.5], [144, 10.5], [156, 17.5], [360, 17.5], [372, 10.5], [486, 10.5], [503, 26], [503, 50], [490, 61.5], [372, 61.5], [360, 67.5], [156, 67.5], [144, 61.5], [26, 61.5], [13, 50]], { close: true, w: 0.7, o: 0.45 }));
  for (const flip of [false, true]) {
    const m = (v) => (flip ? 516 - v : v);
    s.push(S([[0, 14], [18, 0], [84, 0], [80, 4], [21, 4], [5, 17], [5, 40], [0, 44]].map(([x, y]) => [m(x), y])));
    s.push(S([[0, 52], [22, 72], [84, 72], [80, 76], [19, 76], [0, 59]].map(([x, y]) => [m(x), y])));
  }
  s.push(slashes(208, 2, 15, 6.6, 8, 2.8), slashes(200, 74, 18, 6.6, 8, 2.8));
  s.push(P([[72, 22], [440, 22], [448, 30], [448, 57], [80, 57], [72, 49]], { close: true, w: 1, fill: '#090909', x: 'class="field"' }));
  s.push(R(76, 25, 368, 29, { fill: 'url(#tbdots)' }));
  for (const [x, y, dx, dy] of [[72, 22, 1, 1], [448, 57, -1, -1], [80, 57, 1, -1]]) s.push(P([[x + 13 * dx, y], [x, y], [x, y + 9 * dy]], { w: 2.4, x: 'class="corner"' }));
  s.push(S([[434, 22], [448, 22], [448, 36]]));
  s.push(S(poly(43, 39, 18, 6)), C(41, 37, 6, { s: '#000', w: 2.4 }), P([[45.3, 41.3], [51.5, 47.5]], { s: '#000', w: 2.8 }));
  s.push(spin(476, 39, C(476, 39, 19, { w: 3, o: 0.8, x: 'stroke-dasharray="1.4 4"' }), 'spinr'));
  s.push(spin(476, 39, C(476, 39, 15, { w: 1.2, x: 'stroke-dasharray="25 7 10 7"' }), 'spin'));
  s.push(spin(476, 39, C(476, 39, 11, { w: 3, x: 'stroke-dasharray="17 6"' }), 'spinr'));
  s.push(S(poly(476, 39, 5, 6, 30), { x: 'class="blink"' }));
  return s.join('');
}

function rail(x0, x1, k, flip) {
  const len = x1 - x0;
  if (len < 36) return '';
  const at = (v) => (flip ? x1 + x0 - v : v);
  const pts = len > 140
    ? [[x0, 31], [x0 + len * 0.3, 31], [x0 + len * 0.3 + 12, 21], [x1 - 40, 21], [x1 - 30, 31], [x1, 31]]
    : [[x0, 31], [x1, 31]];
  const s = [P(pts.map(([x, y]) => [at(x), y * k]), { w: 1.1, o: 0.85 }), P([[x0, 37 * k], [x1, 37 * k]], { w: 0.8, o: 0.45, x: 'stroke-dasharray="2 4"' })];
  if (len > 140) {
    const count = Math.min(10, Math.floor((len * 0.4) / 6.8));
    const from = x0 + len * 0.3 + 14;
    s.push(slashes(flip ? at(from) - count * 6.8 : from, 8 * k, count, 6.8, 8 * k, 2.6, 0.9));
  }
  for (const x of [x0 + 3, x1 - 3]) s.push(S([[x - 4, 31 * k], [x, 31 * k - 4], [x + 4, 31 * k], [x, 31 * k + 4]]));
  return s.join('');
}

const CSS = `
:host{pointer-events:none}
svg{position:absolute;left:0;top:0;overflow:visible;pointer-events:none;filter:drop-shadow(0 0 2.5px rgba(255,255,255,.4))}
.title{font-family:'Orbitron','Michroma','Eurostile',sans-serif;font-weight:800}
.sweep{animation:turn 3.2s linear infinite}
.spin{animation:turn 9s linear infinite}.spinr{animation:turn 14s linear infinite reverse}
@keyframes turn{to{transform:rotate(360deg)}}
.blink{animation:blink 1.4s steps(2,start) infinite}
@keyframes blink{50%{opacity:.2}}
.run{opacity:0;animation:run 1.8s linear infinite}
@keyframes run{0%{opacity:1}30%,100%{opacity:0}}
.wave{animation:wave .8s ease-in-out infinite alternate}
@keyframes wave{from{transform:scaleY(.25)}to{transform:scaleY(1)}}
.focus .field{stroke-width:2.2;fill:#141414}
.focus .corner{stroke-width:4}
.fshot .fsframe{fill:#2c2c2c;stroke-width:2.4}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}`;

const sel = (name) => `[${MARK}="${name}"]`;
const MOVED = `position:fixed!important;left:var(--tb-x)!important;top:var(--tb-y)!important;right:auto!important;bottom:auto!important;width:var(--tb-w)!important;height:var(--tb-h)!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;margin:0!important;transform:none!important;translate:none!important;scale:none!important;box-sizing:border-box!important;transition:none!important`;
const BARE = `background:transparent!important;border:0!important;box-shadow:none!important;border-radius:0!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important`;
const PAGE_CSS = `
${sel('bar')}{${BARE};isolation:isolate!important;overflow:visible!important;filter:none!important}
${sel('bar')}::before,${sel('bar')}::after,${sel('search')}::before,${sel('search')}::after{display:none!important}
${sel('search')}{${MOVED};${BARE};display:flex!important;align-items:center!important;padding:0 8px!important}
input${sel('search')},${sel('search')} input,${sel('search')} textarea{flex:1 1 auto!important;width:100%!important;min-width:0!important;height:100%!important;margin:0!important;background:transparent!important;border:0!important;box-shadow:none!important;outline:none!important;color:#fff!important;caret-color:#fff;font-family:'Share Tech Mono',ui-monospace,Menlo,monospace!important;font-size:var(--tb-font)!important;letter-spacing:.5px}
input${sel('search')}::placeholder,${sel('search')} input::placeholder,${sel('search')} textarea::placeholder{color:#b4b4b4!important;opacity:1}
${sel('icon')},${sel('theme')}{display:none!important}
${sel('status')},${sel('state')}{${MOVED};opacity:0!important;overflow:hidden!important}
${sel('full')}{${MOVED};${BARE};display:flex!important;align-items:center!important;justify-content:center!important;padding:0!important;color:#fff!important;cursor:pointer;opacity:1!important}
${sel('full')} svg{width:var(--tb-icon)!important;height:var(--tb-icon)!important}
${sel('full')}:focus-visible{outline:2px solid #fff!important;outline-offset:1px}`;

export function startHudTopbar(options = {}) {
  const opt = { core: '[data-region="core"]', left: '.hud-weather', right: '#hud-slot-grid', ...options };
  for (const key of ['bar', 'status', 'search', 'fullscreen', 'state']) {
    if (!opt[key]) throw new Error(`startHudTopbar: pass a "${key}" selector`);
  }
  const protectedSel = [opt.core, ...WIDGETS].join(',');

  document.getElementById('hud-topbar-host')?.remove();
  const host = document.createElement('div');
  host.id = 'hud-topbar-host';
  host.dataset.hud = 'topbar';
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;margin:0;padding:0;overflow:visible;z-index:-1;pointer-events:none';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>${CSS}</style><svg width="1" height="1"></svg>`;
  const svg = shadow.querySelector('svg');

  const pageStyle = document.createElement('style');
  pageStyle.textContent = PAGE_CSS;
  document.head.appendChild(pageStyle);
  if (!document.getElementById('hud-topbar-fonts')) {
    const font = document.createElement('link');
    font.id = 'hud-topbar-fonts';
    font.rel = 'stylesheet';
    font.href = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@800&family=Share+Tech+Mono&display=swap';
    document.head.appendChild(font);
  }

  let key = '';
  let parts = null;
  let layoutNow = null;
  let dead = false;
  let queued = 0;
  const offsets = new WeakMap();
  const marked = new Set();
  const warned = new Set();
  const warn = (msg) => { if (!warned.has(msg)) { warned.add(msg); console.warn('[hud-topbar] ' + msg); } };

  const find = (root, selector) => { try { return root.querySelector(selector); } catch { warn('invalid selector ' + selector); return null; } };
  const safe = (el) => el && el !== document.body && el !== document.documentElement && !el.matches(protectedSel) && !el.closest(protectedSel) && !el.querySelector(protectedSel);

  function locate() {
    const bar = find(document, opt.bar);
    if (!bar) return null;
    if (!safe(bar)) { warn('bar selector touches the core or a widget; nothing changed'); return null; }
    const out = { bar };
    for (const [name, option] of [['search', 'search'], ['full', 'fullscreen'], ['status', 'status'], ['state', 'state']]) {
      const el = find(bar, opt[option]);
      if (!el || el === bar || !safe(el)) { warn(`"${option}" was not found inside the bar; keeping the old top bar`); return null; }
      out[name] = el;
    }
    out.icon = opt.searchIcon ? find(bar, opt.searchIcon) : null;
    out.theme = opt.theme ? find(bar, opt.theme) : null;
    if (opt.theme && !out.theme) warn('theme toggle not found inside the bar');
    const list = [out.search, out.full, out.status, out.state, out.theme].filter(Boolean);
    if (list.some((a) => list.some((b) => a !== b && a.contains(b)))) { warn('two selectors overlap each other; keeping the old top bar'); return null; }
    return out;
  }

  function release() {
    for (const el of marked) {
      el.removeAttribute(MARK);
      ['--tb-x', '--tb-y', '--tb-w', '--tb-h', '--tb-font', '--tb-icon'].forEach((v) => el.style.removeProperty(v));
      offsets.delete(el);
    }
    marked.clear();
  }

  function mark(el, name) {
    if (!el) return;
    if (el.getAttribute(MARK) !== name) el.setAttribute(MARK, name);
    marked.add(el);
  }

  /* Moves an original element to a screen position, even inside a transformed parent. */
  function place(el, x, y, w, h) {
    const off = offsets.get(el) || { x: 0, y: 0 };
    const apply = () => {
      el.style.setProperty('--tb-x', n(x + off.x) + 'px');
      el.style.setProperty('--tb-y', n(y + off.y) + 'px');
    };
    el.style.setProperty('--tb-w', n(w) + 'px');
    el.style.setProperty('--tb-h', n(h) + 'px');
    apply();
    const r = el.getBoundingClientRect();
    if (r.width && (Math.abs(r.left - x) > 0.5 || Math.abs(r.top - y) > 0.5)) {
      off.x += x - r.left;
      off.y += y - r.top;
      apply();
    }
    offsets.set(el, off);
  }

  /* Keeps the frame layer at the window's top-left, even if the bar itself is transformed. */
  function pinHost() {
    const r = host.getBoundingClientRect();
    if (Math.abs(r.left) <= 0.5 && Math.abs(r.top) <= 0.5) return;
    host.style.left = n((parseFloat(host.style.left) || 0) - r.left) + 'px';
    host.style.top = n((parseFloat(host.style.top) || 0) - r.top) + 'px';
  }

  function measure() {
    const W = innerWidth;
    const H = innerHeight;
    const rect = (s) => { const r = find(document, s)?.getBoundingClientRect(); return r && r.width > 0 ? r : null; };
    const l = rect(opt.left);
    const r = rect(opt.right);
    const colW = l?.width || r?.width || Math.min(376, W * 0.224);
    const leftX = l ? l.left : 14;
    const rightX = r ? r.right : W - 14;
    const top = Math.min(l ? l.top : 64, r ? r.top : 64);
    const k = Math.max(0.45, Math.min(colW / 376, (top - 2) / 60));
    const core = rect(opt.core);
    let cy = core ? core.top + core.height / 2 : H / 2 + 13;
    if (Math.abs(cy - (H / 2 + 13)) > 60) cy = H / 2 + 13;
    const ringTop = cy - Math.min(H * 0.437, W * 0.251);
    const space = rightX - leftX - 2 * colW;
    const kc = Math.max(0.4, Math.min(k, (ringTop - 3) / 84, (space - 40) / 516));
    return { W, H, colW, leftX, rightX, k, kc, centerX: W / 2 - 258 * kc };
  }

  const clean = (el, fallback) => {
    const text = (el.textContent || '').replace(/[^\p{L}\p{N} .·-]/gu, ' ').replace(/\s+/g, ' ').trim();
    return (text || fallback).toUpperCase().slice(0, 14);
  };

  function draw(g, status, state) {
    const w = g.colW / g.k;
    const leftEnd = g.leftX + g.colW;
    const rightStart = g.rightX - g.colW;
    const centerEnd = g.centerX + 516 * g.kc;
    svg.innerHTML = '<defs><pattern id="tbdots" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#fff" opacity=".17"/></pattern></defs>'
      + rail(leftEnd + 8 * g.k, g.centerX - 4, g.k, false)
      + rail(centerEnd + 4, rightStart - 8 * g.k, g.k, true)
      + `<g class="pod left" transform="translate(${n(g.leftX)} 0) scale(${n(g.k * 1000) / 1000})">${statusPod(w, status)}</g>`
      + `<g class="pod center" transform="translate(${n(g.centerX)} 0) scale(${n(g.kc * 1000) / 1000})">${searchPod()}</g>`
      + `<g class="pod right" transform="translate(${n(rightStart)} 0) scale(${n(g.k * 1000) / 1000})">${statePod(w, state)}</g>`;
  }

  function update() {
    if (dead) return;
    const next = locate();
    if (!next) { release(); host.remove(); parts = null; key = ''; return; }
    if (parts && Object.keys(next).some((name) => parts[name] !== next[name])) release();
    parts = next;
    if (host.parentElement !== parts.bar) parts.bar.prepend(host);
    for (const name of ['bar', 'search', 'full', 'status', 'state', 'icon', 'theme']) mark(parts[name], name);

    const g = measure();
    layoutNow = g;
    const status = clean(parts.status, 'OFFLINE');
    const state = clean(parts.state, 'STANDBY');
    const nextKey = [g.W, g.H, g.colW, g.leftX, g.rightX, g.k, g.kc, status, state].join('|');
    if (nextKey !== key) { key = nextKey; draw(g, status, state); }

    pinHost();
    const rightStart = g.rightX - g.colW;
    const w = g.colW / g.k;
    parts.search.style.setProperty('--tb-font', n(Math.max(12, 17 * g.kc)) + 'px');
    place(parts.search, g.centerX + 78 * g.kc, 24 * g.kc, 356 * g.kc, 31 * g.kc);
    parts.full.style.setProperty('--tb-icon', n(Math.max(14, 20 * g.k)) + 'px');
    place(parts.full, rightStart + (w - 48) * g.k, 12 * g.k, 36 * g.k, 34 * g.k);
    place(parts.status, g.leftX + 64 * g.k, 14 * g.k, 150 * g.k, 26 * g.k);
    place(parts.state, rightStart + (w - 228) * g.k, 14 * g.k, 156 * g.k, 26 * g.k);
    svg.classList.toggle('focus', parts.search.contains(document.activeElement));
    svg.classList.toggle('fshot', parts.full.matches(':hover'));
  }

  const schedule = () => { if (!queued && !dead) queued = requestAnimationFrame(() => { queued = 0; update(); }); };
  const watch = new MutationObserver(schedule);
  watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  const events = ['resize', 'fullscreenchange', 'webkitfullscreenchange', 'focusin', 'focusout', 'pointerover', 'pointerout'];
  events.forEach((e) => addEventListener(e, schedule));
  const timer = setInterval(update, 200);
  update();

  const api = {
    update,
    /* For testing: pod positions, widgets touched, and whether the controls can be clicked. */
    geometry() {
      const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const pods = [...svg.querySelectorAll('.pod')].map((p) => p.getBoundingClientRect());
      const overlaps = WIDGETS.filter((s) => s !== '#kaira-chat-host' && [...document.querySelectorAll(s)].some((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && pods.some((p) => hits(p, r));
      }));
      const clickable = (el) => {
        if (!el) return false;
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(top) && (top === el || el.contains(top));
      };
      return {
        active: Boolean(parts),
        window: [innerWidth, innerHeight],
        pods: pods.map((p) => ({ left: Math.round(p.left), top: Math.round(p.top), right: Math.round(p.right), bottom: Math.round(p.bottom) })),
        overlaps,
        searchClickable: clickable(parts?.search),
        fullscreenClickable: clickable(parts?.full),
        themeHidden: !parts?.theme || getComputedStyle(parts.theme).display === 'none',
        scale: layoutNow && [n(layoutNow.k), n(layoutNow.kc)],
      };
    },
    destroy() {
      if (dead) return;
      dead = true;
      clearInterval(timer);
      cancelAnimationFrame(queued);
      watch.disconnect();
      events.forEach((e) => removeEventListener(e, schedule));
      release();
      pageStyle.remove();
      host.remove();
      if (window.hudTopbar === api) delete window.hudTopbar;
    },
  };
  window.hudTopbar = api;
  return api;
}
