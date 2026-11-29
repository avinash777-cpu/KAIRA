// HUD backend data: live connections (lsof + local DB-IP country data), aircraft (adsb.fi) and agent events.
// No npm dependencies. Node 18+. Do not edit.
//
//   import { handleHud, agent } from './hud-backend.mjs'
//   first line of the HTTP request handler:  if (handleHud(req, res)) return
//
// IP Geolocation by DB-IP (https://db-ip.com), CC BY 4.0. Aircraft data by adsb.fi (https://adsb.fi), personal non-commercial use.

import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile, stat, rename } from 'node:fs/promises';
import path from 'node:path';

const CACHE_DIR = path.resolve(process.cwd(), '.hud-cache');
const GEO_BASE = 'https://cdn.jsdelivr.net/npm/@ip-location-db/dbip-country/';
const GEO_MAX_AGE = 35 * 86400000;
const SUSPECT_PORTS = new Set([23, 1337, 4444, 5555, 6666, 6667, 12345, 31337]);

/* ---------- country lookup ---------- */
export function ipv4ToNumber(ip) {
  const p = ip.split('.');
  if (p.length !== 4) return null;
  let n = 0;
  for (const part of p) {
    const v = Number(part);
    if (!/^\d{1,3}$/.test(part) || v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}
export function ipv6ToBigInt(ip) {
  let s = ip.split('%')[0].toLowerCase();
  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    const n = ipv4ToNumber(v4[1]);
    if (n === null) return null;
    s = s.slice(0, -v4[1].length) + Math.floor(n / 65536).toString(16) + ':' + (n % 65536).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : fill < 0) return null;
  const groups = halves.length === 2 ? [...head, ...Array(fill).fill('0'), ...tail] : head;
  let n = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}

const geo = { v4: null, v6: null, loading: false, failedAt: 0 };

function parseRanges(csv, convert) {
  const rows = [];
  for (const line of csv.split('\n')) {
    const [a, b, cc] = line.replace(/["\r]/g, '').split(',');
    if (!cc) continue;
    const start = convert(a), end = convert(b);
    if (start === null || end === null) continue;
    rows.push([start, end, cc]);
  }
  rows.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  return rows;
}
async function loadFile(name) {
  const file = path.join(CACHE_DIR, name);
  let age = Infinity;
  try { age = Date.now() - (await stat(file)).mtimeMs; } catch {}
  if (age > GEO_MAX_AGE) {
    try {
      const r = await fetch(GEO_BASE + name, { signal: AbortSignal.timeout(90000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const body = await r.text();
      if (body.length < 1000) throw new Error('download too small');
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(file + '.part', body);
      await rename(file + '.part', file);
      return body;
    } catch (e) {
      console.warn('[hud] could not download ' + name + ': ' + e.message);
      if (age === Infinity) return null;
    }
  }
  return readFile(file, 'utf8');
}
function ensureGeo() {
  if (geo.v4 || geo.loading || Date.now() - geo.failedAt < 600000) return;
  geo.loading = true;
  (async () => {
    try {
      const v4 = await loadFile('dbip-country-ipv4.csv');
      if (!v4) throw new Error('no country data');
      geo.v4 = parseRanges(v4, ipv4ToNumber);
      const v6 = await loadFile('dbip-country-ipv6.csv');
      if (v6) geo.v6 = parseRanges(v6, ipv6ToBigInt);
      console.log('[hud] country data ready (IP Geolocation by DB-IP)');
    } catch (e) {
      geo.failedAt = Date.now();
      console.warn('[hud] country lookup off: ' + e.message);
    } finally { geo.loading = false; }
  })();
}
export function isPrivate(ip) {
  if (ip.includes(':')) return /^(f[cd]|fe[89ab])/i.test(ip) || ip === '::1' || ip === '::';
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) ||
    (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
export function lookupCountry(ip) {
  if (isPrivate(ip)) return 'LAN';
  const six = ip.includes(':');
  const rows = six ? geo.v6 : geo.v4;
  const n = six ? ipv6ToBigInt(ip) : ipv4ToNumber(ip);
  if (!rows || n === null) return '??';
  let lo = 0, hi = rows.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (n < rows[mid][0]) hi = mid - 1;
    else if (n > rows[mid][1]) lo = mid + 1;
    else return rows[mid][2] === 'ZZ' ? '??' : rows[mid][2];
  }
  return '??';
}

/* ---------- live connections ---------- */
export function parseLsof(output) {
  const sockets = [];
  let name = 'unknown', pid = 0;
  for (const line of output.split('\n')) {
    const tag = line[0], value = line.slice(1);
    if (tag === 'p') { pid = Number(value); name = 'unknown'; }
    else if (tag === 'c') {
      name = value.replace(/\\x([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).trim() || 'unknown';
    } else if (tag === 'n') {
      const remote = value.split('->')[1];
      if (!remote) continue;
      const m = remote.match(/^\[?(.*?)\]?:(\d+)$/);
      if (!m) continue;
      const ip = m[1].replace(/^::ffff:(?=\d+\.)/i, '');
      if (ip === '::1' || ip.startsWith('127.')) continue; // this Mac talking to itself
      sockets.push({ pid, process: name, ip, port: Number(m[2]) });
    }
  }
  return sockets;
}
export function summarise(sockets) {
  const map = new Map();
  for (const s of sockets) {
    const key = s.process + '|' + s.ip + '|' + s.port;
    const item = map.get(key);
    if (item) { item.count++; continue; }
    const country = lookupCountry(s.ip);
    map.set(key, { key, process: s.process, ip: s.ip, port: s.port, country, count: 1, flagged: country !== 'LAN' && SUSPECT_PORTS.has(s.port) });
  }
  const connections = [...map.values()].sort((a, b) => b.flagged - a.flagged || b.count - a.count || a.key.localeCompare(b.key));
  const countries = new Map();
  for (const c of connections) {
    if (c.country === 'LAN' || c.country === '??') continue;
    const item = countries.get(c.country) || { country: c.country, count: 0, flagged: false };
    item.count += c.count;
    item.flagged = item.flagged || c.flagged;
    countries.set(c.country, item);
  }
  return {
    ok: true, total: sockets.length, flagged: connections.filter((c) => c.flagged).length,
    connections: connections.slice(0, 30), countries: [...countries.values()],
    geo: geo.v4 ? 'ready' : geo.loading ? 'loading' : 'off', interval: 2,
  };
}
let netCache = { at: 0, promise: null };
function readNet() {
  ensureGeo();
  if (netCache.promise && Date.now() - netCache.at < 1500) return netCache.promise;
  netCache = {
    at: Date.now(),
    promise: new Promise((resolve) => {
      execFile('lsof', ['-nP', '+c', '0', '-iTCP', '-sTCP:ESTABLISHED', '-F', 'pcn'], { timeout: 6000, maxBuffer: 4e6 }, (error, stdout) => {
        // lsof exits with 1 when it simply finds nothing
        if (error && !stdout && error.code !== 1) return resolve({ ok: false, error: 'lsof failed: ' + error.message });
        resolve(summarise(parseLsof(stdout || '')));
      });
    }),
  };
  return netCache.promise;
}

/* ---------- aircraft ---------- */
const air = { key: '', at: 0, data: null, pending: null, blockedUntil: 0, lastRequest: 0 };
export function parseAircraft(json) {
  const list = Array.isArray(json?.ac) ? json.ac : Array.isArray(json?.aircraft) ? json.aircraft : null;
  if (!list) throw new Error('unexpected response format');
  const out = [];
  for (const a of list) {
    const alt = typeof a.alt_baro === 'number' ? a.alt_baro : typeof a.alt_geom === 'number' ? a.alt_geom : null;
    if (a.alt_baro === 'ground' || alt === null || typeof a.lat !== 'number' || typeof a.lon !== 'number') continue;
    out.push({
      id: a.hex || a.flight || a.r, callsign: String(a.flight || a.r || a.hex || '?').trim(), type: a.t || null, reg: a.r || null,
      lat: a.lat, lon: a.lon, altFt: alt, speedKt: typeof a.gs === 'number' ? a.gs : null, track: typeof a.track === 'number' ? a.track : null,
    });
  }
  return out;
}
async function readAir(lat, lon) {
  const key = lat.toFixed(2) + ',' + lon.toFixed(2);
  const now = Date.now();
  if (air.pending) return air.pending;
  if (air.data && air.key === key && now - air.at < 10000) return air.data;
  if (now < air.blockedUntil) return { ok: false, error: 'rate limited' };
  if (now - air.lastRequest < 1100) return air.data && air.key === key ? air.data : { ok: false, error: 'wait' };
  air.lastRequest = now;
  air.pending = (async () => {
    try {
      const url = `https://opendata.adsb.fi/api/v3/lat/${lat.toFixed(2)}/lon/${lon.toFixed(2)}/dist/54`;
      const r = await fetch(url, { headers: { 'User-Agent': 'KAIRA-HUD/1.0 (personal non-commercial)' }, signal: AbortSignal.timeout(8000) });
      if (r.status === 429) air.blockedUntil = Date.now() + 60000;
      if (!r.ok) throw new Error('adsb.fi HTTP ' + r.status);
      air.data = { ok: true, aircraft: parseAircraft(await r.json()) };
    } catch (e) {
      console.warn('[hud] aircraft: ' + e.message);
      air.data = { ok: false, error: e.message };
    }
    air.key = key; air.at = Date.now(); air.pending = null;
    return air.data;
  })();
  return air.pending;
}

/* ---------- agent events ---------- */
const STAGES = ['listen', 'plan', 'tool', 'verify', 'speak'];
const state = { stage: null, visited: [], tool: null, startedAt: null, endedAt: null, model: null, latencyMs: null, tokens: null, contextPercent: null, log: [] };
export function redact(value) {
  return String(value ?? '')
    .replace(/\b(sk-|nvapi-|ghp_|gho_|github_pat_|AIza|xox[abp]-)[\w-]+/g, '[hidden]')
    .replace(/\bBearer\s+[\w.~+/=-]+/gi, 'Bearer [hidden]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[hidden]')
    .replace(/((?:api[_-]?key|access[_-]?token|token|password|passwd|secret|authorization)["']?\s*[=:]\s*["']?)(?!\[hidden\])[^\s"',}&]+/gi, '$1[hidden]')
    .replace(/(:\/\/[^\s/:@]+:)[^\s/@]+@/g, '$1[hidden]@')
    .replace(/\b[A-Za-z0-9+_-]{40,}\b/g, '[hidden]')
    .replace(/\s+/g, ' ').slice(0, 200);
}
function log(tag, message) {
  if (message === undefined || message === null || message === '') return;
  state.log.push({ at: Date.now(), tag: String(tag).slice(0, 4).toUpperCase(), message: redact(message) });
  if (state.log.length > 20) state.log.shift();
}
function enter(stage) {
  if (!state.startedAt || state.endedAt) { state.startedAt = Date.now(); state.endedAt = null; state.visited = []; state.tool = null; }
  state.stage = stage;
  if (!state.visited.includes(stage)) state.visited.push(stage);
}
const safe = (fn) => (...args) => { try { fn(...args); } catch (e) { console.warn('[hud] agent event: ' + e.message); } };
export const agent = {
  start: safe((text) => { state.startedAt = null; enter('listen'); log('HEAR', text); }),
  plan: safe((text) => { enter('plan'); log('PLAN', text); }),
  tool: safe((name, detail) => { enter('tool'); state.tool = String(name || 'tool').slice(0, 40); log('CALL', detail ?? name); }),
  verify: safe((text) => { enter('verify'); log('CHEK', text); }),
  speak: safe((text) => { enter('speak'); log('SAY', text); }),
  note: safe((text) => log('INFO', text)),
  error: safe((text) => { log('FAIL', text); state.stage = null; state.endedAt = Date.now(); }),
  done: safe(() => { state.stage = null; state.endedAt = Date.now(); }),
  stats: safe((s = {}) => {
    if (s.model) state.model = String(s.model).slice(0, 60);
    if (Number.isFinite(s.latencyMs)) state.latencyMs = Math.round(s.latencyMs);
    if (Number.isFinite(s.tokens)) state.tokens = s.tokens;
    if (Number.isFinite(s.contextPercent)) state.contextPercent = s.contextPercent;
    else if (Number.isFinite(s.contextUsed) && s.contextLimit > 0) state.contextPercent = (s.contextUsed / s.contextLimit) * 100;
  }),
};
export function agentSnapshot() {
  const end = state.endedAt || Date.now();
  return { ok: true, ...state, stages: STAGES, elapsedMs: state.startedAt ? end - state.startedAt : null };
}

/* ---------- HTTP ---------- */
const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
export function handleHud(req, res) {
  let url;
  try { url = new URL(req.url, 'http://localhost'); } catch { return false; }
  if (!url.pathname.startsWith('/v1/hud/')) return false;
  const origin = req.headers.origin;
  const send = (code, body) => {
    res.statusCode = code;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  const hostOk = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
  if (!hostOk || (origin && !LOCAL_ORIGIN.test(origin))) { send(403, { ok: false, error: 'forbidden' }); return true; }
  if (origin) { res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin'); }
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Methods', 'GET'); send(204); return true; }
  if (req.method !== 'GET') { send(405, { ok: false }); return true; }
  const fail = (e) => send(500, { ok: false, error: e.message });
  if (url.pathname === '/v1/hud/net') readNet().then((d) => send(200, d), fail);
  else if (url.pathname === '/v1/hud/agent') send(200, agentSnapshot());
  else if (url.pathname === '/v1/hud/air') {
    const lat = Number(url.searchParams.get('lat') ?? NaN), lon = Number(url.searchParams.get('lon') ?? NaN);
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) send(400, { ok: false, error: 'bad location' });
    else readAir(lat, lon).then((d) => send(200, d), fail);
  } else send(404, { ok: false });
  return true;
}
