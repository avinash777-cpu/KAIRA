const VIEW_W = 380;
const VIEW_H = 240;

function borderPath(inset: number): string {
  const l = inset;
  const t = inset;
  const r = VIEW_W - inset;
  const b = VIEW_H - inset;
  const tl = Math.max(6, 36 - inset);
  const tr = Math.max(6, 34 - inset);
  const bl = Math.max(6, 22 - inset);
  return [
    `M ${l + tl} ${t}`,
    'H 290',
    'v 6',
    'h -12',
    'v -6',
    `H ${r - tr}`,
    `L ${r} ${t + tr}`,
    'V 104',
    'h -6',
    'v 16',
    'h 6',
    'V 196',
    'h -12',
    'v 14',
    'h 12',
    `V ${b}`,
    `H ${l + bl}`,
    `L ${l} ${b - bl}`,
    'V 132',
    'h 6',
    'v -16',
    'h -6',
    `V ${t + tl}`,
    'Z',
  ].join(' ');
}

const OUTER = borderPath(0);
const MIDDLE = borderPath(4);
const INNER = borderPath(9);

const TAB = 'M 30 0 H 204 L 222 26 H 178 V 20 H 164 V 26 H 30 Z';
const MICRO = 'M 300 0 H 366 L 358 18 H 292 Z';

const VENTS = Array.from({ length: 7 }, (_, i) => 104 + i * 8);
const BAR_WIDTHS = [2, 1, 3, 1, 4, 2, 1, 3, 1, 2, 4, 1, 2, 1];
const PLATES = [
  { id: 'tl', d: 'M 10 32 V 10 H 32' },
  { id: 'tr', d: `M ${VIEW_W - 34} 46 V 26 H ${VIEW_W - 10}` },
  { id: 'bl', d: `M 10 ${VIEW_H - 32} V ${VIEW_H - 10} H 32` },
  { id: 'br', d: `M ${VIEW_W - 34} ${VIEW_H - 10} H ${VIEW_W - 10} V ${VIEW_H - 32}` },
];
const RIVETS = [
  { cx: 14, cy: 14 },
  { cx: VIEW_W - 14, cy: 40 },
  { cx: VIEW_W - 14, cy: VIEW_H - 14 },
  { cx: 14, cy: VIEW_H - 14 },
];

const BARS = (() => {
  let cursor = 34;
  return BAR_WIDTHS.map((width, index) => {
    const bar = {
      x: cursor,
      y: VIEW_H - 28 + (index % 3),
      width,
      height: 12 - (index % 3) * 2,
    };
    cursor += width + 2;
    return bar;
  });
})();

export function HudFrame() {
  return (
    <svg
      className="hud__frame"
      data-testid="hud-frame"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id="hud-hatch"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="6"
            stroke="#ffffff"
            strokeWidth="1"
            strokeOpacity="0.55"
          />
        </pattern>
      </defs>

      <path className="hud__body" d={INNER} />

      <rect className="hud__hatch" x="232" y="8" width="44" height="6" fill="url(#hud-hatch)" />

      {VENTS.map((y, index) => (
        <rect
          key={`vent-${y}`}
          className="hud__vent"
          data-i={index}
          x="361"
          y={y}
          width="7"
          height="2.5"
        />
      ))}

      {BARS.map((bar, index) => (
        <rect
          key={`bar-${index}`}
          className="hud__barcode"
          data-i={index}
          x={bar.x}
          y={bar.y}
          width={bar.width}
          height={bar.height}
        />
      ))}

      <line
        className="hud__dots"
        x1="104"
        y1={VIEW_H - 14}
        x2="250"
        y2={VIEW_H - 14}
        vectorEffect="non-scaling-stroke"
      />

      {PLATES.map((plate, index) => (
        <path
          key={`plate-${plate.id}`}
          className="hud__plate"
          data-i={index}
          d={plate.d}
          vectorEffect="non-scaling-stroke"
        />
      ))}

      {RIVETS.map((rivet, index) => (
        <circle
          key={`rivet-${index}`}
          className="hud__rivet"
          data-i={index}
          cx={rivet.cx}
          cy={rivet.cy}
          r="1.8"
        />
      ))}

      <path className="hud__step" d="M 232 22 h 8 v -4 h 8 v -4 h 8 v 12 h -24 Z" />

      {Array.from({ length: 5 }, (_, i) => (
        <rect
          key={`seg-${i}`}
          className="hud__seg"
          data-i={i}
          x={180 + i * 5}
          y="9"
          width="3"
          height="3"
        />
      ))}

      <path
        className="hud__border hud__border--mid"
        d={MIDDLE}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
      />
      <path
        className="hud__border hud__border--inner"
        d={INNER}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
      />
      <path
        className="hud__border hud__border--outer"
        d={OUTER}
        pathLength={1}
        vectorEffect="non-scaling-stroke"
      />

      <path className="hud__tab" d={TAB} />
      <path className="hud__microtab" d={MICRO} />

      <text className="hud__frame-text hud__title" x="44" y="18">KAIRA</text>
      <text className="hud__frame-text hud__mode" x="104" y="18">RESPONSE</text>
      <text className="hud__frame-text hud__link" x="329" y="12.5" textAnchor="middle">LINK 01</text>
    </svg>
  );
}

export default HudFrame;
