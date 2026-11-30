// HUD layout: adapts to any window or display size. Widgets, clock and chat box are only resized and moved
// (artwork unchanged), gaps stay even in both columns, and the AI core is resized to stay centred and clear. Do not edit.
// Usage:  import { startHudLayout } from './hud-layout.js'
//         const layout = startHudLayout({ chat: '.chat-box-root' });   // later: layout.destroy()
const LEFT = ['.hud-weather', '#system-core-slot', '#hud-slot-net'];
const RIGHT = ['#hud-slot-grid', '#hud-slot-airspace', '#hud-slot-cortex'];
const CLOCK = '.hud-clock', CORE = '[data-region="core"]', TOPBAR = '[data-region="topbar"]';
// these may re-read their own on-screen size, so their layout width is held fixed while they are scaled
const PINNED = ['.hud-weather', CLOCK];
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// box around what is really painted (widget artwork has empty space around it)
function visibleBox(root) {
  let box = null;
  const add = (r, clip) => {
    const l = Math.max(r.left, clip.l), t = Math.max(r.top, clip.t), rt = Math.min(r.right, clip.r), b = Math.min(r.bottom, clip.b);
    if (rt <= l && b <= t) return;
    if (rt < l || b < t) return;
    box = box ? { left: Math.min(box.left, l), top: Math.min(box.top, t), right: Math.max(box.right, rt), bottom: Math.max(box.bottom, b) } : { left: l, top: t, right: rt, bottom: b };
  };
  const clear = (c) => !c || c === 'none' || c === 'transparent' || /,\s*0\)$/.test(c);
  function walk(node, clip) {
    const tag = node.localName;
    if (['defs', 'clipPath', 'pattern', 'mask', 'style', 'script', 'title', 'animate', 'animateTransform'].includes(tag)) return;
    const s = getComputedStyle(node);
    if (s.display === 'none' || Number(s.opacity) === 0) return;
    const svg = node instanceof SVGElement;
    const shown = s.visibility !== 'hidden';
    if (svg) {
      if (node.hasAttribute('clip-path')) return;
      if (['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'image', 'use'].includes(tag)) {
        const filled = s.fill !== 'none' && Number(s.fillOpacity) > 0 && tag !== 'line';
        const stroked = s.stroke !== 'none' && Number(s.strokeOpacity) > 0;
        const empty = tag === 'text' && !node.textContent.trim();
        if (shown && !empty && (filled || stroked || tag === 'image' || tag === 'use')) add(node.getBoundingClientRect(), clip);
        return;
      }
    } else if (shown) {
      const text = [...node.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const border = ['Top', 'Right', 'Bottom', 'Left'].some((k) => parseFloat(s['border' + k + 'Width']) > 0 && !clear(s['border' + k + 'Color']));
      if (text || border || !clear(s.backgroundColor) || s.backgroundImage !== 'none' || ['img', 'canvas', 'input', 'textarea', 'button'].includes(tag)) add(node.getBoundingClientRect(), clip);
    }
    let inner = clip;
    if (!svg && s.overflow !== 'visible') {
      const r = node.getBoundingClientRect();
      inner = { l: Math.max(clip.l, r.left), t: Math.max(clip.t, r.top), r: Math.min(clip.r, r.right), b: Math.min(clip.b, r.bottom) };
    }
    if (node.shadowRoot) for (const child of node.shadowRoot.children) walk(child, inner);
    for (const child of node.children) walk(child, inner);
  }
  walk(root, { l: -1e5, t: -1e5, r: 1e5, b: 1e5 });
  return box;
}

let running = null;
export function startHudLayout(options = {}) {
  if (running) running.destroy();
  const moved = new Map(); // element -> { x, y, s, original }
  const pins = new Map();  // selector -> fixed layout width
  const sheet = document.createElement('style');
  sheet.id = 'hud-layout-style';
  document.head.appendChild(sheet);
  let coreMargin = [0, 0];
  function writeSheet() {
    let css = '';
    for (const [selector, width] of pins) css += selector + '{width:' + width + 'px!important;white-space:nowrap}';
    if (coreMargin[0] || coreMargin[1]) css += CORE + '{margin:' + coreMargin[1] + 'px ' + coreMargin[0] + 'px!important;width:auto!important;height:auto!important;align-self:stretch!important;justify-self:stretch!important}';
    if (sheet.textContent !== css) sheet.textContent = css;
  }
  // measuring every shape is costly, so remember the result until the element changes size (or 3 seconds pass)
  const cache = new Map();
  function measure(node) {
    const r = node.getBoundingClientRect(), c = cache.get(node), now = performance.now();
    if (c && c.w === r.width && c.h === r.height && now - c.at < 3000) return { left: r.left + c.l, top: r.top + c.t, right: r.left + c.r, bottom: r.top + c.b };
    const box = visibleBox(node);
    if (box) cache.set(node, { w: r.width, h: r.height, at: now, l: box.left - r.left, t: box.top - r.top, r: box.right - r.left, b: box.bottom - r.top });
    else cache.delete(node);
    return box;
  }
  function state(node) {
    let m = moved.get(node);
    if (!m) {
      const [x = 0, y = 0] = getComputedStyle(node).translate.split(' ').map((v) => parseFloat(v) || 0);
      m = { x, y, s: 1, original: { translate: node.style.translate, scale: node.style.scale, transition: node.style.transition } };
      moved.set(node, m);
      node.style.setProperty('transition', 'none', 'important');
    }
    return m;
  }
  // the element with its natural (unscaled) painted size, or null while it is not on screen
  function item(selector) {
    const node = selector && document.querySelector(selector);
    if (!node) return null;
    if (PINNED.includes(selector) && !pins.has(selector) && node.offsetWidth > 0) { pins.set(selector, node.offsetWidth); writeSheet(); }
    const box = measure(node);
    if (!box) return null;
    const m = state(node);
    return { node, w: (box.right - box.left) / m.s, h: (box.bottom - box.top) / m.s };
  }
  function resize(node, s) {
    const m = state(node);
    if (Math.abs(s - m.s) > 0.003 || node.style.scale === '') {
      m.s = s;
      node.style.setProperty('scale', String(s), 'important');
    }
  }
  // move an element so its painted box lands exactly where asked: x is 'left' or 'right', y is a top or bottom edge
  function place(node, side, margin, y, fromBottom) {
    const m = state(node), box = measure(node);
    if (!box) return null;
    const dx = side === 'left' ? margin - box.left : document.documentElement.clientWidth - margin - box.right;
    const dy = fromBottom ? y - box.bottom : y - box.top;
    // read the position actually applied, so a restyle by the app is corrected instead of added twice
    const [x0 = 0, y0 = 0] = getComputedStyle(node).translate.split(' ').map((v) => parseFloat(v) || 0);
    if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25 || !node.style.translate) {
      m.x = x0 + dx; m.y = y0 + dy;
      node.style.setProperty('translate', m.x + 'px ' + m.y + 'px', 'important');
    }
    return fromBottom ? y - (box.bottom - box.top) : y + (box.bottom - box.top);
  }

  function apply() {
    const W = document.documentElement.clientWidth, H = innerHeight;
    // spacing grows and shrinks with the screen
    const gap = clamp(Math.round(H / 88), 6, 20), side = gap + 2;
    const bar = document.querySelector(TOPBAR);
    const top = (bar ? bar.getBoundingClientRect().bottom : 53) + gap;
    const screenScale = clamp(Math.min(W / 1680, H / 962), 0.55, 1.6);

    const left = LEFT.map(item), right = RIGHT.map(item), clock = item(CLOCK);
    const ratio = (list) => list.reduce((sum, i) => sum + (i ? i.h / i.w : 0.59), 0);

    // clock: bottom-left corner
    let clockTop = H - side - 200 * screenScale;
    if (clock) {
      const s = Math.min(screenScale, (W * 0.3) / clock.w);
      resize(clock.node, s);
      place(clock.node, 'left', side, H - side, true);
      clockTop = H - side - clock.h * s;
    }

    // one width for all six widgets: as large as the height allows, balanced against the size of the AI core
    const core = document.querySelector(CORE);
    let centre = W / 2, radius = 0, natural = null;
    if (core) {
      const r = core.getBoundingClientRect();
      natural = [core.offsetWidth + 2 * coreMargin[0], core.offsetHeight + 2 * coreMargin[1]];
      centre = r.left + r.width / 2;
      radius = 0.49 * Math.min(natural[0], natural[1]);
    }
    const half = Math.min(centre, W - centre);
    const besideCore = (k) => half - side - 10 - k * radius;
    const byLeft = (clockTop - gap - top - 2 * gap) / ratio(left);
    const byRight = (H - side - 0.2 * H - top - 3 * gap) / ratio(right);
    let width = Math.min(byLeft, byRight);
    if (radius) width = Math.min(width, Math.max(besideCore(0.9), Math.min(byLeft, W * 0.21)), besideCore(0.65));
    width = Math.floor(clamp(width, 180, W * 0.3));

    let rightBottom = top;
    for (const [list, edge] of [[left, 'left'], [right, 'right']]) {
      let y = top;
      for (const i of list) {
        if (!i) continue;
        resize(i.node, width / i.w);
        const bottom = place(i.node, edge, side, y);
        if (bottom) y = bottom + gap;
      }
      if (edge === 'right') rightBottom = y;
    }

    // the AI core cell gets equal margins on opposite sides, so the rings change size but stay exactly centred
    if (core && radius) {
      const k = clamp((half - side - 10 - width) / radius, 0.5, 1);
      const next = [Math.round((1 - k) * natural[0] / 2), Math.round((1 - k) * natural[1] / 2)];
      if (Math.abs(next[0] - coreMargin[0]) > 1 || Math.abs(next[1] - coreMargin[1]) > 1) { coreMargin = next; writeSheet(); }
    }

    // chat box: directly under Agent Cortex, as large as fits there
    const chat = item(options.chat);
    if (chat) {
      resize(chat.node, clamp(Math.min((H - side - rightBottom) / chat.h, (width * 1.15) / chat.w), 0.5, 1.6));
      place(chat.node, 'right', side, rightBottom);
    }
  }

  let timers = [];
  // after a window change, settle quickly instead of waiting for the next regular check
  const settle = () => {
    cache.clear();
    timers.forEach(clearTimeout);
    timers = [0, 60, 160, 400, 900].map((ms) => setTimeout(apply, ms));
  };
  // the chat box appears and grows while the app runs, so check often
  const timer = setInterval(apply, 300);
  addEventListener('resize', settle);
  document.addEventListener('fullscreenchange', settle);
  settle();

  const instance = {
    destroy() {
      clearInterval(timer);
      timers.forEach(clearTimeout);
      removeEventListener('resize', settle);
      document.removeEventListener('fullscreenchange', settle);
      for (const [node, m] of moved) Object.assign(node.style, m.original);
      moved.clear();
      cache.clear();
      sheet.remove();
      if (running === instance) running = null;
    },
  };
  running = instance;
  return instance;
}
