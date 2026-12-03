import { useEffect, useState } from 'react';
import { useAppLaunch, type AppLaunchPhase } from './appLaunch';
import './appLaunch.css';

// A HUD panel in the same visual language as the widgets (cut corners, triple
// border, step tab, vents, barcode, plates) with its own layout: a reticle
// around the app icon, readouts either side and a three-step launch sequence.
// It is drawn here so the protected HUD files stay untouched.
const W = 560;
const H = 340;
const CX = 280;
const CY = 140;

function outline(inset: number): string {
  const l = inset;
  const t = inset;
  const r = W - inset;
  const b = H - inset;
  const tl = Math.max(6, 40 - inset);
  const tr = Math.max(6, 30 - inset);
  const br = Math.max(6, 26 - inset);
  const bl = Math.max(6, 22 - inset);
  return [
    `M ${l + tl} ${t}`, 'H 360', 'v 6', 'h -14', 'v -6', `H ${r - tr}`, `L ${r} ${t + tr}`,
    'V 120', 'h -6', 'v 20', 'h 6', 'V 232', 'h -12', 'v 16', 'h 12', `V ${b - br}`,
    `L ${r - br} ${b}`, 'H 300', 'v -6', 'h -16', 'v 6', `H ${l + bl}`, `L ${l} ${b - bl}`,
    'V 190', 'h 6', 'v -18', 'h -6', `V ${t + tl}`, 'Z',
  ].join(' ');
}

const OUTER = outline(0);
const MIDDLE = outline(5);
const INNER = outline(10);

const TAB = 'M 36 0 H 272 L 292 28 H 36 Z';

function polar(radius: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  return `${(CX + radius * Math.cos(a)).toFixed(2)} ${(CY + radius * Math.sin(a)).toFixed(2)}`;
}
function arc(radius: number, from: number, to: number): string {
  return `M ${polar(radius, from)} A ${radius} ${radius} 0 0 1 ${polar(radius, to)}`;
}
const SEGMENT_ARCS = [0, 90, 180, 270].map((start) => arc(68, start + 6, start + 66));
const RETICLE_TICKS = [0, 90, 180, 270].map((deg) => `M ${polar(82, deg)} L ${polar(94, deg)}`);

const BOX = 56;
const BRACKETS = [
  `M ${CX - BOX} ${CY - BOX + 14} V ${CY - BOX} H ${CX - BOX + 14}`,
  `M ${CX + BOX - 14} ${CY - BOX} H ${CX + BOX} V ${CY - BOX + 14}`,
  `M ${CX + BOX} ${CY + BOX - 14} V ${CY + BOX} H ${CX + BOX - 14}`,
  `M ${CX - BOX + 14} ${CY + BOX} H ${CX - BOX} V ${CY + BOX - 14}`,
];

const RULER = Array.from({ length: 21 }, (_, i) => ({ y: 70 + i * 10, major: i % 5 === 0 }));
const VENTS = Array.from({ length: 7 }, (_, i) => 150 + i * 8);
const BAR_WIDTHS = [2, 1, 3, 1, 4, 2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 1];
const BARS = (() => {
  let x = 40;
  return BAR_WIDTHS.map((width, i) => {
    const bar = { x, y: 312 + (i % 3), width, height: 14 - (i % 3) * 2 };
    x += width + 2;
    return bar;
  });
})();
const CELLS = Array.from({ length: 12 }, (_, i) => 300 + i * 18);
const EQ = Array.from({ length: 9 }, (_, i) => 430 + i * 10);
const DEG_TICKS = Array.from({ length: 48 }, (_, i) => {
  const major = i % 4 === 0;
  return `M ${polar(major ? 90 : 94, i * 7.5)} L ${polar(100, i * 7.5)}`;
}).join(' ');
const DEG_LABELS = [0, 180].map((deg) => ({ deg, pos: polar(110, deg).split(' ') }));
const HEX_DUMP = ['0x3F2A 9C41', '0xA70E 11D8', '0x5B93 E02F', '0x1C6D 7A84'];
const WAVE = Array.from({ length: 28 }, (_, i) => {
  const x = 424 + i * 3.6;
  const y = 262 + Math.sin(i * 0.85) * 9 * Math.sin(i * 0.23 + 1);
  return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
}).join(' ');

const STATE_TEXT: Record<AppLaunchPhase, string> = {
  showing: 'ANNOUNCING',
  opening: 'LAUNCHING',
  done: 'COMPLETE',
  failed: 'FAILED',
};

function shorten(name: string, max: number): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/** Pseudo-3D gimbal: CSS-transformed rings that tumble on different axes. */
function Gyro() {
  const ring = (r: number, dash: string, sat: number) => (
    <svg viewBox="0 0 220 220" width="220" height="220">
      <circle cx="110" cy="110" r={r} fill="none" stroke="#fff" strokeWidth="1.6" strokeDasharray={dash} />
      <circle cx="110" cy={110 - r} r="3.5" fill="#fff" />
      <circle cx={110 + r * Math.cos(sat)} cy={110 + r * Math.sin(sat)} r="2.2" fill="#fff" />
    </svg>
  );
  return (
    <div className="al-gyro" aria-hidden="true">
      <div className="al-g al-g--floor">
        <svg viewBox="0 0 220 220" width="220" height="220">
          {[96, 74, 52].map((r, i) => (
            <circle key={r} cx="110" cy="110" r={r} fill="none" stroke="#fff" strokeOpacity={0.55 - i * 0.12} strokeDasharray={i === 1 ? '1 5' : '14 6'} />
          ))}
          <path d="M 110 10 V 210 M 10 110 H 210" stroke="#fff" strokeOpacity="0.25" />
        </svg>
      </div>
      <div className="al-g al-g--a">{ring(92, '60 8 4 8', 2.2)}</div>
      <div className="al-g al-g--b">{ring(80, '2 6', 0.7)}</div>
      <div className="al-g al-g--c">{ring(66, '30 10', 4)}</div>
      <div className="al-g al-g--core" />
    </div>
  );
}

function Panel({ name, phase }: { name: string; phase: AppLaunchPhase }) {
  return (
    <svg
      className="al-svg"
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id="al-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeWidth="1" strokeOpacity="0.55" />
        </pattern>
        <pattern id="al-grid" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.7" fill="#fff" fillOpacity="0.16" />
        </pattern>
        <clipPath id="al-body"><path d={INNER} /></clipPath>
        <clipPath id="al-readout"><rect x="40" y="0" width="118" height={H} /></clipPath>
      </defs>

      <path d={OUTER} fill="#000" />
      <path d={INNER} fill="url(#al-grid)" />

      <g clipPath="url(#al-body)">
        <rect className="al-sweep" x="0" y="10" width="60" height={H - 20} />
      </g>

      {/* Left ruler */}
      {RULER.map((tick) => (
        <line key={tick.y} className="al-ruler" x1="20" x2={tick.major ? 32 : 26} y1={tick.y} y2={tick.y} />
      ))}

      {/* Right vents and bracket */}
      {VENTS.map((y) => (
        <rect key={y} className="al-vent" x="531" y={y} width="9" height="3" />
      ))}
      <path className="al-line" d="M 524 100 V 112 M 524 258 V 270" />

      {/* Top details */}
      <rect x="300" y="9" width="40" height="7" fill="url(#al-hatch)" />
      {Array.from({ length: 5 }, (_, i) => (
        <rect key={i} className="al-seg" x={348 + i * 6} y="9" width="3" height="4" />
      ))}
      <path className="al-line" d="M 520 34 H 540" />

      {/* Corner plates and rivets */}
      <path className="al-plate" d="M 12 36 V 12 H 36" />
      <path className="al-plate" d={`M ${W - 38} 50 V 28 H ${W - 12}`} />
      <path className="al-plate" d={`M 12 ${H - 36} V ${H - 12} H 36`} />
      <path className="al-plate" d={`M ${W - 40} ${H - 12} H ${W - 12} V ${H - 38}`} />
      {[[16, 16], [W - 16, 42], [W - 16, H - 16], [16, H - 16]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#fff" />
      ))}

      {/* Icon stage */}
      <g className="al-stage">
        <g className="al-spin-slow">
          <path d={DEG_TICKS} className="al-ring al-ring--tick2" />
        </g>
        {DEG_LABELS.map((l) => (
          <text key={l.deg} className="al-degree" x={l.pos[0]} y={l.pos[1]} textAnchor="middle" dominantBaseline="middle">
            {String(l.deg).padStart(3, '0')}
          </text>
        ))}
        {SEGMENT_ARCS.map((d) => (
          <path key={d} d={d} className="al-ring al-ring--seg al-spin-rev" />
        ))}
        <circle cx={CX} cy={CY} r="60" className="al-ring al-ring--thin" />
        {RETICLE_TICKS.map((d) => (
          <path key={d} d={d} className="al-ring al-ring--tick" />
        ))}
        {BRACKETS.map((d) => (
          <path key={d} d={d} className="al-bracket" />
        ))}
      </g>

      {/* Left readout */}
      <g clipPath="url(#al-readout)">
        <path className="al-line" d="M 40 82 H 150 M 40 82 V 92" />
        <text className="al-label" x="40" y="104">TARGET</text>
        <text className="al-value" x="40" y="126">{shorten(name.toUpperCase(), 11)}</text>
        <path className="al-line" d="M 40 138 H 150" />
        <text className="al-label" x="40" y="156">SOURCE</text>
        <text className="al-small" x="40" y="172">LOCAL APPS</text>
      </g>

      {/* Right readout */}
      <path className="al-line" d="M 410 82 H 520 M 520 82 V 92" />
      <text className="al-label" x="410" y="104">STATE</text>
      <text className="al-value al-state" x="410" y="126">{STATE_TEXT[phase]}</text>
      <path className="al-line" d="M 410 138 H 520" />
      <g className="al-eq">
        {EQ.map((x, i) => (
          <rect key={x} x={x} y="150" width="6" height="22" style={{ animationDelay: `${(i % 5) * 120}ms` }} />
        ))}
      </g>

      {/* Telemetry fillers */}
      <g className="al-dump">
        {HEX_DUMP.map((line, i) => (
          <text key={line} className="al-small" x="40" y={216 + i * 14} style={{ animationDelay: `${i * 260}ms` }}>{line}</text>
        ))}
      </g>
      <path className="al-line" d="M 40 202 H 150" />
      <path className="al-line" d="M 410 238 H 520" />
      <text className="al-label" x="410" y="252">SIGNAL</text>
      <path className="al-wave" d={WAVE} />

      {/* Bottom rail */}
      {BARS.map((bar) => (
        <rect key={bar.x} x={bar.x} y={bar.y} width={bar.width} height={bar.height} fill="#fff" fillOpacity="0.85" />
      ))}
      <line className="al-dots" x1="124" x2="288" y1="319" y2="319" />
      <g className="al-cells">
        {CELLS.map((x) => (
          <rect key={x} x={x} y="314" width="14" height="8" />
        ))}
      </g>

      {/* Borders and tabs */}
      <path className="al-border al-border--mid" d={MIDDLE} pathLength={1} />
      <path className="al-border al-border--inner" d={INNER} pathLength={1} />
      <path className="al-border al-border--outer" d={OUTER} pathLength={1} />
      <path d={TAB} fill="#fff" />
      <text className="al-tab" x="52" y="19">{phase === 'failed' ? 'APP LAUNCH · FAILED' : 'APP LAUNCH'}</text>

      <text className="al-title" x={CX} y="262" textAnchor="middle">
        {phase === 'failed' ? 'COULD NOT OPEN' : 'OPENING'}
      </text>
    </svg>
  );
}

/** Centre-screen HUD panel shown while KAIRA opens an app. */
export default function AppLaunchPopup() {
  const launch = useAppLaunch();
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => setIconFailed(false), [launch.iconUrl]);
  if (!launch.visible) return null;

  return (
    <div className="app-launch" data-testid="app-launch" data-phase={launch.phase} role="status" aria-live="polite">
      <div className="app-launch__card">
        <Panel name={launch.name} phase={launch.phase} />
        <Gyro />
        <div className="app-launch__icon">
          {launch.iconUrl && !iconFailed ? (
            <img src={launch.iconUrl} alt="" onError={() => setIconFailed(true)} />
          ) : (
            <span aria-hidden="true">{launch.name.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="app-launch__name">{shorten(launch.name.toUpperCase(), 22)}</div>
      </div>
    </div>
  );
}
