import { useRef } from 'react';
import { HudPanel } from '../HudPanel/HudPanel';
import { createSystemCoreProvider } from './provider';
import type { SystemCoreProvider } from './types';
import { useSystemCoreData } from './useSystemCoreData';
import { useSystemCorePlacement } from './useSystemCorePlacement';
import '../hudw-tokens.css';
import './SystemCore.css';

const defaultProvider = createSystemCoreProvider();

export interface SystemCoreProps {
  provider?: SystemCoreProvider;
}

function formatUptime(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days}D ${pad(hours)}:${pad(minutes)}`;
}

function formatGB(value: number | null): string {
  return value == null ? '--' : value.toFixed(1);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function hexPoints(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = ((-90 + i * 60) * Math.PI) / 180;
    return `${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`;
  }).join(' ');
}

function ringSegments(cx: number, cy: number, radius: number, segments: number, filled: number): JSX.Element[] {
  return Array.from({ length: segments }, (_, i) => (
    <rect
      key={i}
      x={cx - 1.5}
      y={cy - radius}
      width="3"
      height="6"
      className={i < filled ? 'on' : ''}
      transform={`rotate(${i * (360 / segments)} ${cx} ${cy})`}
    />
  ));
}

function donutSegments(cx: number, cy: number, r: number, segments: number, filled: number): JSX.Element[] {
  return Array.from({ length: segments }, (_, i) => (
    <rect
      key={i}
      x={cx - 1.5}
      y={cy - r}
      width="3"
      height="5"
      className={i < filled ? 'on' : ''}
      transform={`rotate(${i * (360 / segments)} ${cx} ${cy})`}
    />
  ));
}

function sparklinePath(values: number[], x0: number, y0: number, width: number, height: number): string {
  if (values.length === 0) return `M${x0} ${y0 + height / 2} L${x0 + width} ${y0 + height / 2}`;
  if (values.length === 1) return `M${x0} ${y0 + height / 2} L${x0 + width} ${y0 + height / 2}`;
  const max = Math.max(...values, 0.001);
  return values
    .map((value, i) => {
      const x = x0 + (i / (values.length - 1)) * width;
      const y = y0 + height - clamp(value / max, 0, 1) * height;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

function barcodeBars(): JSX.Element[] {
  const widths = [1.5, 1, 2.5, 1, 1.5, 1, 1, 2.5, 1.5, 1, 1, 1.5, 2.5, 1, 1.5, 1];
  let x = 0;
  return widths.map((width, i) => {
    const rect = <rect key={i} x={x} y="0" width={width} height="6" fill="#fff" opacity={i % 2 === 0 ? 0.9 : 0.5} />;
    x += width + 1.5;
    return rect;
  });
}

export function SystemCore({ provider = defaultProvider }: SystemCoreProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const placement = useSystemCorePlacement(rootRef);
  const { snapshot, netHistory } = useSystemCoreData(provider);

  const threads = snapshot.cpuThreads ?? snapshot.perCore.length;
  const cpuVal = snapshot.cpuPercent ?? 0;
  const filledHex = Math.round(clamp(cpuVal, 0, 100) / 100 * 36);
  const memUsed = snapshot.memoryUsedGB ?? 0;
  const memTotal = snapshot.memoryTotalGB ?? 1;
  const memPct = clamp(memUsed / memTotal, 0, 1);
  const memFilled = Math.round(memPct * 16);

  const batteryPct = snapshot.batteryLevel != null ? Math.round(snapshot.batteryLevel * 100) : null;
  const batteryBars = batteryPct != null ? Math.round((batteryPct / 100) * 8) : 0;

  const upText = snapshot.netUpMBps != null ? snapshot.netUpMBps.toFixed(1) : '--';
  const downText = snapshot.netDownMBps != null ? snapshot.netDownMBps.toFixed(1) : '--';
  const upSamples = netHistory.up.length > 0 ? netHistory.up : snapshot.netUpMBps != null ? [snapshot.netUpMBps] : [];
  const downSamples = netHistory.down.length > 0 ? netHistory.down : snapshot.netDownMBps != null ? [snapshot.netDownMBps] : [];
  const diskFilled = Math.round(clamp(snapshot.diskPercent ?? 0, 0, 100) / 100 * 16);

  const upPath = sparklinePath(upSamples, 130, 290, 136, 24);
  const downPath = sparklinePath(downSamples, 130, 290, 136, 24);

  return (
    <div
      ref={rootRef}
      className="syscore"
      data-testid="system-core"
      data-widget="system-core"
      data-source={snapshot.source}
      data-width={Math.round(placement.width)}
      data-height={Math.round(placement.height)}
      data-core-clearance={
        Number.isFinite(placement.coreClearance)
          ? Math.round(placement.coreClearance * 100) / 100
          : '--'
      }
      data-meets-core-gap={placement.meetsCoreGap ? 'true' : 'false'}
      style={{
        visibility: placement.measured ? 'visible' : 'hidden',
      }}
    >
      <HudPanel title="SYSTEM CORE">
        <div className="syscore__content">
          <svg
            className="syscore__canvas"
            viewBox="0 0 300 370"
            preserveAspectRatio="xMidYMid meet"
            width="100%"
            height="100%"
            aria-hidden="true"
          >
            <defs>
              <style>{`
                .syscore__label { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; letter-spacing: 0.08em; }
                .syscore__value { font: 12px "Share Tech Mono", monospace; fill: #fff; font-variant-numeric: tabular-nums; }
                .syscore__host { font: 10px "Share Tech Mono", monospace; fill: #a8a8a8; letter-spacing: 0.06em; }
                .syscore__matrix { font: 700 12px "Orbitron", sans-serif; fill: #fff; letter-spacing: 0.12em; }
                .syscore__threads { font: 10px "Share Tech Mono", monospace; fill: #a8a8a8; letter-spacing: 0.06em; }
                .syscore__node { fill: #fff; }
                .syscore__cpu { font: 900 30px "Orbitron", sans-serif; fill: #fff; font-variant-numeric: tabular-nums; }
                .syscore__cpu-label { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; letter-spacing: 0.14em; }
                .syscore__bar-track rect { fill: #2c2c2c; rx: 0.5; }
                .syscore__bar-track rect.on { fill: #fff; }
                .syscore__bar-label { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; text-anchor: middle; }
                .syscore__card-bg { fill: #0a0a0a; stroke: rgba(255,255,255,0.18); stroke-width: 1; rx: 2; }
                .syscore__card-label { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; letter-spacing: 0.06em; }
                .syscore__card-value { font: 13px "Orbitron", sans-serif; fill: #fff; font-variant-numeric: tabular-nums; }
                .syscore__disk-value { font: 14px "Orbitron", sans-serif; fill: #fff; font-variant-numeric: tabular-nums; }
                .syscore__proc-name { font: 11px "Share Tech Mono", monospace; fill: #fff; }
                .syscore__proc-cpu { font: 11px "Share Tech Mono", monospace; fill: #fff; font-variant-numeric: tabular-nums; text-anchor: end; }
                .syscore__bullet { fill: #8d8d8d; }
                .syscore__bullet.on { fill: #fff; }
                .syscore__net-key { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; letter-spacing: 0.1em; }
                .syscore__net-val { font: 12px "Orbitron", sans-serif; fill: #fff; font-variant-numeric: tabular-nums; }
                .syscore__net-unit { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; letter-spacing: 0.08em; text-anchor: end; }
                .syscore__spark-area { fill: rgba(255,255,255,0.12); }
                .syscore__spark-line { fill: none; stroke: #fff; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
                .syscore__spark-line--up { stroke: #a8a8a8; stroke-dasharray: 3 3; }
                .syscore__ok { font: 10px "Share Tech Mono", monospace; fill: #fff; letter-spacing: 0.08em; text-anchor: middle; }
                .syscore__footer-line { stroke: rgba(255,255,255,0.2); stroke-width: 0.8; }
                .syscore__uptime-label { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; letter-spacing: 0.08em; }
                .syscore__uptime-value { font: 10px "Share Tech Mono", monospace; fill: #fff; font-variant-numeric: tabular-nums; }
                .syscore__batt-label { font: 10px "Share Tech Mono", monospace; fill: #8d8d8d; letter-spacing: 0.08em; text-anchor: end; }
                .syscore__batt-bar rect { fill: #2c2c2c; rx: 0.5; }
                .syscore__batt-bar rect.on { fill: #fff; }
                .syscore__batt-pct { font: 12px "Orbitron", sans-serif; fill: #fff; font-variant-numeric: tabular-nums; text-anchor: end; }
                .syscore__hex-outline { fill: none; stroke: rgba(255,255,255,0.3); stroke-width: 1.5; }
                .syscore__hex-ring rect { fill: #2c2c2c; }
                .syscore__hex-ring rect.on { fill: #fff; }
                .syscore__donut rect { fill: #2c2c2c; }
                .syscore__donut rect.on { fill: #fff; }
                .syscore__membar rect { fill: #2c2c2c; rx: 0.5; }
                .syscore__membar rect.on { fill: #fff; }
                .syscore__procbar rect { fill: #2c2c2c; rx: 0.5; }
                .syscore__procbar rect.on { fill: #fff; }
              `}</style>
            </defs>

            {/* Row A y 14..28 */}
            <text x="14" y="26" className="syscore__host">HOST://LOCAL</text>
            <text x="286" y="26" className="syscore__threads" textAnchor="end">{threads} THREADS</text>

            {/* Row B y 36..124 */}
            {/* Hexagon CPU: centre (54, 80), r 40 */}
            <g>
              <polygon points={hexPoints(54, 80, 40)} className="syscore__hex-outline" />
              <g className="syscore__hex-ring">
                {ringSegments(54, 80, 32, 36, filledHex)}
              </g>
              <text x="54" y="88" className="syscore__cpu" textAnchor="middle">{Math.round(cpuVal)}</text>
              <text x="54" y="104" className="syscore__cpu-label" textAnchor="middle">CPU %</text>
            </g>

            {/* Core Matrix: right (x 112..286) */}
            <text x="112" y="46" className="syscore__matrix">CORE MATRIX</text>
            {Array.from({ length: 8 }, (_, index) => {
              const value = snapshot.perCore[index] ?? 0;
              const filled = Math.round(clamp(value, 0, 100) / 100 * 8);
              const bx = 112 + index * 22;
              return (
                <g key={index} className="syscore__bar">
                  <g className="syscore__bar-track">
                    {Array.from({ length: 8 }, (_, segment) => (
                      <rect
                        key={segment}
                        x={bx}
                        y={101 - segment * 6.25}
                        width="15"
                        height="5"
                        className={segment < filled ? 'on' : ''}
                      />
                    ))}
                  </g>
                  <text x={bx + 7.5} y="120" className="syscore__bar-label">C{index}</text>
                </g>
              );
            })}

            {/* Row C y 134..190 (h 56) */}
            {/* Memory Card x 14..150 (w 136) */}
            <rect x="14" y="134" width="136" height="56" className="syscore__card-bg" />
            <text x="22" y="150" className="syscore__card-label">MEMORY</text>
            <text x="22" y="168" className="syscore__card-value">
              {formatGB(snapshot.memoryUsedGB)} / {snapshot.memoryTotalGB ?? '--'} GB
            </text>
            <g className="syscore__membar">
              {Array.from({ length: 16 }, (_, i) => (
                <rect
                  key={i}
                  x={22 + i * 7.5}
                  y="176"
                  width="6.5"
                  height="6"
                  className={i < memFilled ? 'on' : ''}
                />
              ))}
            </g>

            {/* Disk Card x 160..286 (w 126) */}
            <rect x="160" y="134" width="126" height="56" className="syscore__card-bg" />
            <text x="168" y="150" className="syscore__card-label">DISK</text>
            <text x="168" y="168" className="syscore__disk-value">
              {snapshot.diskPercent == null ? '--' : Math.round(snapshot.diskPercent)}%
            </text>
            <text x="168" y="182" className="syscore__card-label">{snapshot.diskLabel ?? 'SSD'}</text>
            <g className="syscore__donut">
              {donutSegments(266, 162, 12, 16, diskFilled)}
            </g>

            {/* Row D y 200..258 (h 58): PROCESS table across x 14..286 */}
            <text x="14" y="210" className="syscore__card-label">PROCESS</text>
            <text x="150" y="210" className="syscore__ok">OK</text>
            <text x="286" y="210" className="syscore__card-label" textAnchor="end">CPU</text>

            {snapshot.processes.slice(0, 3).map((process, i) => {
              const baseline = 226 + i * 15;
              const filledSegs = Math.min(Math.round((process.bar ?? 0) / 5 * 5), 5);
              return (
                <g key={process.name || i}>
                  <circle className={`syscore__bullet ${i === 0 ? 'on' : ''}`} cx="16" cy={baseline - 3.5} r="2" />
                  <text x="22" y={baseline} className="syscore__proc-name">{process.name}</text>
                  <g className="syscore__procbar">
                    {Array.from({ length: 5 }, (_, s) => (
                      <rect
                        key={s}
                        x={150 + s * 14}
                        y={baseline - 8}
                        width="12"
                        height="6"
                        className={s < filledSegs ? 'on' : ''}
                      />
                    ))}
                  </g>
                  <text x="286" y={baseline} className="syscore__proc-cpu">{process.cpu}</text>
                </g>
              );
            })}

            {/* Row E y 268..326 (h 58): NETWORK I/O card x 14..286 */}
            <rect x="14" y="268" width="272" height="58" className="syscore__card-bg" />
            <text x="22" y="284" className="syscore__card-label">NETWORK I/O</text>
            <text x="22" y="302" className="syscore__net-key">UP</text>
            <text x="44" y="302" className="syscore__net-val">{upText}</text>
            <text x="22" y="318" className="syscore__net-key">DN</text>
            <text x="44" y="318" className="syscore__net-val">{downText}</text>

            <g className="syscore__spark-wrap">
              {downPath && <path d={`${downPath} L266 314 L130 314 Z`} className="syscore__spark-area" />}
              {downPath && <path d={downPath} className="syscore__spark-line" />}
              {upPath && <path d={upPath} className="syscore__spark-line syscore__spark-line--up" />}
            </g>
            <text x="278" y="318" className="syscore__net-unit">MB/s</text>

            {/* Footer y 336..358 */}
            <line x1="14" y1="336" x2="286" y2="336" className="syscore__footer-line" />
            <text x="14" y="354" className="syscore__uptime-label">
              UPTIME <tspan className="syscore__uptime-value">{formatUptime(snapshot.uptimeSeconds)}</tspan>
            </text>

            {/* Barcode strip decoration near center footer */}
            <svg x="120" y="348" width="40" height="6" viewBox="0 0 40 6" preserveAspectRatio="none" aria-hidden="true">
              {barcodeBars()}
            </svg>

            {/* Battery: label + 8-block bar + 66% right aligned at x 286 */}
            <g>
              <text x="286" y="354" className="syscore__batt-pct">{batteryPct == null ? '--' : `${batteryPct}%`}</text>
              <g className="syscore__batt-bar">
                {Array.from({ length: 8 }, (_, i) => (
                  <rect
                    key={i}
                    x={206 + i * 4.5}
                    y="346"
                    width="3.5"
                    height="8"
                    className={i < batteryBars ? 'on' : ''}
                  />
                ))}
              </g>
              <text x="198" y="354" className="syscore__batt-label">BATT</text>
            </g>
          </svg>
        </div>
      </HudPanel>
    </div>
  );
}

export default SystemCore;
