import '@fontsource/orbitron/500.css';
import '@fontsource/orbitron/800.css';
import '@fontsource/share-tech-mono/400.css';
import { useScreenView } from './screenView';
import './screen.css';

/** "Retina view": the capture on top, the Core below it, a card on each side. 1470x830 design grid. */

const poly = (p: number[][]) => `M${p.map((q) => q.join(' ')).join('L')}Z`;
const polar = (x: number, y: number, r: number, a: number) => [x + r * Math.cos((a * Math.PI) / 180), y + r * Math.sin((a * Math.PI) / 180)];
const arc = (a: number, b: number) => `M${polar(735, 660, 115, a)}A115 115 0 0 1 ${polar(735, 660, 115, b)}`;

function Slashes({ x, y, n }: { x: number; y: number; n: number }) {
  return <>{Array.from({ length: n }, (_, i) => <path key={i} d={`M${x + i * 7} ${y + 9}l5 -9l3 0l-5 9Z`} fill="#fff" />)}</>;
}

function Comb({ x }: { x: number }) {
  return <>{Array.from({ length: 42 }, (_, i) => <rect key={i} x={x} y={140 + i * 8} width={11} height={4} fill="#fff" opacity={i % 4 === 3 ? 0.4 : 1} />)}</>;
}

/** Chamfered, notched frame in the dashboard widget style, with its white tab. */
function Frame({ x, y, w, h, title, tab, size }: { x: number; y: number; w: number; h: number; title: string; tab: number; size: number }) {
  const c = 18;
  const outer = poly([[x + c, y], [x + w * 0.6, y], [x + w * 0.6 + 8, y + 7], [x + w - c, y + 7], [x + w, y + 7 + c], [x + w, y + h * 0.45], [x + w - 7, y + h * 0.45 + 7], [x + w - 7, y + h * 0.7], [x + w, y + h * 0.7 + 7], [x + w, y + h - c], [x + w - c, y + h], [x + w * 0.42, y + h], [x + w * 0.42 - 8, y + h - 7], [x + c, y + h - 7], [x, y + h - 7 - c], [x, y + c]]);
  const inner = poly([[x + c + 3, y + 7], [x + w - c - 3, y + 13], [x + w - 13, y + c + 9], [x + w - 13, y + h - c - 3], [x + w - c - 3, y + h - 7], [x + c + 3, y + h - 13], [x + 7, y + h - c - 10], [x + 7, y + c + 3]]);
  const tx = x + (w > 500 ? 22 : 18);
  const ty = y - (w > 500 ? 19 : 16);
  return (
    <>
      <path d={outer} stroke="#fff" strokeWidth={2.6} fill="rgba(4,4,4,0.96)" filter="url(#sv-glow)" />
      <path d={inner} stroke="#fff" strokeWidth={0.8} fill="none" opacity={0.6} />
      <rect x={x + 16} y={y + 18} width={w - 32} height={h - 34} fill="url(#sv-dots)" />
      <path d={`M${x} ${y + h - c - 46}V${y + h - c - 7}M${x + w - c} ${y + h}L${x + w} ${y + h - c}`} stroke="#fff" strokeWidth={6} fill="none" />
      <path d={`M${x + w - c - 40} ${y + h}H${x + w - c}M${x + c} ${y}h56`} stroke="#fff" strokeWidth={5} fill="none" />
      <path d={poly([[tx, ty], [tx + tab, ty], [tx + tab + 20, ty + 24], [tx, ty + 24]])} fill="#fff" />
      <text className="sv-head" x={tx + 12} y={ty + 17} fontSize={size} fill="#000" letterSpacing={3}>{title}</text>
      <Slashes x={tx + tab + 22} y={ty + 2} n={9} />
    </>
  );
}

export default function ScreenPanel() {
  const { phase, image, size, summary, app, windows, flagged } = useScreenView();
  if (phase === 'hidden') return null;
  const reading = phase === 'reading';
  const details = [
    ['APP ...........', app || '—'],
    ['WINDOWS .......', windows || '—'],
    ['FLAGGED .......', flagged || '—'],
  ];
  return (
    <div className={`sv${phase === 'closing' ? ' sv--closing' : ''}${reading ? ' sv--reading' : ''}`} role="status" aria-live="polite">
      <svg viewBox="0 0 1470 830" preserveAspectRatio="xMidYMid meet">
        <defs>
          <filter id="sv-glow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#fff" floodOpacity="0.55" /></filter>
          <linearGradient id="sv-sweep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity="0.4" /></linearGradient>
          <pattern id="sv-dots" width="11" height="11" patternUnits="userSpaceOnUse"><rect width="1" height="1" fill="#fff" opacity="0.18" /></pattern>
          <clipPath id="sv-clip"><rect x={409} y={120} width={652} height={372} /></clipPath>
        </defs>

        <g className="sv-view">
          <Frame x={385} y={85} w={700} h={440} title="SCREEN VIEW" tab={170} size={14} />
          <rect x={409} y={120} width={652} height={372} fill="#101010" />
          <image className="sv-shot" href={image} x={409} y={120} width={652} height={372} preserveAspectRatio="xMidYMid meet" />
          <g clipPath="url(#sv-clip)">
            <g className="sv-scan">
              <rect x={409} y={80} width={652} height={40} fill="url(#sv-sweep)" />
              <rect x={409} y={118} width={652} height={2} fill="#fff" />
            </g>
          </g>
          <path className="sv-reticle" d="M417 150v-22h22M1031 128h22v22M1053 462v22h-22M439 484h-22v-22" stroke="#fff" strokeWidth={3} fill="none" />
          <path d="M410 501h150" stroke="#fff" strokeWidth={10} strokeDasharray="3 2 1 1 2 3 1 2" />
          <text className="sv-head" x={1061} y={510} fontSize={10} textAnchor="end">{reading ? 'SCANNING' : `SCAN 100% · ${size}`}</text>
          <Comb x={367} />
          <Comb x={1092} />
        </g>

        <g className="sv-feed">
          <path d="M735 525v19" stroke="#fff" strokeWidth={2} />
          <path d="M715 540H755L745 558H725Z" fill="#fff" />
          <circle cx={735} cy={660} r={101} stroke="#fff" strokeWidth={1.4} fill="none" />
          <circle className="sv-ticks" cx={735} cy={660} r={109} stroke="#fff" strokeWidth={8} strokeDasharray="1 6.13" opacity={0.75} fill="none" />
          <path d={`${arc(-35, 35)}${arc(145, 215)}`} stroke="#fff" strokeWidth={3} fill="none" />
          <path d="M550 660H575L618 660M920 660H895L852 660" stroke="#fff" strokeWidth={1.8} fill="none" filter="url(#sv-glow)" />
          <circle cx={550} cy={660} r={6} stroke="#fff" strokeWidth={1.6} fill="#000" />
          <circle cx={920} cy={660} r={6} stroke="#fff" strokeWidth={1.6} fill="#000" />
          <path d="M612 660L618 654L624 660L618 666ZM846 660L852 654L858 660L852 666Z" fill="#fff" />
        </g>

        <g className="sv-left">
          <Frame x={150} y={580} w={400} h={170} title="SUMMARY" tab={130} size={12} />
          <foreignObject x={168} y={606} width={364} height={126}>
            <p className="sv-text">{reading ? 'Reading your screen…' : summary}</p>
          </foreignObject>
          <Slashes x={270} y={755} n={18} />
        </g>

        <g className="sv-right">
          <Frame x={920} y={580} w={400} h={170} title="DETAILS" tab={130} size={12} />
          {details.map(([label, value], i) => (
            <text key={label} x={942} y={626 + i * 24} fontSize={12} fill="#eee" letterSpacing={0.8}>
              {label} <tspan>{value.slice(0, 28).toUpperCase()}</tspan>
            </text>
          ))}
          <text x={942} y={698} fontSize={12} fill="#eee" letterSpacing={0.8}>SAY “READ IT” OR “CLOSE”</text>
          <Slashes x={1040} y={755} n={18} />
        </g>
      </svg>
    </div>
  );
}
