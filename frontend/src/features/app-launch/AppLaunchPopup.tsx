import { useEffect, useState } from 'react';
import { useAppLaunch } from './appLaunch';
import { LaunchText, canDraw } from './launchFont';
import './appLaunch.css';

// "Docking clamp" panel: two side jaws lock onto a centre plate. Depth comes
// from stacked copies of the plate silhouettes in CSS 3D space. The only text is
// the tab, the app name and its source. Protected HUD files stay untouched.
const CORE = 'M270 110H630L665 145V415L630 450H270L235 415V145Z';
const JAW = 'M130 95H245L262 112V165L215 190V370L262 395V448L245 465H130L95 430V345L75 325V235L95 215V130Z';
const HEAD = 'M335 110V72H350L365 56H535L550 72H565V110Z';
const FOOT = 'M350 450H550V478L528 496H372L350 478Z';
const DEPTH = 18;
const MIRROR = 'translate(900 0) scale(-1 1)';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function Svg({ className, z, depth = 0, children }: { className: string; z: number; depth?: number; children: React.ReactNode }) {
  return (
    <svg
      className={`al-layer ${className}`}
      style={{ transform: `translateZ(${z}px)`, '--d': depth } as React.CSSProperties}
      width="900"
      height="560"
      viewBox="0 0 900 560"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

/** Plate silhouettes, shared by the extrusion layers and the front face. */
function Plates({ fill, stroke }: { fill: string; stroke: string }) {
  const paint = { fill, stroke };
  return (
    <>
      <path d={CORE} {...paint} strokeWidth="2" />
      <path d={HEAD} {...paint} strokeWidth="2" />
      <path d={FOOT} {...paint} strokeWidth="2" />
      <g className="al-jaw al-jaw--left"><path d={JAW} {...paint} strokeWidth="3" /></g>
      <g className="al-jaw al-jaw--right"><path d={JAW} transform={MIRROR} {...paint} strokeWidth="3" /></g>
    </>
  );
}

function Slashes({ x, y, n, step }: { x: number; y: number; n: number; step: number }) {
  return <>{range(n).map((i) => <path key={i} className="al-slash" d={`M${x + i * step} ${y + 12}l9.6 -12`} />)}</>;
}

function Bolt({ x, y }: { x: number; y: number }) {
  return (
    <g className="al-bolt" transform={`translate(${x} ${y})`}>
      <path d="M-6 0L-3 -5H3L6 0L3 5H-3Z" />
      <path d="M-2.5 0H2.5" />
    </g>
  );
}

function JawDetail() {
  return (
    <>
      <path className="al-line al-line--soft" d="M137 109H236L248 121V156L201 181V379L248 404V439L236 451H137L108 422V338L90 318V242L108 222V138Z" />
      <path className="al-line al-line--faint" d="M143 116H231L240 125V150L194 175V385L240 410V435L231 444H143L115 416V335L97 315V245L115 225V144Z" />
      <path className="al-line al-line--soft" d="M112 215H188V348H112Z" />
      {range(8).map((i) => (
        <g key={i}>
          <rect className="al-led" x="118" y={219 + i * 16} width="52" height="7" style={{ animationDelay: `${i * 130}ms` }} />
          <rect x="174" y={220 + i * 16} width="5" height="5" fill="#fff" fillOpacity="0.5" />
        </g>
      ))}
      <rect x="182" y="215" width="3" height="133" fill="#fff" fillOpacity="0.5" />
      <Slashes x={135} y={122} n={6} step={11} />
      <Slashes x={135} y={426} n={6} step={11} />
      {/* Circuit traces */}
      <path className="al-line al-line--soft" d="M128 153H168L182 167H196M128 165H156L170 180V200M128 408H168L182 394H196M128 396H156L170 381V362" />
      {[[196, 167], [170, 200], [196, 394], [170, 362]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" fill="#fff" />
      ))}
      {range(12).map((i) => <path key={i} className="al-line al-line--soft" d={`M99 ${240 + i * 7}h${i % 4 === 0 ? 9 : 5}`} />)}
      {range(5).map((i) => <rect key={i} x={142 + i * 15} y="99" width="9" height="4" fill="#fff" fillOpacity="0.7" />)}
      {range(5).map((i) => <rect key={i} x={142 + i * 15} y="457" width="9" height="4" fill="#fff" fillOpacity="0.7" />)}
      <path className="al-plate" d="M103 150V133L118 118M103 410V427L118 442" />
      <Bolt x={122} y={142} /><Bolt x={122} y={419} /><Bolt x={228} y={121} /><Bolt x={228} y={439} />
      {/* Hydraulic clamp arms */}
      {[185, 375].map((y) => (
        <g key={y}>
          <path d={`M215 ${y}H250`} stroke="#fff" strokeWidth="7" />
          <path d={`M215 ${y - 6}H244M215 ${y + 6}H244`} className="al-line al-line--soft" />
          <rect x="250" y={y - 9} width="16" height="18" fill="#000" stroke="#fff" />
          <rect x="255" y={y - 3} width="6" height="6" fill="#fff" />
        </g>
      ))}
      <path className="al-line al-line--soft" d="M55 200V360M45 230V330M62 252V308" />
      <path d="M69 270l-9 10 9 10z" fill="#fff" />
      <path d="M52 270l-9 10 9 10" className="al-line" />
    </>
  );
}

function Details({ failed }: { failed: boolean }) {
  return (
    <>
      <path className="al-line al-line--soft" d="M280 122H620L652 154V406L620 438H280L248 406V154Z" />
      <path className="al-line al-line--faint al-dash" d="M286 130H614L644 160V400L614 430H286L256 400V160Z" />
      <g className="al-jaw al-jaw--left"><JawDetail /></g>
      <g className="al-jaw al-jaw--right"><g transform={MIRROR}><JawDetail /></g></g>

      <Slashes x={280} y={133} n={5} step={11} />
      <Slashes x={568} y={133} n={5} step={11} />
      {range(17).map((i) => <path key={i} className="al-line" d={`M${386 + i * 8} 118v${i % 4 === 0 ? 10 : 5}`} />)}
      {[0, 1].map((side) => (
        <g key={side} transform={side ? MIRROR : undefined}>
          <path className="al-line al-line--soft" d="M272 226H300L312 238V292L300 304H272" />
          {range(5).map((i) => <rect key={i} x="276" y={240 + i * 12} width={i % 2 ? 18 : 26} height="4" fill="#fff" fillOpacity="0.7" />)}
          <path className="al-line al-line--soft" d="M272 420H318L328 430H346M272 412H300" />
          <Bolt x={272} y={170} /><Bolt x={272} y={392} />
        </g>
      ))}

      {/* Icon bay: static brackets, no rings */}
      <path className="al-line al-line--soft al-dash" d="M355 150H545L565 170V310L545 330H355L335 310V170Z" />
      <path className="al-line al-line--faint" d="M362 158H538L556 176V304L538 322H362L344 304V176Z" />
      <path className="al-bracket" d="M325 185V140H370M530 140H575V185M575 295V340H530M370 340H325V295" />
      <path d="M325 232l9 8-9 8zM575 232l-9 8 9 8z" fill="#fff" />
      {range(15).map((i) => <path key={i} className="al-line al-line--soft" d={`M${394 + i * 8} 143v5M${394 + i * 8} 332v5`} />)}

      {/* Tab */}
      <rect x="372" y="68" width="156" height="26" fill="#fff" />
      <LaunchText text="APP LAUNCH" x={450} y={87} unit={2.1} maxWidth={140} variant="ink" />
      <Slashes x={346} y={92} n={2} step={8} />
      <Slashes x={535} y={92} n={2} step={8} />
      <path className="al-line" d="M368 62H532" />

      {/* Progress rail */}
      <path className="al-line al-line--soft" d="M366 457H534V481L522 491H378L366 481Z" />
      <g className="al-cells">
        {range(12).map((i) => <rect key={i} x={374 + i * 13} y="468" width="9" height="14" />)}
      </g>
      <path className="al-line" d="M390 504H510M420 511H480" />
      {failed && <path className="al-bracket" d="M300 450l14 -14M600 450l-14 -14" />}
    </>
  );
}

/** Impact waves, energy pulses along the outlines and flying shards. */
function Effects() {
  return (
    <>
      {[0, 1, 2].map((i) => (
        <path key={i} className="al-shock" d={CORE} style={{ animationDelay: `${620 + i * 130}ms` }} />
      ))}
      <path className="al-pulse" d={CORE} pathLength={100} />
      <path className="al-pulse al-pulse--late" d={CORE} pathLength={100} />
      <g className="al-jaw al-jaw--left"><path className="al-pulse" d={JAW} pathLength={100} /></g>
      <g className="al-jaw al-jaw--right"><g transform={MIRROR}><path className="al-pulse" d={JAW} pathLength={100} /></g></g>
      {range(28).map((i) => {
        const angle = (i / 28) * Math.PI * 2;
        const reach = 330 + ((i * 53) % 170);
        const style = {
          '--x': `${Math.round(Math.cos(angle) * reach)}px`,
          '--y': `${Math.round(Math.sin(angle) * reach * 0.65)}px`,
          animationDelay: `${600 + ((i * 37) % 160)}ms`,
        } as React.CSSProperties;
        return <rect key={i} className="al-shard" x="446" y="278" width={6 + ((i * 7) % 18)} height={2 + (i % 3)} style={style} />;
      })}
    </>
  );
}

function shorten(name: string, max: number): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

/** Centre-screen HUD panel shown while KAIRA opens an app. */
export default function AppLaunchPopup() {
  const launch = useAppLaunch();
  const [iconFailed, setIconFailed] = useState(false);
  useEffect(() => setIconFailed(false), [launch.iconUrl]);
  if (!launch.visible) return null;

  const failed = launch.phase === 'failed';
  const name = shorten(launch.name.toUpperCase(), 18);
  const source = failed ? 'COULD NOT OPEN' : 'SOURCE · LOCAL APPS';

  return (
    <div className="app-launch" data-testid="app-launch" data-phase={launch.phase} role="status" aria-live="polite">
      <span className="al-sr">{`${launch.name}. ${source}`}</span>
      <div className="app-launch__card">
        <div className="al-floor" />
        <div className="al-rig">
          {range(DEPTH).map((i) => {
            const d = DEPTH - i;
            const shade = 75 - d * 2.8;
            const edge = d === DEPTH || d === DEPTH / 2 ? '#e6ebf0' : `rgb(${shade},${shade + 7},${shade + 15})`;
            return (
              <Svg key={d} className="al-depth" z={-d * 2.6} depth={d}>
                <Plates fill={edge} stroke={edge} />
              </Svg>
            );
          })}
          <Svg className="al-face" z={0}>
            <defs>
              <linearGradient id="al-face" x1="0" y1="0" x2="0.35" y2="1">
                <stop stopColor="#2b333c" />
                <stop offset="0.35" stopColor="#0e1115" />
                <stop offset="0.75" stopColor="#020303" />
                <stop offset="1" stopColor="#171c22" />
              </linearGradient>
              <linearGradient id="al-chrome" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="6">
                <stop stopColor="#fff" />
                <stop offset="0.5" stopColor="#e8edf2" />
                <stop offset="0.52" stopColor="#8d98a3" />
                <stop offset="1" stopColor="#f4f7fa" />
              </linearGradient>
              <pattern id="al-grid" width="12" height="12" patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="0.8" fill="#fff" fillOpacity="0.14" />
              </pattern>
              <clipPath id="al-body"><path d={CORE} /></clipPath>
            </defs>
            <Plates fill="url(#al-face)" stroke="#fff" />
            <path d={CORE} fill="url(#al-grid)" />
            <g clipPath="url(#al-body)">
              <rect className="al-sweep" x="170" y="110" width="60" height="340" />
            </g>
          </Svg>
          <Svg className="al-details" z={14}>
            <Details failed={failed} />
          </Svg>
          <Svg className="al-fx" z={20}>
            <Effects />
          </Svg>
          <div className="app-launch__icon">
            {launch.iconUrl && !iconFailed ? (
              <img src={launch.iconUrl} alt="" onError={() => setIconFailed(true)} />
            ) : (
              <span aria-hidden="true">{launch.name.slice(0, 1).toUpperCase()}</span>
            )}
          </div>
          <Svg className="al-top" z={26}>
            {canDraw(name) ? (
              <LaunchText text={name} x={450} y={387} unit={5.4} maxWidth={284} variant="title" />
            ) : (
              <text className="al-fallback" x="450" y="385">{name}</text>
            )}
            <LaunchText text={source} x={450} y={418} unit={1.9} maxWidth={300} variant="plain" />
          </Svg>
          <div className="al-beam" />
        </div>
        <div className="al-flash" />
      </div>
    </div>
  );
}
