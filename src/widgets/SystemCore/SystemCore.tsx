import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import svgRaw from './system-core.svg?raw';
import { createSystemCoreProvider } from './provider';
import type { SystemCoreProvider, SystemCoreSnapshot } from './types';
import { useSystemCoreData } from './useSystemCoreData';
import { useSvgWidget, bindText, clearSamples } from './useSvgWidget';

const defaultProvider = createSystemCoreProvider();

export interface SystemCoreProps {
  provider?: SystemCoreProvider;
}

/** Compute the viewport scale factor, clamped to [0.7, 1.15]. */
function computeScale(): number {
  const s = Math.min(window.innerWidth / 1680, window.innerHeight / 962);
  return Math.max(0.7, Math.min(1.15, s));
}

/** Format uptime seconds as "X D HH:MM". */
function formatUptime(seconds: number | null): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days}D ${pad(hours)}:${pad(minutes)}`;
}

/** Draw live CPU ring segments inside <g data-live="cpu-ring">. */
function drawCpuRing(svg: SVGSVGElement, filled: number): void {
  const live = svg.querySelector('g[data-live="cpu-ring"]');
  if (!live) return;
  const cx = 60, cy = 78, radius = 34, segments = 36;
  const ringGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  for (let i = 0; i < segments; i++) {
    const on = i < filled;
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', (cx - 1.5).toString());
    rect.setAttribute('y', (cy - radius).toString());
    rect.setAttribute('width', '3');
    rect.setAttribute('height', '6');
    rect.setAttribute('class', on ? 'ring-on' : 'ring-off');
    rect.setAttribute('transform', `rotate(${i * (360 / segments)} ${cx} ${cy})`);
    ringGroup.appendChild(rect);
  }
  live.appendChild(ringGroup);
}

/** Draw live core bars inside <g data-live="core-bars">. */
function drawCoreBars(svg: SVGSVGElement, perCore: (number | null)[]): void {
  const live = svg.querySelector('g[data-live="core-bars"]');
  if (!live) return;
  const segmentCount = 8;
  const barWidth = 26;
  const gapX = 34;
  const startX = 148;
  const baseY = 52;
  const segmentHeight = 6;
  const segmentGap = 8;

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const n = perCore.length;
  for (let i = 0; i < n; i++) {
    const value = perCore[i] ?? 0;
    const filled = Math.round((value / 100) * segmentCount);
    const bx = startX + i * gapX;

    const barGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    barGroup.setAttribute('transform', `translate(${bx}, ${baseY})`);
    for (let s = 0; s < segmentCount; s++) {
      const on = s < filled;
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', '0');
      rect.setAttribute('y', (s * segmentGap).toString());
      rect.setAttribute('width', barWidth.toString());
      rect.setAttribute('height', segmentHeight.toString());
      rect.setAttribute('class', on ? 'bar-on' : 'bar-off');
      barGroup.appendChild(rect);
    }
    group.appendChild(barGroup);

    // Label below bar
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.setAttribute('x', (bx + barWidth / 2).toString());
    label.setAttribute('y', '122');
    label.setAttribute('class', 't-bind dim');
    label.setAttribute('font-size', '10');
    label.setAttribute('text-anchor', 'middle');
    label.textContent = `C${i}`;
    group.appendChild(label);
  }
  live.appendChild(group);
}

/** Draw live memory bar inside <g data-live="memory-bar">. */
function drawMemoryBar(svg: SVGSVGElement, usedGB: number | null, totalGB: number | null): void {
  const live = svg.querySelector('g[data-live="memory-bar"]');
  if (!live) return;
  const total = totalGB ?? 1;
  const used = usedGB ?? 0;
  const pct = Math.max(0, Math.min(1, used / total));
  const filled = Math.round(pct * 16);

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('transform', 'translate(18, 174)');
  const barWidth = 7;
  const barHeight = 6;
  const barGap = 2;
  for (let i = 0; i < 16; i++) {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', (i * (barWidth + barGap)).toString());
    rect.setAttribute('y', '0');
    rect.setAttribute('width', barWidth.toString());
    rect.setAttribute('height', barHeight.toString());
    rect.setAttribute('class', i < filled ? 'bar-on' : 'bar-off');
    group.appendChild(rect);
  }
  live.appendChild(group);
}

/** Draw live disk ring inside <g data-live="disk-ring">. */
function drawDiskRing(svg: SVGSVGElement, percent: number | null): void {
  const live = svg.querySelector('g[data-live="disk-ring"]');
  if (!live) return;
  const filled = percent == null ? 0 : Math.round((clamp(percent, 0, 100) / 100) * 16);

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('transform', 'translate(244, 162)');
  const segments = 16;
  const radius = 12;
  const rectWidth = 3;
  const rectHeight = 5;
  for (let i = 0; i < segments; i++) {
    const on = i < filled;
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', (0 - rectWidth / 2).toString());
    rect.setAttribute('y', (-radius).toString());
    rect.setAttribute('width', rectWidth.toString());
    rect.setAttribute('height', rectHeight.toString());
    rect.setAttribute('class', on ? 'ring-on' : 'ring-off');
    rect.setAttribute('transform', `rotate(${i * (360 / segments)} 0 0)`);
    group.appendChild(rect);
  }
  live.appendChild(group);
}

/** Draw live process bars inside <g data-live="process-bars">. */
function drawProcessBars(svg: SVGSVGElement, processes: { name: string; cpu: number; bar: number }[]): void {
  const live = svg.querySelector('g[data-live="process-bars"]');
  if (!live) return;

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  const top3 = processes.slice(0, 3);
  const rowHeight = 12;
  const baseY = 170;

  for (let i = 0; i < top3.length; i++) {
    const proc = top3[i];
    const filled = Math.min(Math.round((proc.bar / 5) * 5), 5);
    const ry = baseY + i * rowHeight;

    // Bullet
    const bullet = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    bullet.setAttribute('cx', '286');
    bullet.setAttribute('cy', ry.toString());
    bullet.setAttribute('r', '2');
    bullet.setAttribute('fill', i === 0 ? '#fff' : '#8d8d8d');
    group.appendChild(bullet);

    // Name
    const nameText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    nameText.setAttribute('x', '294');
    nameText.setAttribute('y', (ry + 8).toString());
    nameText.setAttribute('class', 't-bind');
    nameText.setAttribute('font-size', '11');
    nameText.textContent = proc.name;
    group.appendChild(nameText);

    // Bar
    const barGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    barGroup.setAttribute('transform', `translate(360, ${ry - 4})`);
    const barWidth = 12;
    const barHeight = 6;
    const barGap = 2;
    for (let s = 0; s < 5; s++) {
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', (s * (barWidth + barGap)).toString());
      rect.setAttribute('y', '0');
      rect.setAttribute('width', barWidth.toString());
      rect.setAttribute('height', barHeight.toString());
      rect.setAttribute('class', s < filled ? 'proc-bar-on' : 'proc-bar-off');
      barGroup.appendChild(rect);
    }
    group.appendChild(barGroup);

    // CPU value
    const cpuText = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    cpuText.setAttribute('x', '430');
    cpuText.setAttribute('y', (ry + 8).toString());
    cpuText.setAttribute('class', 't-bind');
    cpuText.setAttribute('font-size', '11');
    cpuText.setAttribute('text-anchor', 'end');
    cpuText.textContent = Math.round(proc.cpu).toString();
    group.appendChild(cpuText);
  }
  live.appendChild(group);
}

/** Draw live network sparkline inside <g data-live="net-graph">. */
function drawNetGraph(svg: SVGSVGElement, upSamples: number[], downSamples: number[]): void {
  const live = svg.querySelector('g[data-live="net-graph"]');
  if (!live) return;

  const x0 = 244, x1 = 380, y0 = 176, y1 = 210;
  const width = x1 - x0;
  const height = y1 - y0;

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');

  // Area fill (down)
  const downPath = sparklinePath(downSamples, x0, y0, width, height);
  if (downPath) {
    const area = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    area.setAttribute('d', `${downPath} L${x1} ${y1} L${x0} ${y1} Z`);
    area.setAttribute('class', 'spark-area');
    group.appendChild(area);
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', downPath);
    line.setAttribute('class', 'spark-down');
    group.appendChild(line);
  }

  // Upload line (dashed)
  const upPath = sparklinePath(upSamples, x0, y0, width, height);
  if (upPath) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('d', upPath);
    line.setAttribute('class', 'spark-up');
    group.appendChild(line);
  }

  live.appendChild(group);
}

function sparklinePath(values: number[], x0: number, y0: number, width: number, height: number): string {
  if (values.length === 0) return `M${x0} ${y0 + height / 2} L${x0 + width} ${y0 + height / 2}`;
  if (values.length === 1) return `M${x0} ${y0 + height / 2} L${x0 + width} ${y0 + height / 2}`;
  const max = Math.max(...values, 0.001);
  return values
    .map((value, i) => {
      const x = x0 + (i / (values.length - 1)) * width;
      const y = y0 + height - Math.max(0, Math.min(1, value / max)) * height;
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

/** Draw live battery bar inside <g data-live="batt-bar">. */
function drawBatteryBar(svg: SVGSVGElement, percent: number | null): void {
  const live = svg.querySelector('g[data-live="batt-bar"]');
  if (!live) return;
  const filled = percent == null ? 0 : Math.round((clamp(percent, 0, 100) / 100) * 8);

  const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  group.setAttribute('transform', 'translate(330, 240)');
  const barWidth = 7;
  const barHeight = 8;
  const barGap = 2;
  for (let i = 0; i < 8; i++) {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', (i * (barWidth + barGap)).toString());
    rect.setAttribute('y', '0');
    rect.setAttribute('width', barWidth.toString());
    rect.setAttribute('height', barHeight.toString());
    rect.setAttribute('class', i < filled ? 'bar-on' : 'bar-off');
    group.appendChild(rect);
  }
  live.appendChild(group);
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function SystemCore({ provider = defaultProvider }: SystemCoreProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const weatherRef = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const [weatherBottom, setWeatherBottom] = useState(0);
  const [s, setS] = useState(computeScale);

  const { snapshot, netHistory } = useSystemCoreData(provider, { intervalMs: 1500, history: 60 });

  // Recompute scale on resize
  useEffect(() => {
    const onResize = () => setS(computeScale());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Measure Weather's real bottom edge
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      const el = document.querySelector('[data-widget="weather"]');
      if (el instanceof HTMLElement) {
        setWeatherBottom(el.getBoundingClientRect().bottom);
      }
    });
    const weatherEl = document.querySelector('[data-widget="weather"]');
    if (weatherEl instanceof HTMLElement) {
      setWeatherBottom(weatherEl.getBoundingClientRect().bottom);
      ro.observe(weatherEl);
    }
    return () => ro.disconnect();
  }, []);

  // Insert SVG and bind text
  const boundSvg = useSvgWidget(svgRaw, {
    host: snapshot.host ?? 'HOST://LOCAL',
    'thread-count': `${snapshot.cpuThreads ?? snapshot.perCore.length} THREADS`,
    'cpu-total': Math.round(snapshot.cpuPercent ?? 0).toString(),
    'core-label-0': 'C0',
    'core-label-1': 'C1',
    'core-label-2': 'C2',
    'core-label-3': 'C3',
    'core-label-4': 'C4',
    'core-label-5': 'C5',
    'core-label-6': 'C6',
    'core-label-7': 'C7',
    'memory-used-total': `${(snapshot.memoryUsedGB ?? 0).toFixed(1)} / ${(snapshot.memoryTotalGB ?? 0).toFixed(1)} GB`,
    'disk-percent': snapshot.diskPercent == null ? '--' : Math.round(snapshot.diskPercent).toString() + '%',
    'disk-type': snapshot.diskLabel ?? 'SSD',
    'net-up': snapshot.netUpMBps != null ? snapshot.netUpMBps.toFixed(1) : '--',
    'net-down': snapshot.netDownMBps != null ? snapshot.netDownMBps.toFixed(1) : '--',
    'net-unit': 'MB/s',
    uptime: `UPTIME ${formatUptime(snapshot.uptimeSeconds)}`,
    'battery-percent': snapshot.batteryLevel == null ? '--' : Math.round(snapshot.batteryLevel * 100).toString() + '%',
    'health-status': (snapshot.cpuPercent != null && snapshot.cpuPercent > 90) ||
      (snapshot.memoryUsedGB != null && snapshot.memoryTotalGB != null &&
        snapshot.memoryUsedGB / snapshot.memoryTotalGB > 0.9)
      ? 'HIGH' : 'OK',
  }, containerRef);

  useEffect(() => {
    setSvg(boundSvg);
  }, [boundSvg]);

  // Draw live graphics after SVG is inserted and samples cleared
  useEffect(() => {
    if (!svg || !containerRef.current) return;

    // Clear all [data-sample] elements
    clearSamples(svg);

    // Draw live versions
    const cpuVal = snapshot.cpuPercent ?? 0;
    const filledHex = Math.round(clamp(cpuVal, 0, 100) / 100 * 36);
    drawCpuRing(svg, filledHex);

    drawCoreBars(svg, snapshot.perCore);

    drawMemoryBar(svg, snapshot.memoryUsedGB, snapshot.memoryTotalGB);

    drawDiskRing(svg, snapshot.diskPercent);

    const topProcs = snapshot.processes.slice(0, 3).map((p) => ({
      name: p.name,
      cpu: p.cpu,
      bar: p.bar,
    }));
    drawProcessBars(svg, topProcs);

    drawNetGraph(svg, netHistory.up, netHistory.down);

    drawBatteryBar(svg, snapshot.batteryLevel);
  }, [svg, snapshot, netHistory]);

  // Container width = 330*s, height derived from aspect-ratio
  const widgetWidth = 330 * s;
  // Top = weather bottom + gap (4*s), but if weather not yet measured, start below topbar
  const topbarHeight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--topbar-height')) || 44;
  const widgetTop = weatherBottom > 0 ? weatherBottom + 4 * s : topbarHeight + 4 + 330 * s * (372 / 600) + 4 * s;

  return (
    <div
      ref={containerRef}
      className="syscore"
      data-widget="system-core"
      style={{
        position: 'fixed',
        left: '4px',
        top: `${widgetTop}px`,
        width: `${widgetWidth}px`,
        aspectRatio: '440 / 264',
        visibility: svg ? 'visible' : 'hidden',
        pointerEvents: 'none',
        userSelect: 'none',
        zIndex: 9,
      }}
    />
  );
}

export default SystemCore;
