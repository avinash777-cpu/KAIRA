// HUD layout: same visible gap between widgets in both columns, same screen margin, chat box under Agent Cortex. Do not edit.
// Usage:  import { startHudLayout } from './hud-layout.js'
//         const layout = startHudLayout({ chat: '.chat-box-root' });   // later: layout.destroy()
const LEFT = ['.hud-weather', '#system-core-slot', '#hud-slot-net'];
const RIGHT = ['#hud-slot-grid', '#hud-slot-airspace', '#hud-slot-cortex'];
const TOP = 64, SIDE = 14, BOTTOM = 14, CHAT_HEIGHT = 240;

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

  function apply() {
    // one gap for both columns: what is left after the three right widgets and the chat box, split evenly
    const heights = RIGHT.map((selector) => { const n = document.querySelector(selector), b = n && measure(n); return b ? b.bottom - b.top : 0; });
    const used = heights.reduce((a, b) => a + b, 0);
    const gap = Math.max(10, (innerHeight - TOP - BOTTOM - used - CHAT_HEIGHT) / 3);
    let rightBottom = TOP;
    for (const [list, side] of [[LEFT, 'left'], [RIGHT, 'right']]) {
      let top = TOP;
      for (const selector of list) {
        const node = document.querySelector(selector);
        const bottom = node && place(node, top, side);
        if (bottom) top = bottom + gap;
      }
      if (side === 'right') rightBottom = top;
    }
    const chat = options.chat && document.querySelector(options.chat);
    if (!chat) return;
    const box = measure(chat);
    if (!box) return;
    const m = state(chat);
    // shrink only if it cannot fit under Agent Cortex; slightly narrower so it stays off the centre rings
    const natural = (box.bottom - box.top) / m.sy;
    const sy = Math.max(0.7, Math.min(1, (innerHeight - BOTTOM - rightBottom) / natural));
    const sx = Math.min(0.95, sy);
    if (Math.abs(sy - m.sy) > 0.003 || Math.abs(sx - m.sx) > 0.003) {
      m.sx = sx; m.sy = sy;
      chat.style.setProperty('scale', sx + ' ' + sy, 'important');
    }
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
