import { useId, type ReactNode } from 'react';
import '@fontsource/orbitron/700.css';
import '@fontsource/orbitron/900.css';
import '@fontsource/share-tech-mono/400.css';
import '../hudw-tokens.css';
import './HudPanel.css';

export interface HudPanelProps {
  title: string;
  titleSide?: 'left' | 'right';
  children: ReactNode;
  className?: string;
}

const OUTER_PATH = 'M 180 90 H 1700 L 1800 190 V 900 L 1670 1030 H 200 L 70 900 V 160 Z';
const INNER_PATH = 'M 200 110 H 1680 L 1780 210 V 885 L 1655 1010 H 215 L 90 885 V 180 Z';
const TOP_SLASHES = Array.from({ length: 7 }, (_, i) => 980 + i * 38);
const BOTTOM_SLASHES = Array.from({ length: 20 }, (_, i) => 680 + i * 40);
const TAB_SEGMENTS = 3;
const VENT_COUNT = 7;

export function HudPanel({ title, titleSide = 'left', children, className = '' }: HudPanelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const dotId = `hudw-dots-${uid}`;
  const clipId = `hudw-inner-${uid}`;

  return (
    <section
      className={`hudw-panel ${className}`.trim()}
      data-testid="hudw-panel"
      data-title-side={titleSide}
    >
      <svg
        className="hudw-panel__frame"
        viewBox="0 0 1840 1136"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <pattern id={dotId} width="26" height="26" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.6" className="hudw-panel__dot" />
          </pattern>
          <clipPath id={clipId}>
            <path d={INNER_PATH} />
          </clipPath>
        </defs>

        <path d={OUTER_PATH} className="hudw-panel__body" />
        <rect
          x="0"
          y="0"
          width="1840"
          height="1136"
          fill={`url(#${dotId})`}
          clipPath={`url(#${clipId})`}
        />
        <path d={OUTER_PATH} className="hudw-panel__outer" />
        <path d={INNER_PATH} className="hudw-panel__inner" />

        <g className="hudw-panel__top-slashes">
          {TOP_SLASHES.map((x) => (
            <line key={x} x1={x} y1={60} x2={x + 26} y2={20} />
          ))}
        </g>
        <line className="hudw-panel__rule" x1="980" y1="74" x2="1220" y2="74" />
        <g className="hudw-panel__tab-segments">
          {Array.from({ length: TAB_SEGMENTS }, (_, i) => (
            <rect key={i} x={1000 + i * 40} y={82} width="30" height="6" />
          ))}
        </g>

        <g className="hudw-panel__vents">
          {Array.from({ length: VENT_COUNT }, (_, i) => (
            <rect key={i} x="1728" y={230 + i * 52} width="44" height="26" />
          ))}
        </g>

        <g className="hudw-panel__bottom-slashes">
          {BOTTOM_SLASHES.map((x) => (
            <line key={x} x1={x} y1={1080} x2={x + 22} y2={1048} />
          ))}
        </g>

        <g className="hudw-panel__rivets">
          <rect x="86" y="174" width="8" height="8" />
          <rect x="1776" y="204" width="8" height="8" />
          <rect x="86" y="880" width="8" height="8" />
          <rect x="1650" y="1004" width="8" height="8" />
        </g>
      </svg>

      <div className="hudw-panel__tab">
        <span className="hudw-panel__title">{title}</span>
      </div>
      <div className="hudw-panel__content">{children}</div>
    </section>
  );
}

export default HudPanel;