import { useEffect, useState } from 'react';
import { useAppLaunch } from './appLaunch';
import './appLaunch.css';

// Same cut-corner outline, tab and plates as the HUD widgets, drawn here so the
// pop-up can match them without touching the protected HUD files.
const W = 380;
const H = 240;

function outline(inset: number): string {
  const l = inset;
  const t = inset;
  const r = W - inset;
  const b = H - inset;
  const tl = Math.max(6, 36 - inset);
  const tr = Math.max(6, 34 - inset);
  const bl = Math.max(6, 22 - inset);
  return [
    `M ${l + tl} ${t}`, 'H 290', 'v 6', 'h -12', 'v -6', `H ${r - tr}`, `L ${r} ${t + tr}`,
    'V 104', 'h -6', 'v 16', 'h 6', 'V 196', 'h -12', 'v 14', 'h 12', `V ${b}`,
    `H ${l + bl}`, `L ${l} ${b - bl}`, 'V 132', 'h 6', 'v -16', 'h -6', `V ${t + tl}`, 'Z',
  ].join(' ');
}

const OUTER = outline(0);
const MIDDLE = outline(4);
const INNER = outline(9);
const TAB = 'M 30 0 H 204 L 222 26 H 30 Z';
const PLATES = [
  'M 10 32 V 10 H 32',
  `M ${W - 34} 46 V 26 H ${W - 10}`,
  `M 10 ${H - 32} V ${H - 10} H 32`,
  `M ${W - 34} ${H - 10} H ${W - 10} V ${H - 32}`,
];
const BAR_WIDTHS = [2, 1, 3, 1, 4, 2, 1, 3, 1, 2, 4, 1, 2, 1];
const BARS = (() => {
  let x = 34;
  return BAR_WIDTHS.map((width, i) => {
    const bar = { x, y: H - 28 + (i % 3), width, height: 12 - (i % 3) * 2 };
    x += width + 2;
    return bar;
  });
})();

function Frame() {
  return (
    <svg
      className="app-launch__frame"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d={INNER} fill="#000" />
      {BARS.map((bar) => (
        <rect key={bar.x} x={bar.x} y={bar.y} width={bar.width} height={bar.height} fill="#fff" fillOpacity="0.85" />
      ))}
      {PLATES.map((d) => (
        <path key={d} d={d} fill="none" stroke="#fff" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      ))}
      <path d={MIDDLE} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d={INNER} fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d={OUTER} fill="none" stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <path d={TAB} fill="#fff" />
    </svg>
  );
}

/** Centre-screen HUD panel shown while KAIRA opens an app. */
export default function AppLaunchPopup() {
  const launch = useAppLaunch();
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => setIconFailed(false), [launch.iconUrl]);
  if (!launch.visible) return null;

  const failed = launch.phase === 'failed';
  return (
    <div className="app-launch" data-testid="app-launch" data-phase={launch.phase} role="status" aria-live="polite">
      <div className="app-launch__card">
        <Frame />
        <div className="app-launch__tab">{failed ? 'APP LAUNCH · FAILED' : 'APP LAUNCH'}</div>
        <div className="app-launch__body">
          <div className="app-launch__icon">
            <div className="app-launch__ring" aria-hidden="true" />
            {launch.iconUrl && !iconFailed ? (
              <img src={launch.iconUrl} alt="" onError={() => setIconFailed(true)} />
            ) : (
              <span aria-hidden="true">{launch.name.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <div className="app-launch__label">{failed ? `COULD NOT OPEN ${launch.name}` : `OPENING ${launch.name}`}</div>
          <div className="app-launch__bar" aria-hidden="true"><i /></div>
        </div>
      </div>
    </div>
  );
}
