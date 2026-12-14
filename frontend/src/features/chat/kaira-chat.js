/*
 * KAIRA chat box HUD and core connector.
 *
 * A display skin: it reads the existing chat box, hides it visually, and draws the
 * new frame and connector on top. Open/close, messages and agent logic stay with the
 * app. It never writes to the AI core or to any widget.
 *
 *   const kaira = startKairaChat({ chat: '.my-chat', connector: '.my-line' });
 *   kaira.destroy();
 */

const WIDGETS = ['.hud-weather', '#system-core-slot', '#hud-slot-net', '#hud-slot-grid', '#hud-slot-airspace', '#hud-slot-cortex'];
const HIDDEN = 'data-kaira-hidden';
const DESIGN_W = 455;
const MIN_H = 215;
const ANGLE = 39;
const BUSY = /process|think|listen|speak|respond|plan|generat|work/i;
const STATUS = /^(listening|processing|thinking|planning|speaking|responding|generating|working|standby|ready|online|awake|sleeping|idle|error)\b[.… ]*$/i;
const SPEAKER = /^(you|user|kaira)\s*:?$/i;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const n = (v) => Math.round(v * 100) / 100;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const d = (pts, close) => 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + (close ? ' Z' : '');
const P = (pts, o = {}) => `<path d="${d(pts, o.close)}" fill="${o.fill || 'none'}" stroke="${o.s || '#fff'}" stroke-width="${o.w ?? 1}" opacity="${o.o ?? 1}" ${o.x || ''}/>`;
const S = (pts, o = {}) => P(pts, { ...o, close: true, s: 'none', fill: o.fill || '#fff' });
const R = (x, y, w, h, o = {}) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${o.fill || '#fff'}" stroke="${o.s || 'none'}" stroke-width="${o.w ?? 1}" opacity="${o.o ?? 1}" ${o.x || ''}/>`;
const C = (x, y, r, o = {}) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${o.fill || 'none'}" stroke="${o.s || '#fff'}" stroke-width="${n(o.w ?? 1)}" opacity="${o.o ?? 1}" ${o.x || ''}/>`;
const poly = (cx, cy, r, k, rot = 0) => Array.from({ length: k }, (_, i) => {
  const a = ((rot + (i * 360) / k) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
});
const times = (count, fn) => Array.from({ length: count }, (_, i) => fn(i)).join('');
const slashes = (x, y, count, step, h, w) => times(count, (i) => P([[x + i * step, y + h], [x + i * step + h, y]], { w }));
const barcode = (x, y, h, widths) => {
  let at = x;
  return widths.map((w) => { const out = R(at, y, w, h, { o: 0.8 }); at += w + 1.6; return out; }).join('');
};
const spin = (cx, cy, r, dash, w, o, cls = 'spin') => C(cx, cy, r, { w, o, x: `stroke-dasharray="${dash}" class="${cls}" style="transform-origin:${n(cx)}px ${n(cy)}px"` });

/* Frame art. x uses design coordinates (1223..1678). y is anchored to the top (t),
 * the bottom (b) or the connector dock (k) so only the height stretches. */
function frame(H) {
  const dock = clamp(H * 0.46, 112, 136);
  const t = (y) => y - 750;
  const b = (y) => H - (1047 - y);
  const k = (y) => dock + (y - 886);
  const bulge = H - 95 - 142 >= 16;
  const s = [];
  const a = [];

  const right = bulge
    ? [[1657, t(849)], [1657, t(884)], [1665, t(892)], [1665, b(952)], [1657, b(960)], [1657, b(978)], [1664, b(985)]]
    : [[1657, t(849)], [1657, b(978)], [1664, b(985)]];
  const rightIn = bulge
    ? [[1653, t(847)], [1653, t(886)], [1661, t(894)], [1661, b(950)], [1653, b(958)], [1653, b(980)], [1660, b(987)]]
    : [[1653, t(847)], [1653, b(980)], [1660, b(987)]];

  s.push(P([[1240, t(776)], [1438, t(776)], [1450, t(764)], [1560, t(764)], [1572, t(776)], [1648, t(776)], [1664, t(792)], [1664, t(842)],
    ...right, [1664, b(1022)], [1650, b(1036)], [1556, b(1036)], [1546, b(1027)], [1368, b(1027)], [1358, b(1036)], [1246, b(1036)], [1232, b(1022)],
    [1232, k(922)], [1241, k(913)], [1241, k(859)], [1232, k(850)], [1232, t(784)]], { close: true, w: 2, fill: '#040404' }));
  s.push(P([[1244, t(780)], [1440, t(780)], [1452, t(768)], [1558, t(768)], [1570, t(780)], [1646, t(780)], [1660, t(794)], [1660, t(840)],
    ...rightIn, [1660, b(1020)], [1648, b(1032)], [1558, b(1032)], [1548, b(1023)], [1366, b(1023)], [1356, b(1032)], [1248, b(1032)], [1236, b(1020)],
    [1236, k(924)], [1245, k(915)], [1245, k(857)], [1236, k(848)], [1236, t(786)]], { close: true, w: 0.7, o: 0.5 }));

  s.push(S([[1598, t(750)], [1659, t(750)], [1677, t(768)], [1677, t(826)], [1671, t(832)], [1671, t(771)], [1656, t(756)], [1604, t(756)]]));
  s.push(S([[1677, b(976)], [1677, b(1030)], [1660, b(1047)], [1584, b(1047)], [1590, b(1041)], [1657, b(1041)], [1671, b(1027)], [1671, b(982)]]));
  s.push(S([[1224, b(978)], [1224, b(1030)], [1241, b(1047)], [1318, b(1047)], [1312, b(1041)], [1244, b(1041)], [1230, b(1027)], [1230, b(984)]]));
  for (let i = 0; i < 3; i++) {
    const cut = { s: '#040404', w: 2.2 };
    s.push(P([[1670.5, t(790 + i * 7)], [1678, t(783 + i * 7)]], cut));
    s.push(P([[1670.5, b(1004 + i * 7)], [1678, b(997 + i * 7)]], cut));
    s.push(P([[1223, b(1006 + i * 7)], [1231, b(1013 + i * 7)]], cut));
    s.push(R(1612 + i * 10, t(751.5), 5, 3, { fill: '#040404' }));
    s.push(R(1598 + i * 10, b(1042.5), 5, 3, { fill: '#040404' }));
    s.push(R(1288 + i * 8, b(1042.5), 4, 3, { fill: '#040404' }));
  }
  s.push(P([[1594, t(750)], [1580, t(750)], [1572, t(758)], [1566, t(758)]], { o: 0.8 }), R(1561, t(755.5), 5, 5));

  s.push(S([[1232, t(752)], [1390, t(752)], [1418, t(780)], [1408, t(791)], [1352, t(791)], [1346, t(797)], [1232, t(797)]]));
  s.push(R(1237, t(757), 4, 35, { fill: '#040404' }));
  s.push(`<text class="title" x="1249" y="${t(780)}" font-size="18" letter-spacing="2.5" textLength="88" lengthAdjust="spacingAndGlyphs">KAIRA</text>`);
  s.push(P([[1345, t(759)], [1345, t(785)]], { s: '#000', w: 1.2 }));
  s.push(`<text class="title" x="1352" y="${t(768)}" font-size="7.5" letter-spacing="1" textLength="48" lengthAdjust="spacingAndGlyphs">RESPONSE</text>`);
  s.push(times(8, (i) => P([[1352 + i * 6.4, t(782)], [1357 + i * 6.4, t(774)]], { s: '#000', w: 2.2 })));
  s.push([2, 1, 3, 1, 1, 4, 2, 1, 2, 1, 3, 1].map((w, i) => R(1250 + i * 5.2, t(786), w, 5, { fill: '#040404' })).join(''));
  s.push(P([[1352, t(797)], [1410, t(797)], [1424, t(783)], [1436, t(783)]], { w: 1.2 }));
  s.push(slashes(1453, t(750), 15, 6.6, 9, 2.8));
  s.push(P([[1456, t(772.5)], [1554, t(772.5)]], { w: 2.4, x: 'stroke-dasharray="14 3 4 3"' }));

  s.push(S([[1244, t(802)], [1340, t(802)], [1349, t(810.5)], [1340, t(819)], [1244, t(819)], [1249, t(810.5)]]));
  for (let i = 0; i < 15; i++) {
    const x = 1357 + i * 6.4;
    const q = [[x + 2.5, t(805)], [x + 6.5, t(805)], [x + 4, t(816)], [x, t(816)]];
    s.push(S(q, { o: 0.16 }));
    a.push(P(q, { close: true, s: 'none', fill: '#fff', x: `class="seq" style="animation-delay:${(i * 0.09).toFixed(2)}s"` }));
  }
  s.push(P([[1462, t(810.5)], [1594, t(810.5)]], { w: 0.7, o: 0.5 }));
  [4, 8, 5, 12, 17, 9, 21, 13, 7, 19, 24, 15, 8, 18, 11, 22, 10, 14, 6, 9, 4].forEach((h, i) => {
    const x = 1468 + i * 5.9;
    a.push(R(x, t(810.5) - h / 2, 2.6, h, { x: `class="wave" style="transform-origin:${n(x + 1.3)}px ${n(t(810.5))}px;animation-delay:${((i % 7) * 0.11).toFixed(2)}s"` }));
  });

  const cx = 1630;
  const cy = t(803);
  s.push(C(cx, cy, 23, { fill: '#040404', s: 'none' }));
  a.push(spin(cx, cy, 22, '1.5 4.26', 3, 0.8, 'spinr'), spin(cx, cy, 18, '30 8 12 8', 1.2, 1), spin(cx, cy, 13.5, '20 8.3', 3.2, 0.95, 'spinr'));
  s.push(P(poly(cx, cy, 9, 6, 30), { close: true }));
  a.push(S(poly(cx, cy, 5, 6, 30), { x: 'class="blink"' }));
  s.push(P([[1594, t(810.5)], [1600, t(810.5)], [1606, cy]]));
  [[0, -1], [1, 0], [-1, 0]].forEach(([dx, dy]) => s.push(P([[cx + 23.5 * dx, cy + 23.5 * dy], [cx + 27 * dx, cy + 27 * dy]], { w: 1.4 })));

  const sTop = t(827);
  const sBot = b(1001);
  s.push(P([[1250, sTop], [1636, sTop], [1648, sTop + 12], [1648, sBot - 8], [1640, sBot], [1250, sBot], [1245.5, sBot - 4.5], [1245.5, sTop + 4.5]], { close: true, w: 0.9, o: 0.75, fill: '#060606' }));
  s.push(R(1249, sTop + 3, 392, sBot - sTop - 6, { fill: 'url(#dots)' }));
  a.push(R(1249, sTop + 3, 392, 16, { fill: 'url(#scan)', x: `class="scan" style="--travel:${n(Math.max(0, sBot - sTop - 22))}px"` }));
  [[1245.5, sTop, 1, 1], [1245.5, sBot, 1, -1], [1648, sBot, -1, -1]].forEach(([x, y, dx, dy]) => s.push(P([[x + 15 * dx, y], [x, y], [x, y + 11 * dy]], { w: 2.6 })));
  s.push(S([[1634, sTop], [1648, sTop], [1648, sTop + 14]]));
  s.push(times(38, (i) => P([[1256 + i * 10, sTop], [1256 + i * 10, sTop + (i % 5 === 0 ? 3.5 : 2)]], { w: 0.8, o: 0.6 })));

  s.push(barcode(1252, b(1008), 11, [1, 3, 1, 1, 4, 2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3]));
  s.push(P([[1340, b(1013.5)], [1356, b(1013.5)], [1363, b(1008)], [1550, b(1008)], [1557, b(1013.5)], [1566, b(1013.5)]], { o: 0.85 }));
  s.push(times(22, (i) => R(1370 + i * 8, b(1012.5), 5, 6, { o: 0.22 })));
  a.push(times(22, (i) => R(1370 + i * 8, b(1012.5), 5, 6, { x: `class="seq" style="animation-delay:${(i * 0.07).toFixed(2)}s"` })));
  s.push(P([[1368, b(1019.5)], [1546, b(1019.5)]], { w: 0.7, o: 0.45, x: 'stroke-dasharray="2 3"' }));
  for (let i = 0; i < 3; i++) s.push(P(poly(1580 + i * 17, b(1015), 6, 6), { close: true }));
  a.push(S(poly(1580, b(1015), 3, 6), { x: 'class="blink"' }));
  s.push(R(1630, b(1012), 18, 6, { fill: 'none', s: '#fff', w: 0.8 }), R(1632, b(1014), 9, 2));
  s.push(slashes(1383, b(1033), 24, 6.6, 9, 2.8));
  s.push(P([[1371, b(1030.5)], [1543, b(1030.5)]], { w: 0.8, o: 0.6 }));

  s.push(S([[1223, k(830)], [1228.5, k(835.5)], [1228.5, k(853)], [1234, k(858)], [1234, k(864)], [1223, k(853)]]));
  s.push(S([[1223, k(942)], [1228.5, k(936.5)], [1228.5, k(919)], [1234, k(914)], [1234, k(908)], [1223, k(919)]]));
  if (k(830) > t(824)) s.push(times(5, (i) => R(1224, t(790) + i * 6.4, 6, 3, { o: 0.95 - i * 0.12 })));
  if (k(976) < b(976)) s.push(times(5, (i) => R(1224, k(948) + i * 5.6, 6, 2.6, { o: 0.35 + i * 0.13 })));
  a.push(P([[1248, k(866)], [1248, k(906)]], { w: 2.4, x: 'stroke-dasharray="6 2.5" class="blink"' }));

  for (let y = t(854); y <= b(960); y += 6.6) {
    const mid = bulge && y >= t(886) && y <= b(950);
    s.push(R(1669, y, mid ? 8 : 5, 3.6, { o: mid ? (Math.round(y / 6.6) % 3 === 0 ? 1 : 0.6) : 0.4 }));
  }
  s.push(P([[1672, t(838)], [1672, t(845)], [1667, t(850)]], { w: 0.9, o: 0.7 }));
  s.push(P([[1672, b(975)], [1672, b(971)], [1667, b(966)]], { w: 0.9, o: 0.7 }));
  [[1655, t(832)], [1239, b(1008)], [1655, b(994)]].forEach(([x, y]) => s.push(C(x, y, 3.4, { fill: '#040404', w: 1.1 }), P([[x - 1.6, y - 1.6], [x + 1.6, y + 1.6]], { w: 0.9 })));

  return { still: s.join(''), moving: a.join(''), dock, screenTop: sTop, screenBottom: sBot };
}

/* Parallel copy of a polyline, used for the three-trace data bus. */
function offset(pts, dist) {
  const segs = pts.slice(1).map(([x1, y1], i) => {
    const [x0, y0] = pts[i];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (-(y1 - y0) / len) * dist;
    const ny = ((x1 - x0) / len) * dist;
    return [[x0 + nx, y0 + ny], [x1 + nx, y1 + ny]];
  });
  const out = [segs[0][0]];
  for (let i = 1; i < segs.length; i++) {
    const [a, b] = segs[i - 1];
    const [c, e] = segs[i];
    const den = (a[0] - b[0]) * (c[1] - e[1]) - (a[1] - b[1]) * (c[0] - e[0]);
    if (Math.abs(den) < 1e-6) { out.push(b); continue; }
    const u = ((a[0] - c[0]) * (c[1] - e[1]) - (a[1] - c[1]) * (c[0] - e[0])) / den;
    out.push([a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1])]);
  }
  out.push(segs[segs.length - 1][1]);
  return out;
}

/* Connector A: clamp on the core ring, hex node, triple bus, relay block, socket. */
function link(g) {
  const { cx, cy, r, k, socketX, dockY } = g;
  const at = (deg, rad) => [cx + rad * Math.cos((deg * Math.PI) / 180), cy + rad * Math.sin((deg * Math.PI) / 180)];
  const arc = (a0, a1, rad, o) => {
    const [x0, y0] = at(a0, rad);
    const [x1, y1] = at(a1, rad);
    return `<path d="M${n(x0)} ${n(y0)} A${n(rad)} ${n(rad)} 0 0 1 ${n(x1)} ${n(y1)}" fill="none" stroke="#fff" stroke-width="${n(o.w * k)}" opacity="${o.o ?? 1}" ${o.x || ''}/>`;
  };
  const radial = (deg, r0, r1, w, o = 1) => P([at(deg, r0), at(deg, r1)], { w: w * k, o });
  const [nx, ny] = at(ANGLE, r);
  const s = [];
  const a = [];

  s.push(arc(28, 50, r - 9 * k, { w: 0.8, o: 0.45 }));
  s.push(arc(31, 47, r, { w: 3.5, x: 'class="draw" pathLength="1"' }));
  s.push(arc(27.5, 30, r, { w: 1.4, o: 0.8 }), arc(48, 50.5, r, { w: 1.4, o: 0.8 }));
  s.push(arc(33, 45, r + 7 * k, { w: 1, o: 0.75, x: 'stroke-dasharray="2 3"' }));
  s.push(radial(31, r - 12 * k, r + 11 * k, 1.6), radial(47, r - 12 * k, r + 11 * k, 1.6));
  for (let deg = 32.5; deg <= 45.6; deg += 1.3) s.push(radial(deg, r + 10 * k, r + (Math.abs(deg - ANGLE) < 0.5 ? 16 : 13) * k, 1, 0.65));

  const end = socketX + 3 * k;
  const span = Math.max(8, end - nx);
  const drop = dockY - ny;
  const dir = drop < 0 ? -1 : 1;
  const first = Math.min(span * 0.36, Math.abs(drop) / 2);
  const second = Math.min(span * 0.35, Math.abs(drop) / 2);
  const main = [[nx, ny], [nx + first, ny + dir * first], [nx + first, dockY - dir * second], [nx + first + second, dockY], [end, dockY]]
    .filter((p, i, all) => i === 0 || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.5);

  [[-6, 0.9, 0.55], [0, 2, 1], [6, 0.9, 0.55]].forEach(([off, w, o]) => s.push(P(offset(main, off * k), { w: w * k, o, x: 'class="draw" pathLength="1"' })));
  a.push(P(main, { w: 4 * k, x: 'class="flow"' }), P(offset(main, 6 * k), { w: 2 * k, x: 'class="flow late"' }));
  s.push(P(poly(nx, ny, 11 * k, 6), { close: true, w: 1.4 * k, fill: '#060606' }));
  a.push(spin(nx, ny, 16 * k, `${n(9 * k)} ${n(5 * k)}`, 0.8 * k, 0.7), S(poly(nx, ny, 4.5 * k, 6), { x: 'class="blink"' }));

  const upright = Math.abs(dockY - ny) - first - second;
  if (upright > 28 * k) {
    const mid = (ny + dir * first + dockY - dir * second) / 2;
    s.push(R(nx + first - 10 * k, mid - 12 * k, 20 * k, 24 * k, { fill: '#060606', s: '#fff', w: 1.2 * k }));
    s.push(times(4, (i) => R(nx + first - 6 * k, mid + (-7.5 + i * 4.6) * k, 12 * k, 2 * k, { o: 1 - i * 0.18 })));
  }
  main.slice(2, -1).forEach(([x, y]) => s.push(S([[x - 4 * k, y], [x, y - 4 * k], [x + 4 * k, y], [x, y + 4 * k]])));
  const sx = (v) => socketX + v * k;
  const sy = (v) => dockY + v * k;
  s.push(S([[sx(0), sy(-20)], [sx(9), sy(-20)], [sx(16), sy(-13)], [sx(16), sy(13)], [sx(9), sy(20)], [sx(0), sy(20)]]));
  s.push(times(5, (i) => R(sx(3), sy(-14 + i * 6.4), 8 * k, 2.6 * k, { fill: '#060606' })));
  return { still: s.join(''), moving: a.join('') };
}

const CSS = `
:host{all:initial}
.root{position:fixed;inset:0;pointer-events:none;opacity:0;visibility:hidden;transition:opacity .22s ease,visibility 0s linear .22s;color:#fff;font-family:'Share Tech Mono',ui-monospace,'SF Mono',Menlo,monospace}
.root.on{opacity:1;visibility:visible;transition:opacity .15s ease}
.wire,.box,.box>svg{position:absolute;left:0;top:0;overflow:visible}
.wire{width:100%;height:100%}
.glow{filter:drop-shadow(0 0 2.5px rgba(255,255,255,.4))}
.box{width:${DESIGN_W}px;transform-origin:0 0}
.title{font-family:'Orbitron','Michroma','Eurostile',sans-serif;font-weight:800;fill:#000}
.msgs{position:absolute;left:27px;width:394px;overflow-y:auto;overflow-x:hidden;pointer-events:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.35) transparent;padding:0;box-sizing:border-box}
.root:not(.on) .msgs{pointer-events:none}
.m{position:relative;display:grid;grid-template-columns:47px 20px minmax(0,1fr);column-gap:0;align-items:start;padding:7px 38px 7px 4px;min-height:31px;box-sizing:border-box;color:var(--c)}
.m::before{content:'';position:absolute;left:60.5px;top:0;bottom:0;width:1px;background:rgba(255,255,255,.32)}
.m svg{position:relative;display:block;overflow:visible}
.node{justify-self:center;margin-top:4px}
.txt{font-size:var(--fs,13.5px);line-height:calc(var(--fs,13.5px) + 3.5px);white-space:pre-wrap;overflow-wrap:anywhere;padding-left:4px}
.m.last{background:linear-gradient(45deg,transparent calc(50% - .8px),#fff calc(50% - .8px),#fff calc(50% + .8px),transparent calc(50% + .8px)) top right/12px 12px no-repeat,#1a1a1a;box-shadow:inset 0 0 0 1px #fff,inset 4px 0 0 #fff;clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,0 100%)}
.chev{position:absolute;right:8px;top:10px;display:flex;gap:5px}
.chev i{width:6px;height:6px;border-top:1.8px solid #fff;border-right:1.8px solid #fff;transform:rotate(45deg);animation:seq 1.4s linear infinite}
.chev i:nth-child(2){animation-delay:.18s}.chev i:nth-child(3){animation-delay:.36s}
.cursor{display:none;width:7px;height:13px;margin-left:5px;vertical-align:-2px;background:#fff;animation:blink 1.1s steps(2,start) infinite}
.busy .m.last .cursor{display:inline-block}
.flow{stroke-dasharray:7 60;animation:flow 1.4s linear infinite}
.flow.late{stroke-dasharray:3 34;animation-duration:2.1s;animation-delay:.5s}
@keyframes flow{from{stroke-dashoffset:134}to{stroke-dashoffset:0}}
.spin{animation:spin 9s linear infinite}.spinr{animation:spin 14s linear infinite reverse}
@keyframes spin{to{transform:rotate(360deg)}}
.blink{animation:blink 1.1s steps(2,start) infinite}
@keyframes blink{50%{opacity:.15}}
.seq{opacity:0;animation:seq 1.7s linear infinite}
@keyframes seq{0%{opacity:1}35%{opacity:.35}60%,100%{opacity:.08}}
.wave{animation:wave .9s ease-in-out infinite alternate}
@keyframes wave{from{transform:scaleY(.35)}to{transform:scaleY(1)}}
.root:not(.busy) .seq{animation:none;opacity:0}
.root:not(.busy) .wave{animation:none;transform:scaleY(.22)}
.scan{animation:scan 3.6s linear infinite}
@keyframes scan{from{transform:translateY(0)}to{transform:translateY(var(--travel))}}
.root:not(.on) *{animation-play-state:paused!important}
.opening .draw{stroke-dasharray:1;animation:draw .45s ease-out both}
@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.opening .wire .moving{animation:appear .2s .4s both}
.opening .box{animation:reveal .45s .28s cubic-bezier(.2,.8,.2,1) both}
@keyframes reveal{from{clip-path:inset(-4% 104% -4% -4%)}to{clip-path:inset(-4% -4% -4% -4%)}}
@keyframes appear{from{opacity:0}to{opacity:1}}
@media (prefers-reduced-motion:reduce){.root *{animation:none!important}.root.busy .seq{opacity:.6}}`;

const DEFS = '<defs><pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".7" fill="#fff" opacity=".16"/></pattern><linearGradient id="scan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".07"/></linearGradient></defs>';

export function startKairaChat(options = {}) {
  const opt = { core: '[data-region="core"]', anchor: '#hud-slot-cortex', ringScale: 1, gap: 8, bottom: 5, zIndex: 30, ...options };
  if (!opt.chat) throw new Error('startKairaChat: pass { chat: "<selector of the existing chat box>" }');
  const protectedSel = [opt.core, ...WIDGETS].join(',');

  document.getElementById('kaira-chat-host')?.remove();
  const host = document.createElement('div');
  host.id = 'kaira-chat-host';
  host.dataset.hud = 'kaira-chat';
  host.style.cssText = `position:fixed;left:0;top:0;width:0;height:0;z-index:${opt.zIndex}`;
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>${CSS}</style><div class="root" part="root">
<svg class="wire" aria-hidden="true"><g class="glow still"></g><g class="moving"></g></svg>
<div class="box"><svg class="art glow" aria-hidden="true"></svg><svg class="art2" aria-hidden="true"></svg><div class="msgs" role="log" aria-live="polite" aria-label="KAIRA response"></div></div></div>`;
  document.body.appendChild(host);

  const hideStyle = document.createElement('style');
  hideStyle.textContent = `[${HIDDEN}]{clip-path:inset(50%)!important;pointer-events:none!important}[${HIDDEN}] *{pointer-events:none!important}`;
  document.head.appendChild(hideStyle);

  if (!document.getElementById('kaira-chat-fonts')) {
    const font = document.createElement('link');
    font.id = 'kaira-chat-fonts';
    font.rel = 'stylesheet';
    font.href = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@800&family=Share+Tech+Mono&display=swap';
    document.head.appendChild(font);
  }

  const $ = (sel) => shadow.querySelector(sel);
  const root = $('.root');
  const box = $('.box');
  const art = $('.art');
  const art2 = $('.art2');
  const list = $('.msgs');
  let geom = null;
  let geomKey = '';
  let msgKey = '';
  let statusText = '';
  let shown = false;
  let chatEl = null;
  let queued = 0;
  let openTimer = 0;
  let dead = false;
  const warned = new Set();
  const warn = (msg) => { if (!warned.has(msg)) { warned.add(msg); console.warn('[kaira-chat] ' + msg); } };

  const query = (sel) => { try { return sel ? [...document.querySelectorAll(sel)] : []; } catch { warn('invalid selector ' + sel); return []; } };
  const safe = (el) => el !== document.body && el !== document.documentElement && !el.matches(protectedSel) && !el.closest(protectedSel) && !el.querySelector(protectedSel);
  /* The old line may live inside the core's wrapper, but must never be the core drawing itself. */
  const safeLine = (el) => safe(el) || (Boolean(el.parentElement?.closest(opt.core)) && !el.matches(protectedSel + ',canvas') && !el.querySelector(protectedSel + ',canvas'));
  const textOf = (el) => ((el.innerText ?? el.textContent) || '').trim();

  function visible(el) {
    if (!el || !el.isConnected) return false;
    let alpha = 1;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const cs = getComputedStyle(node);
      if (cs.display === 'none') return false;
      alpha *= parseFloat(cs.opacity || '1');
    }
    if (getComputedStyle(el).visibility !== 'visible' || alpha < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 40 && r.height > 24 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  }

  const role = (label) => (/kaira/i.test(label) ? 'kaira' : 'you');

  function readMessages(el) {
    const m = opt.messages;
    if (m?.row) {
      return [...el.querySelectorAll(m.row)].map((row) => {
        const labelEl = m.role ? row.querySelector(m.role) : null;
        const bodyEl = m.text ? row.querySelector(m.text) : null;
        const label = labelEl ? textOf(labelEl) : row.dataset.role || row.className || '';
        let text = bodyEl ? textOf(bodyEl) : textOf(row);
        if (!bodyEl && labelEl) text = text.replace(textOf(labelEl), '').trim();
        return { who: role(String(label)), text };
      }).filter((x) => x.text);
    }
    const out = [];
    const used = new Set();
    el.querySelectorAll('*').forEach((node) => {
      if (node.childElementCount || !SPEAKER.test(node.textContent.trim())) return;
      let row = node.parentElement;
      if (row && row !== el && row.textContent.trim() === node.textContent.trim()) row = row.parentElement;
      if (!row || row === el || used.has(row)) return;
      const raw = textOf(row);
      const label = textOf(node);
      const cut = raw.toLowerCase().indexOf(label.toLowerCase());
      const text = (cut < 0 ? raw : raw.slice(0, cut) + raw.slice(cut + label.length)).replace(/^\s*:\s*/, '').trim();
      if (!text || /^response\b/i.test(text)) return;
      used.add(row);
      out.push({ who: role(label), text });
    });
    return out;
  }

  function readStatus(el) {
    if (opt.status) {
      const node = el.querySelector(opt.status) || document.querySelector(opt.status);
      return node ? textOf(node) : '';
    }
    for (const node of el.querySelectorAll('*')) {
      if (!node.childElementCount && STATUS.test(node.textContent.trim())) return node.textContent.trim();
    }
    return '';
  }

  const read = () => (chatEl ? { status: readStatus(chatEl), messages: readMessages(chatEl) } : { status: '', messages: [] });

  function measure() {
    const W = innerWidth;
    const H = innerHeight;
    const core = query(opt.core)[0]?.getBoundingClientRect();
    const cx = core && core.width ? core.left + core.width / 2 : W / 2;
    let cy = core && core.height ? core.top + core.height / 2 : H / 2 + 13;
    if (Math.abs(cy - (H / 2 + 13)) > 60) cy = H / 2 + 13;
    const r = Math.min(H * 0.437, W * 0.251) * opt.ringScale;
    const nodeX = cx + r * Math.cos((ANGLE * Math.PI) / 180);
    const slots = query(WIDGETS.join(',')).map((e) => e.getBoundingClientRect()).filter((s) => s.width > 0 && s.height > 0);
    const anchor = query(opt.anchor)[0]?.getBoundingClientRect();
    const useAnchor = anchor && anchor.width > 0;
    const colRight = useAnchor ? anchor.right : W - 14;
    const colW = useAnchor ? anchor.width : Math.min(380, W * 0.23);
    const right = Math.min(colRight + 2, W - 3);
    const want = colW * 1.2;
    const room = right - (nodeX + 50 * (want / DESIGN_W));
    const width = Math.max(Math.min(240, want), Math.min(want, room));
    let top = 0;
    slots.forEach((s) => {
      if (s.left < right && s.right > right - width && s.top < H * 0.75) top = Math.max(top, s.bottom);
    });
    top = top ? top + opt.gap : H * 0.72;
    const avail = Math.max(60, H - opt.bottom - top);
    const k = Math.min(width / DESIGN_W, avail / MIN_H);
    const left = right - DESIGN_W * k;
    const unitsH = avail / k;
    const dock = clamp(unitsH * 0.46, 112, 136);
    return { W, H, cx, cy, r, k, left, top, unitsH, socketX: left - 3 * k, dockY: top + dock * k };
  }

  function layout() {
    const g = measure();
    const key = [g.W, g.H, g.cx, g.cy, g.r, g.k, g.left, g.top, g.unitsH].map((v) => Math.round(v * 20)).join();
    if (key === geomKey) return;
    geomKey = key;
    geom = g;
    const stick = atBottom();
    const f = frame(g.unitsH);
    const view = `1223 0 ${DESIGN_W} ${n(g.unitsH)}`;
    for (const [svg, body] of [[art, DEFS + f.still], [art2, f.moving + `<text class="title status" x="1294" y="64" font-size="8.5" letter-spacing="1.2" text-anchor="middle" lengthAdjust="spacingAndGlyphs"></text>`]]) {
      svg.setAttribute('viewBox', view);
      svg.setAttribute('width', DESIGN_W);
      svg.setAttribute('height', n(g.unitsH));
      svg.innerHTML = body;
    }
    box.style.left = n(g.left) + 'px';
    box.style.top = n(g.top) + 'px';
    box.style.height = n(g.unitsH) + 'px';
    box.style.transform = `scale(${n(g.k * 10000) / 10000})`;
    list.style.top = n(f.screenTop + 4) + 'px';
    list.style.height = n(Math.max(0, f.screenBottom - f.screenTop - 7)) + 'px';
    const w = link(g);
    $('.wire .still').innerHTML = w.still;
    $('.wire .moving').innerHTML = w.moving;
    /* Keep message text readable when the whole box is scaled down. */
    list.style.setProperty('--fs', n(Math.max(13.5, 10.5 / g.k)) + 'px');
    paintStatus();
    if (stick) list.scrollTop = list.scrollHeight;
  }

  function paintStatus() {
    const node = $('.status');
    if (!node) return;
    const label = statusText.replace(/[.…\s]+$/, '').toUpperCase().slice(0, 14);
    node.textContent = label;
    if (label) node.setAttribute('textLength', Math.min(82, label.length * 7.6));
    else node.removeAttribute('textLength');
  }

  const atBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 24;

  function paintMessages(messages) {
    const key = JSON.stringify(messages);
    if (key === msgKey) return;
    msgKey = key;
    const stick = atBottom();
    const shades = ['#ffffff', '#c4c4c4', '#a6a6a6', '#8f8f8f'];
    list.innerHTML = messages.map((m, i) => {
      const age = messages.length - 1 - i;
      const col = shades[age] || '#858585';
      const solid = m.who === 'kaira' || age === 0;
      const who = m.who === 'kaira' ? 'KAIRA' : 'YOU';
      const chip = `<svg width="47" height="16" aria-hidden="true"><path d="M5 .5H46.5V10.5L41.5 15.5H.5V5Z" fill="${solid ? col : 'none'}" stroke="${col}"/><text x="23.5" y="12" text-anchor="middle" font-size="10.5" letter-spacing="1" fill="${solid ? '#000' : col}">${who}</text></svg>`;
      const node = `<svg class="node" width="9" height="9" aria-hidden="true"><path d="M.5 4.5L4.5 .5L8.5 4.5L4.5 8.5Z" fill="${solid ? col : '#060606'}" stroke="${col}"/></svg>`;
      const extra = age === 0 ? '<span class="chev" aria-hidden="true"><i></i><i></i><i></i></span>' : '';
      return `<div class="m ${m.who}${age === 0 ? ' last' : ''}" style="--c:${col}">${chip}${node}<span class="txt"><span class="say">${esc(m.text)}</span><span class="cursor"></span></span>${extra}</div>`;
    }).join('');
    if (stick) list.scrollTop = list.scrollHeight;
  }

  function mark() {
    const chats = query(opt.chat).filter(safe);
    if (query(opt.chat).length && !chats.length) warn('chat selector touches the core or a widget; nothing was hidden');
    const next = chats.find(visible) || chats[0] || null;
    if (next !== chatEl) {
      chatWatch.disconnect();
      chatEl = next;
      if (chatEl) chatWatch.observe(chatEl, { subtree: true, childList: true, characterData: true, attributes: true });
    }
    let takeover = false;
    let data = null;
    if (chatEl) {
      data = read();
      takeover = data.messages.length > 0 || textOf(chatEl).length < 60;
      if (!takeover) warn('could not read the messages; keeping the original chat box. Pass messages: { row, role, text }');
    }
    const lines = query(opt.connector).filter(safeLine);
    if (query(opt.connector).length && !lines.length) warn('connector selector touches the core or a widget; it was not hidden');
    const targets = takeover ? [...chats, ...lines] : [];
    document.querySelectorAll(`[${HIDDEN}]`).forEach((el) => { if (!targets.includes(el)) el.removeAttribute(HIDDEN); });
    targets.forEach((el) => { if (!el.hasAttribute(HIDDEN)) el.setAttribute(HIDDEN, ''); });
    return takeover ? data : null;
  }

  function update() {
    if (dead) return;
    const data = mark();
    const show = Boolean(data) && visible(chatEl);
    if (show) {
      statusText = data.status;
      root.classList.toggle('busy', BUSY.test(statusText));
      layout();
      paintStatus();
      paintMessages(data.messages);
    }
    if (show !== shown) {
      shown = show;
      clearTimeout(openTimer);
      root.classList.toggle('on', show);
      root.classList.toggle('opening', show);
      if (show) {
        list.scrollTop = list.scrollHeight;
        openTimer = setTimeout(() => root.classList.remove('opening'), 900);
      }
    }
  }

  const schedule = () => { if (!queued && !dead) queued = requestAnimationFrame(() => { queued = 0; update(); }); };
  const chatWatch = new MutationObserver(schedule);
  /* New nodes are hidden before the next paint, so the old design never flashes. */
  const wanted = [opt.chat, opt.connector].filter(Boolean).join(',');
  const relevant = (node) => {
    try { return node.nodeType === 1 && (node.matches(wanted) || Boolean(node.querySelector(wanted))); } catch { return false; }
  };
  const pageWatch = new MutationObserver((records) => {
    if (records.some((r) => [...r.addedNodes, ...r.removedNodes].some(relevant))) update();
  });
  pageWatch.observe(document.body, { childList: true, subtree: true });
  const events = ['resize', 'fullscreenchange', 'webkitfullscreenchange'];
  events.forEach((e) => addEventListener(e, schedule));
  const timer = setInterval(update, 150);
  document.fonts?.ready.then(() => { geomKey = ''; schedule(); });
  update();

  const api = {
    update,
    read,
    /* For testing: where the box is and whether it touches a widget. */
    geometry() {
      const art0 = box.getBoundingClientRect();
      const wire = $('.wire .still').getBoundingClientRect();
      const hits = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const overlaps = WIDGETS.filter((sel) => query(sel).some((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (hits(art0, r) || hits(wire, r));
      }));
      const pick = (r) => ({ left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) });
      return { shown, window: [innerWidth, innerHeight], box: pick(art0), connector: pick(wire), ring: geom && { cx: Math.round(geom.cx), cy: Math.round(geom.cy), r: Math.round(geom.r) }, overlaps };
    },
    destroy() {
      if (dead) return;
      dead = true;
      clearInterval(timer);
      clearTimeout(openTimer);
      cancelAnimationFrame(queued);
      chatWatch.disconnect();
      pageWatch.disconnect();
      events.forEach((e) => removeEventListener(e, schedule));
      document.querySelectorAll(`[${HIDDEN}]`).forEach((el) => el.removeAttribute(HIDDEN));
      hideStyle.remove();
      host.remove();
      if (window.kairaChat === api) delete window.kairaChat;
    },
  };
  window.kairaChat = api;
  return api;
}
