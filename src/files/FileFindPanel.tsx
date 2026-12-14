import { useEffect, useState, type CSSProperties } from 'react';
import '@fontsource/orbitron/700.css';
import '@fontsource/share-tech-mono/400.css';
import { PAGE_SIZE, dismissFileFind, matchScore, useFileFind, type FoundFile } from './fileFind';
import './fileFind.css';

// "Orbital selector": file cards wired to the live AI Core. Drawn in one SVG on a
// 1470x830 design grid whose (735, 420) is pinned to the centre of the Core.
const CX = 735;
const CY = 420;
const W = 340;
const H = 150;
/** Card position and the angle where its wire meets the ring, clockwise from top left. */
const FOUR = [[140, 135, 212], [990, 135, 328], [990, 545, 32], [140, 545, 148]] as const;
const SIX = [[140, 110, 212], [990, 110, 328], [990, 340, 0], [990, 570, 32], [140, 570, 148], [140, 340, 180]] as const;

type Pt = readonly [number, number];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const poly = (pts: readonly Pt[]) => `M${pts.map((p) => p.join(' ')).join('L')}Z`;
const polar = (r: number, deg: number): Pt => [CX + r * Math.cos((deg * Math.PI) / 180), CY + r * Math.sin((deg * Math.PI) / 180)];
const diamond = (x: number, y: number, r: number) => poly([[x - r, y], [x, y - r], [x + r, y], [x, y + r]]);
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

function ago(ms: number): string {
  const days = Math.floor((Date.now() - ms) / 86_400_000);
  if (days <= 0) return 'TODAY';
  if (days === 1) return '1D AGO';
  if (days < 30) return `${days}D AGO`;
  if (days < 365) return `${Math.floor(days / 30)}MO AGO`;
  return `${Math.floor(days / 365)}Y AGO`;
}

function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1_048_576) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}

function kind(file: FoundFile): string {
  if (file.folder) return 'DIR';
  return /\.([A-Za-z0-9]{1,4})$/.exec(file.name)?.[1].toUpperCase() ?? 'FILE';
}

const GLYPHS = 'ABCDEFGHJKLMNPRSTUVXYZ0123456789#%/<>';

function useDecode(text: string, delay: number): string {
  const [frame, setFrame] = useState(0);
  const total = 18;
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setFrame(total); return undefined; }
    let n = 0;
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      timer = setInterval(() => {
        n += 1;
        setFrame(n);
        if (n >= total) clearInterval(timer);
      }, 40);
    }, delay);
    return () => { clearTimeout(start); clearInterval(timer); };
  }, [text, delay]);
  const done = Math.floor((frame / total) * text.length);
  return text.slice(0, done) + [...text.slice(done)].map((c, i) => (c === ' ' ? c : GLYPHS[(i * 7 + frame * 11) % GLYPHS.length])).join('');
}

/** Where the Core sits on screen, and the scale of the design grid. */
function useCoreAnchor() {
  const read = () => {
    const box = document.querySelector('[data-region="core"]')?.getBoundingClientRect();
    const x = box?.width ? box.left + box.width / 2 : window.innerWidth / 2;
    const y = box?.height ? box.top + box.height / 2 : window.innerHeight / 2;
    return { x, y, s: Math.min(window.innerWidth / 1470, window.innerHeight / 830) };
  };
  const [anchor, setAnchor] = useState(read);
  useEffect(() => {
    const update = () => setAnchor(read());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return anchor;
}

const Slashes = ({ x, y, n }: { x: number; y: number; n: number }) => (
  <path className="ff-fill" d={range(n).map((i) => `M${x + i * 7} ${y + 9}l5 -9h3l-5 9Z`).join('')} />
);

const Ticks = ({ r, n, len }: { r: number; n: number; len: number }) => (
  <path
    className="ff-tick"
    d={range(n).map((i) => `M${polar(r, (i * 360) / n).join(' ')}L${polar(r + (i % 6 ? len : len * 2), (i * 360) / n).join(' ')}`).join('')}
  />
);

function frame(x: number, y: number) {
  const c = 16;
  return poly([[x + c, y], [x + W * 0.6, y], [x + W * 0.6 + 8, y + 7], [x + W - c, y + 7], [x + W, y + 7 + c], [x + W, y + H * 0.45],
    [x + W - 7, y + H * 0.45 + 7], [x + W - 7, y + H * 0.7], [x + W, y + H * 0.7 + 7], [x + W, y + H - c], [x + W - c, y + H],
    [x + W * 0.42, y + H], [x + W * 0.42 - 8, y + H - 7], [x + c, y + H - 7], [x, y + H - 7 - c], [x, y + c]]);
}

interface CardProps {
  file: FoundFile;
  number: number;
  query: string;
  slot: readonly [number, number, number];
  order: number;
  selected: boolean;
}

function Card({ file, number, query, slot: [x, y], order, selected }: CardProps) {
  const left = x < CX;
  const pct = matchScore(file.name, query);
  const ink = selected ? 'ff-dark' : 'ff-light';
  const socket = left ? x + W - 2 : x + 2;
  const out = left ? 1 : -1;
  const bx0 = x - 30;
  const by0 = y - 24;
  const bw = W + 60;
  const bh = H + 56;
  const delay = 520 + order * 130;
  const name = useDecode(clip(file.name, 22), delay + 280);
  const style = {
    left: bx0, top: by0, width: bw, height: bh,
    '--dx': `${CX - (x + W / 2)}px`,
    '--dy': `${CY - (y + H / 2)}px`,
    '--side': left ? 1 : -1,
    '--delay': `${delay}ms`,
    '--order': `${order * 60}ms`,
  } as CSSProperties;
  const core = `${CX - bx0}px ${CY - by0}px`;
  return (
    <div className={`ff-vortex${selected ? ' ff-vortex--on' : ''}`} style={{ ...style, transformOrigin: core }}>
      <div className="ff-card">
      <svg viewBox={`${bx0} ${by0} ${bw} ${bh}`} width={bw} height={bh}>
      {[3, 2, 1].map((k) => (
        <path key={k} className="ff-plate" style={{ opacity: 0.75 - k * 0.18 }} d={frame(x - out * k * 6, y + k * 6)} />
      ))}
      <path className="ff-halo" d={frame(x, y)} />
      <path className="ff-frame" d={frame(x, y)} />
      <path className="ff-thin" d={poly([[x + 19, y + 7], [x + W - 19, y + 13], [x + W - 13, y + 25], [x + W - 13, y + H - 19], [x + W - 19, y + H - 7], [x + 19, y + H - 13], [x + 7, y + H - 26], [x + 7, y + 19]])} />

      <path className="ff-fill" d={poly([[x + 16, y - 18], [x + 142, y - 18], [x + 162, y + 6], [x + 16, y + 6]])} />
      <text className="ff-display ff-dark" x={x + 28} y={y - 1} fontSize="12" letterSpacing="3">FILE {String(number).padStart(2, '0')}</text>
      <Slashes x={x + 164} y={y - 16} n={9} />

      <path className={selected ? 'ff-panel ff-panel--on' : 'ff-panel'} d={poly([[x + 14, y + 18], [x + W - 28, y + 18], [x + W - 16, y + 30], [x + W - 16, y + 88], [x + 14, y + 88]])} />
      <rect x={x + 22} y={y + 25} width="46" height="56" fill={selected ? '#000' : '#161616'} />
      <path className="ff-frame ff-frame--fine" d={`M${x + 22} ${y + 35}v-10h10M${x + 58} ${y + 25}h10v10M${x + 68} ${y + 71}v10h-10M${x + 32} ${y + 81}h-10v-10`} />
      <path className="ff-doc" d={`M${x + 29} ${y + 31}h22l10 10v30h-32Z M${x + 51} ${y + 31}v10h10`} />
      <path className="ff-thin" d={[45, 50, 55].map((v) => `M${x + 34} ${y + v}h22`).join('')} />
      <rect x={x + 26} y={y + 58} width="30" height="10" fill="#fff" />
      <text className="ff-dark" x={x + 41} y={y + 65.5} fontSize="7" textAnchor="middle">{kind(file)}</text>

      <text className={`ff-display ${ink}`} x={x + 80} y={y + 44} fontSize={file.name.length > 18 ? 11.5 : 15}>{name}</text>
      <text className={`${ink} ff-dim`} x={x + 80} y={y + 61} fontSize="10">{clip(file.dir, 34)}</text>
      <text className={ink} x={x + 80} y={y + 77} fontSize="9">{selected ? '◆' : '◇'} MATCH · {pct}%</text>
      <path className={selected ? 'ff-ink' : 'ff-fill'} style={{ opacity: 0.2 }} d={range(20).map((k) => `M${x + 205 + k * 5} ${y + 72}h3v8h-3Z`).join('')} />
      <path className={selected ? 'ff-ink' : 'ff-fill'} d={range(Math.round(pct / 5)).map((k) => `M${x + 205 + k * 5} ${y + 72}h3v8h-3Z`).join('')} />

      {([['SIZE', file.folder ? 'FOLDER' : size(file.size)], ['EDIT', ago(file.modified)], ['TYPE', kind(file)]] as const).map(([label, value], k) => {
        const bx = x + 16 + k * 105;
        return (
          <g key={label}>
            <path className="ff-box" d={poly([[bx, y + 96], [bx + 92, y + 96], [bx + 98, y + 102], [bx + 98, y + 122], [bx, y + 122]])} />
            <text className="ff-light ff-dim" x={bx + 6} y={y + 105} fontSize="6.5">{label}</text>
            <text className="ff-light" x={bx + 6} y={y + 118} fontSize="10">{value}</text>
          </g>
        );
      })}
      <path className="ff-fill" d={range(34).map((k) => `M${x + 16 + k * 4} ${y + 129}h${(k * 7 + number) % 3 ? 1 : 3}v9h-${(k * 7 + number) % 3 ? 1 : 3}Z`).join('')} />
      {range(3).map((k) => <circle key={k} className={k === 0 || selected ? 'ff-dot ff-dot--on' : 'ff-dot'} cx={x + 282 + k * 13} cy={y + 133} r="4" />)}

      <path className="ff-comb" d={range(12).map((k) => `M${left ? x - 17 : x + W + 6} ${y + 30 + k * 8}h11v4h-11Z`).join('')} />
      <Slashes x={x + 170} y={y + H + 5} n={18} />
      <path className="ff-socket" d={poly([[socket, y + 46], [socket + out * 16, y + 52], [socket + out * 16, y + 98], [socket, y + 104]])} />
      <path className="ff-fill" d={[58, 70, 82].map((v) => `M${socket + (left ? 5 : -11)} ${y + v}h6v8h-6Z`).join('')} />
      {selected && (
        <g>
          <rect x={x + W - 132} y={y - 19} width="128" height="15" fill="#fff" />
          <text className="ff-display ff-dark" x={x + W - 68} y={y - 8} fontSize="9" textAnchor="middle">▶ TARGET LOCK</text>
        </g>
      )}
      </svg>
      <i className="ff-scan" />
      <i className="ff-flash" />
      </div>
      {range(10).map((k) => (
        <i
          key={k}
          className="ff-spark"
          style={{ left: bw / 2, top: bh / 2, '--a': `${k * 36 + order * 11}deg`, '--r': `${170 + (k % 3) * 45}px` } as CSSProperties}
        />
      ))}
    </div>
  );
}

function Wire({ slot: [x, y, angle], order, selected }: { slot: readonly [number, number, number]; order: number; selected: boolean }) {
  const left = x < CX;
  const m = left ? 1 : -1;
  const ax = left ? x + W + 14 : x - 14;
  const ay = y + H / 2;
  const [ex, ey] = polar(204, angle);
  const flat = Math.abs(ey - ay) < 20;
  const bx = ax + m * (flat ? 10 : 40);
  const cx = bx + m * (flat ? 10 : Math.abs(ey - ay) * 0.45);
  const path = (offset: number) => `M${ax} ${ay + offset}H${bx}L${cx} ${ey + offset}H${ex - m * 8}`;
  const delay = { animationDelay: `${180 + order * 90}ms` };
  return (
    <g className={`ff-wire${selected ? ' ff-wire--on' : ''}`}>
      <path className="ff-rail" style={delay} d={path(0)} pathLength={1} />
      <path className="ff-rail ff-rail--thin" style={delay} d={path(y < CY ? 7 : -7)} pathLength={1} />
      <path className="ff-pulse" d={path(0)} pathLength={1} />
      <circle className="ff-dot" cx={ax} cy={ay} r="6" />
      <circle cx={ax} cy={ay} r="2" fill="#fff" />
      <circle className="ff-thin" cx={ex} cy={ey} r="10" />
      <path className={selected ? 'ff-node ff-node--on' : 'ff-node'} d={diamond(ex, ey, 6)} />
    </g>
  );
}

/** File search results around the AI Core: say the number to open one. */
export default function FileFindPanel() {
  const { visible } = useFileFind();
  useEffect(() => {
    if (!visible) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dismissFileFind(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);
  return visible ? <Orbit /> : null;
}

function Orbit() {
  const { query, files, opening, page, closing } = useFileFind();
  const { x, y, s } = useCoreAnchor();
  const pages = Math.ceil(files.length / PAGE_SIZE);
  const slots = files.length > 4 ? SIX : FOUR;
  const first = page * PAGE_SIZE;
  const shown = files.slice(first, first + PAGE_SIZE);
  const selected = opening >= 0 ? opening : 0;
  const title = useDecode(clip(query.toUpperCase(), 20), 700);
  return (
    <div className={`ff${closing ? ' ff--closing' : ''}${opening >= 0 ? ' ff--opening' : ''}`} role="status" aria-live="polite">
      <div
        className="ff-shade"
        style={{ background: `radial-gradient(circle at ${x}px ${y}px, transparent 0 ${190 * s}px, rgba(0,0,0,0.8) ${262 * s}px)` }}
      />
      <div className="ff-stage" style={{ left: x - CX * s, top: y - CY * s, transform: `scale(${s})` }}>
        <i className="ff-burst" />
        {range(4).map((k) => <i key={k} className="ff-wave" style={{ '--k': k } as CSSProperties} />)}
        {range(28).map((k) => (
          <i key={k} className="ff-ray" style={{ '--a': `${(k * 360) / 28 + (k % 2) * 5}deg`, '--k': k % 5 } as CSSProperties} />
        ))}

        <svg className="ff-layer ff-ring" viewBox="0 0 1470 830" width="1470" height="830">
          <circle className="ff-frame ff-frame--fine" cx={CX} cy={CY} r="202" />
          <g className="ff-spin"><Ticks r={206} n={144} len={4} /></g>
          <path className="ff-arc" d={`M${polar(218, -35).join(' ')}A218 218 0 0 1 ${polar(218, 35).join(' ')}M${polar(218, 145).join(' ')}A218 218 0 0 1 ${polar(218, 215).join(' ')}`} />
        </svg>
        {[[232, 'a'], [250, 'b'], [268, 'c']].map(([r, id]) => (
          <svg key={id} className={`ff-layer ff-gyro ff-gyro--${id}`} viewBox="0 0 1470 830" width="1470" height="830">
            <circle cx={CX} cy={CY} r={r} />
          </svg>
        ))}

        <svg className="ff-layer" viewBox="0 0 1470 830" width="1470" height="830">
          {shown.map((f, i) => <Wire key={f.path} slot={slots[i]} order={i} selected={first + i === selected} />)}
        </svg>

        {shown.map((f, i) => (
          <Card key={f.path} file={f} number={first + i + 1} query={query} slot={slots[i]} order={i} selected={first + i === selected} />
        ))}

        <svg className="ff-layer ff-tag ff-tag--top" viewBox="0 0 1470 830" width="1470" height="830">
          <path className="ff-box" d={poly([[CX - 58, CY - 226], [CX + 58, CY - 226], [CX + 46, CY - 205], [CX - 46, CY - 205]])} />
          <text className="ff-display ff-light" x={CX} y={CY - 211} fontSize="10" textAnchor="middle">{files.length} FOUND</text>
        </svg>
        <svg className="ff-layer ff-tag ff-tag--bottom" viewBox="0 0 1470 830" width="1470" height="830">
          <path className="ff-fill" d={poly([[CX - 92, CY + 196], [CX + 92, CY + 196], [CX + 112, CY + 216], [CX + 92, CY + 236], [CX - 92, CY + 236], [CX - 112, CY + 216]])} />
          <text className="ff-display ff-dark" x={CX} y={CY + 223} fontSize={query.length > 12 ? 12 : 19} letterSpacing={query.length > 12 ? 2 : 6} textAnchor="middle">{title}</text>
          {pages > 1 && (
            <>
              {range(pages).map((k) => (
                <path key={k} className={k === page ? 'ff-node ff-node--on' : 'ff-node'} d={diamond(CX + (k - (pages - 1) / 2) * 30, CY + 254, 8)} />
              ))}
              <text className="ff-light ff-dim" x={CX} y={CY + 278} fontSize="9" letterSpacing="4" textAnchor="middle">PAGE {page + 1} / {pages}</text>
            </>
          )}
        </svg>
        <i className="ff-line" />
      </div>
    </div>
  );
}
