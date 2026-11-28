const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

export function HexGauge({ cpu }: { cpu: number }) {
  const cx = 200;
  const cy = 200;
  const hexRx = 178;
  const hexRy = 196;
  const hexPoints = Array.from({ length: 6 }, (_, i) => {
    const angle = ((-90 + i * 60) * Math.PI) / 180;
    return `${(cx + Math.cos(angle) * hexRx).toFixed(1)},${(cy + Math.sin(angle) * hexRy).toFixed(1)}`;
  }).join(' ');
  const segments = 36;
  const filled = Math.round((clamp(cpu, 0, 100) / 100) * segments);
  const ticks = 60;

  return (
    <svg viewBox="0 0 400 400" className="syscore__hex-svg" aria-hidden="true">
      <polygon points={hexPoints} className="syscore__hex-outline" />
      <g className="syscore__hex-ring">
        {Array.from({ length: segments }, (_, i) => (
          <rect
            key={i}
            x={cx - 4}
            y={cy - 170}
            width="8"
            height="26"
            className={i < filled ? 'on' : ''}
            transform={`rotate(${i * (360 / segments)} ${cx} ${cy})`}
          />
        ))}
      </g>
      <g className="syscore__hex-ticks">
        {Array.from({ length: ticks }, (_, i) => (
          <rect
            key={i}
            x={cx - 1}
            y={cy - 132}
            width="2"
            height={i % 5 === 0 ? 14 : 8}
            transform={`rotate(${i * (360 / ticks)} ${cx} ${cy})`}
          />
        ))}
      </g>
      <circle cx={cx} cy={cy} r="112" className="syscore__hex-inner-ring" />
    </svg>
  );
}

export function Donut({ percent }: { percent: number }) {
  const segments = 16;
  const filled = Math.round((clamp(percent, 0, 100) / 100) * segments);

  return (
    <svg viewBox="0 0 120 120" className="syscore__donut" aria-hidden="true">
      {Array.from({ length: segments }, (_, i) => (
        <rect
          key={i}
          x="56"
          y="8"
          width="8"
          height="18"
          className={i < filled ? 'on' : ''}
          transform={`rotate(${i * (360 / segments)} 60 60)`}
        />
      ))}
    </svg>
  );
}

function pathFor(values: number[], baseline: number, top: number): string {
  if (values.length === 0) return '';
  if (values.length === 1) return `M0 ${baseline} L520 ${baseline}`;
  const max = Math.max(...values, 0.001);
  return values
    .map((value, i) => {
      const x = (i / (values.length - 1)) * 520;
      const y = baseline - (value / max) * (baseline - top);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

export function Sparklines({ up, down }: { up: number[]; down: number[] }) {
  const upPath = pathFor(up, 70, 8);
  const downPath = pathFor(down, 150, 88);

  return (
    <svg
      viewBox="0 0 520 160"
      preserveAspectRatio="none"
      className="syscore__spark"
      aria-hidden="true"
    >
      {upPath && <path d={`${upPath} L520 70 L0 70 Z`} className="syscore__spark-area" />}
      {upPath && (
        <path
          d={upPath}
          className="syscore__spark-line syscore__spark-line--up"
          vectorEffect="non-scaling-stroke"
        />
      )}
      {downPath && (
        <path
          d={downPath}
          className="syscore__spark-line syscore__spark-line--down"
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 3, 1, 2, 1, 1, 3, 2, 1];

export function Barcode() {
  let x = 0;
  return (
    <svg viewBox="0 0 300 30" preserveAspectRatio="none" className="syscore__barcode" aria-hidden="true">
      {BARCODE_WIDTHS.map((width, i) => {
        const rect = <rect key={i} x={x} y="0" width={width} height="30" />;
        x += width + 3;
        return rect;
      })}
    </svg>
  );
}
