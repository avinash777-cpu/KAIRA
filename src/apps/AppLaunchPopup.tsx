import { useEffect, useState } from 'react';
import { useAppLaunch, type AppLaunchPhase } from './appLaunch';
import './appLaunch.css';

// A HUD panel in the same visual language as the widgets (cut corners, triple
// border, step tab, hatch strips, latches, vents, barcode, plates). The only
// text is the app name and its source. It is drawn here so the protected HUD
// files stay untouched.
const W = 560;
const H = 340;

function outline(inset: number): string {
  const l = inset;
  const t = inset;
  const r = W - inset;
  const b = H - inset;
  const tl = Math.max(6, 40 - inset);
  const tr = Math.max(6, 34 - inset);
  const br = Math.max(6, 26 - inset);
  const bl = Math.max(6, 22 - inset);
  return [
    `M ${l + tl} ${t}`, 'H 360', 'v 6', 'h -14', 'v -6', `H ${r - tr}`, `L ${r} ${t + tr}`,
    'V 100', 'h -6', 'v 22', 'h 6', 'V 150', 'h -4', 'v 8', 'h 4', 'V 226', 'h -12', 'v 18', 'h 12',
    `V ${b - br}`, `L ${r - br} ${b}`, 'H 300', 'v -6', 'h -16', 'v 6', 'H 150', 'v -5', 'h -24', 'v 5',
    `H ${l + bl}`, `L ${l} ${b - bl}`, 'V 200', 'h 6', 'v -20', 'h -6', 'V 120', 'h 4', 'v -8', 'h -4',
    `V ${t + tl}`, 'Z',
  ].join(' ');
}

const OUTER = outline(0);
const MIDDLE = outline(5);
const INNER = outline(10);

const TAB = 'M 36 0 H 250 L 270 28 H 226 V 22 H 212 V 28 H 36 Z';
const WINDOW = 'M 156 82 H 404 L 420 98 V 232 L 404 248 H 156 L 140 232 V 98 Z';

const RULER = Array.from({ length: 21 }, (_, i) => ({ y: 70 + i * 10, major: i % 5 === 0 }));
const VENTS = Array.from({ length: 7 }, (_, i) => 160 + i * 8);
const TOP_TICKS = Array.from({ length: 22 }, (_, i) => ({ x: 380 + i * 6, major: i % 5 === 0 }));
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
// Static detail stripes on the side modules (no text).
const STRIPES = [38, 24, 46, 18, 34, 28, 42].map((w, i) => ({ y: 96 + i * 9, w }));

const BOX = 66;
const CX = 280;
const CY = 135;
const BRACKETS = [
  `M ${CX - BOX} ${CY - BOX + 16} V ${CY - BOX} H ${CX - BOX + 16}`,
  `M ${CX + BOX - 16} ${CY - BOX} H ${CX + BOX} V ${CY - BOX + 16}`,
  `M ${CX + BOX} ${CY + BOX - 16} V ${CY + BOX} H ${CX + BOX - 16}`,
  `M ${CX - BOX + 16} ${CY + BOX} H ${CX - BOX} V ${CY + BOX - 16}`,
];

function shorten(name: string, max: number): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function Panel({ phase }: { phase: AppLaunchPhase }) {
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
      </defs>

      {/* Outside the frame: hatch strips, corner brackets, end markers */}
      <rect x="380" y="-12" width="96" height="6" fill="url(#al-hatch)" />
      <rect x="70" y={H + 6} width="130" height="6" fill="url(#al-hatch)" />
      <path className="al-plate" d={`M -8 26 V -8 H 26 M ${W + 8} 26 V -8 H ${W - 26} M -8 ${H - 26} V ${H + 8} H 26 M ${W + 8} ${H - 26} V ${H + 8} H ${W - 26}`} />
      <path className="al-line" d={`M -26 ${H / 2} H -12 M ${W + 12} ${H / 2} H ${W + 26}`} />
      <polygon className="al-fill" points={`-32,${H / 2} -26,${H / 2 - 4} -20,${H / 2} -26,${H / 2 + 4}`} />
      <polygon className="al-fill" points={`${W + 20},${H / 2} ${W + 26},${H / 2 - 4} ${W + 32},${H / 2} ${W + 26},${H / 2 + 4}`} />

      <path d={OUTER} fill="#000" />
      <path d={INNER} fill="url(#al-grid)" />
      <g clipPath="url(#al-body)">
        <rect className="al-sweep" x="0" y="10" width="60" height={H - 20} />
      </g>

      {/* Left ruler and side module */}
      {RULER.map((tick) => (
        <line key={tick.y} className="al-ruler" x1="20" x2={tick.major ? 32 : 26} y1={tick.y} y2={tick.y} />
      ))}
      <path className="al-line" d="M 40 82 H 124 L 132 90 V 164 H 40 Z" />
      {STRIPES.map((s, i) => (
        <rect key={s.y} className="al-stripe" x="48" y={s.y} width={s.w} height="3" style={{ animationDelay: `${i * 180}ms` }} />
      ))}
      <path className="al-line" d="M 40 178 H 112 M 40 186 H 92" />

      {/* Right vents and side module */}
      {VENTS.map((y) => (
        <rect key={y} className="al-vent" x="531" y={y} width="9" height="3" />
      ))}
      <path className="al-line" d="M 436 82 H 520 V 156 H 428 L 436 148 Z" />
      {STRIPES.map((s, i) => (
        <rect key={s.y} className="al-stripe" x={512 - s.w} y={s.y} width={s.w} height="3" style={{ animationDelay: `${i * 140 + 90}ms` }} />
      ))}
      <path className="al-line" d="M 448 178 H 520 M 468 186 H 520" />

      {/* Top details */}
      <rect x="300" y="9" width="40" height="7" fill="url(#al-hatch)" />
      {TOP_TICKS.map((tick) => (
        <line key={tick.x} className="al-ruler" x1={tick.x} x2={tick.x} y1="22" y2={tick.major ? 32 : 27} />
      ))}

      {/* Corner plates and rivets */}
      <path className="al-plate" d="M 14 38 V 14 H 38" />
      <path className="al-plate" d={`M ${W - 40} 54 V 30 H ${W - 14}`} />
      <path className="al-plate" d={`M 14 ${H - 38} V ${H - 14} H 38`} />
      <path className="al-plate" d={`M ${W - 42} ${H - 14} H ${W - 14} V ${H - 40}`} />
      {[[18, 18], [W - 18, 44], [W - 18, H - 18], [18, H - 18], [W - 60, 18], [60, H - 18]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#fff" />
      ))}

      {/* Icon window */}
      <path className="al-window" d={WINDOW} />
      <path className="al-line" d="M 140 165 H 128 M 420 165 H 432" />
      <polygon className="al-fill" points="128,160 122,165 128,170" />
      <polygon className="al-fill" points="432,160 438,165 432,170" />
      <path className="al-line" d="M 156 74 H 196 M 364 74 H 404 M 156 256 H 196 M 364 256 H 404" />
      {BRACKETS.map((d) => (
        <path key={d} d={d} className="al-bracket" />
      ))}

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

      {/* Borders and tab */}
      <path className="al-border al-border--mid" d={MIDDLE} pathLength={1} />
      <path className="al-border al-border--inner" d={INNER} pathLength={1} />
      <path className="al-border al-border--outer" d={OUTER} pathLength={1} />
      <path d={TAB} fill="#fff" />
      <text className="al-tab" x="52" y="19">{phase === 'failed' ? 'APP LAUNCH · FAILED' : 'APP LAUNCH'}</text>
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
        <Panel phase={launch.phase} />
        <div className="app-launch__icon">
          {launch.iconUrl && !iconFailed ? (
            <img src={launch.iconUrl} alt="" onError={() => setIconFailed(true)} />
          ) : (
            <span aria-hidden="true">{launch.name.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
        <div className="app-launch__name">{shorten(launch.name.toUpperCase(), 22)}</div>
        <div className="app-launch__source">
          {launch.phase === 'failed' ? 'COULD NOT OPEN' : 'SOURCE · LOCAL APPS'}
        </div>
      </div>
    </div>
  );
}
