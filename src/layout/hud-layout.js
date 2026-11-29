// HUD layout (full screen): all widgets one width, same 12px gap and screen margin, chat box under Agent Cortex,
// AI core shrunk just enough to stay clear of the widgets. Widget artwork is only scaled, never changed. Do not edit.
// Usage:  import { startHudLayout } from './hud-layout.js'
//         const layout = startHudLayout({ chat: '.chat-box-root', core: '.ai-core-root' });   // later: layout.destroy()
const LEFT = ['.hud-weather', '#system-core-slot', '#hud-slot-net'];
const RIGHT = ['#hud-slot-grid', '#hud-slot-airspace', '#hud-slot-cortex'];
const TOP = 64, SIDE = 14, BOTTOM = 14, GAP = 12, CHAT_MIN = 216;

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
  const moved = new Map(); // element -> { x, y, sx, sy, original }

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
      m = { x, y, sx: 1, sy: 1, original: { translate: node.style.translate, scale: node.style.scale } };
      moved.set(node, m);
    }
    return m;
  }
  // move an element so its painted box starts at `top` and touches the wanted side
  function place(node, top, side) {
    const m = state(node), box = measure(node);
    if (!box) return null;
    const dx = side === 'left' ? SIDE - box.left : document.documentElement.clientWidth - SIDE - box.right;
    const dy = top - box.top;
    if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
      m.x += dx; m.y += dy;
      node.style.setProperty('translate', m.x + 'px ' + m.y + 'px', 'important');
    }
    return top + (box.bottom - box.top);
  }

  function setScale(node, sx, sy) {
    const m = state(node);
    if (Math.abs(sx - m.sx) > 0.004 || Math.abs(sy - m.sy) > 0.004) {
      m.sx = sx; m.sy = sy;
      node.style.setProperty('scale', sx + ' ' + sy, 'important');
    }
  }

  function apply() {
    // natural (unscaled) painted size of every widget
    const sizes = (list) => list.map((selector) => {
      const node = document.querySelector(selector), box = node && measure(node);
      if (!box) return null;
      const m = state(node);
      return { node, w: (box.right - box.left) / m.sx, h: (box.bottom - box.top) / m.sy };
    });
    const left = sizes(LEFT), right = sizes(RIGHT);
    const ratio = (list) => list.reduce((sum, s) => sum + (s ? s.h / s.w : 0.6), 0);
    // one width for all six widgets: grows with the screen height, but the left ones stay above the clock
    // and the right ones leave room for the chat box
    const limits = [innerHeight * 0.36, (innerHeight - TOP - BOTTOM - 3 * GAP - CHAT_MIN) / ratio(right)];
    const clock = options.clock !== null && document.querySelector(options.clock || '.hud-clock');
    const clockBox = clock && measure(clock);
    if (clockBox && clockBox.top > innerHeight / 2) limits.push((clockBox.top - TOP - 3 * GAP) / ratio(left));
    const width = Math.max(260, Math.floor(Math.min(...limits)));
    let rightBottom = TOP;
    for (const [list, side] of [[left, 'left'], [right, 'right']]) {
      let top = TOP;
      for (const s of list) {
        if (!s) continue;
        setScale(s.node, width / s.w, width / s.w);
        const bottom = place(s.node, top, side);
        if (bottom) top = bottom + GAP;
      }
      if (side === 'right') rightBottom = top;
    }
    // the AI core shrinks only as much as needed to stay clear of both columns
    const core = options.core && document.querySelector(options.core);
    if (core) {
      const room = document.documentElement.clientWidth / 2 - SIDE - width - 10;
      const k = Math.max(0.8, Math.min(1, room / (innerHeight * 0.462)));
      setScale(core, k, k);
    }
    const chat = options.chat && document.querySelector(options.chat);
    if (!chat) return;
    const box = measure(chat);
    if (!box) return;
    // shrink only if it cannot fit under Agent Cortex; slightly narrower so it stays off the centre rings
    const natural = (box.bottom - box.top) / state(chat).sy;
    const sy = Math.max(0.7, Math.min(1, (innerHeight - BOTTOM - rightBottom) / natural));
    setScale(chat, Math.min(0.95, sy), sy);
    place(chat, rightBottom, 'right');
  }

  let queued = false;
  const soon = () => { cache.clear(); if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; apply(); }); } };
  // the chat box appears and grows while the app runs, so check often
  const timer = setInterval(apply, 300);
  addEventListener('resize', soon);
  soon();

  const instance = {
    destroy() {
      clearInterval(timer);
      removeEventListener('resize', soon);
      for (const [node, m] of moved) { node.style.translate = m.original.translate; node.style.scale = m.original.scale; }
      moved.clear();
      cache.clear();
      if (running === instance) running = null;
    },
  };
  running = instance;
  return instance;
}
