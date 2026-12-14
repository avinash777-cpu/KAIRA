// Chamfered vector lettering for the launch panel, on a 4 x 6 grid.
// '|' separates strokes. Drawn here so no font file or dependency is needed.
export const GLYPHS: Record<string, string> = {
  A: '0,6 0,1.5 1.5,0 2.5,0 4,1.5 4,6|0,3.5 4,3.5', B: '0,0 3,0 4,1 4,2 3,3 4,4 4,5 3,6 0,6 0,0|0,3 3,3',
  C: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5', D: '0,0 2.5,0 4,1.5 4,4.5 2.5,6 0,6 0,0', E: '4,0 1,0 0,1 0,5 1,6 4,6|0,3 3,3',
  F: '4,0 1,0 0,1 0,6|0,3 3,3', G: '4,1 3,0 1,0 0,1 0,5 1,6 3,6 4,5 4,3 2,3', H: '0,0 0,6|4,0 4,6|0,3 4,3',
  I: '0.5,0 3.5,0|2,0 2,6|0.5,6 3.5,6', J: '1,0 4,0 4,5 3,6 1,6 0,5 0,4', K: '0,0 0,6|4,0 4,1 2,3 4,5 4,6|0,3 2,3',
  L: '0,0 0,5 1,6 4,6', M: '0,6 0,0 2,2.5 4,0 4,6', N: '0,6 0,0 4,6 4,0', O: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0',
  P: '0,6 0,0 3,0 4,1 4,2.5 3,3.5 0,3.5', Q: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0|2.5,4.5 4,6',
  R: '0,6 0,0 3,0 4,1 4,2 3,3 0,3|2,3 4,5 4,6', S: '4,1 3,0 1,0 0,1 0,2 1,3 3,3 4,4 4,5 3,6 1,6 0,5',
  T: '0,0 4,0|2,0 2,6', U: '0,0 0,5 1,6 3,6 4,5 4,0', V: '0,0 0,3 2,6 4,3 4,0', W: '0,0 0,6 2,3.5 4,6 4,0',
  X: '0,0 0,1 4,5 4,6|4,0 4,1 0,5 0,6', Y: '0,0 0,1.5 2,3 4,1.5 4,0|2,3 2,6', Z: '0,0 4,0 4,1 0,5 0,6 4,6',
  0: '1,0 3,0 4,1 4,5 3,6 1,6 0,5 0,1 1,0|1,4.5 3,1.5', 1: '1,1 2,0 2,6|0.5,6 3.5,6', 2: '0,1 1,0 3,0 4,1 4,2 0,6 4,6',
  3: '0,0 3,0 4,1 4,2 3,3 4,4 4,5 3,6 0,6|1,3 3,3', 4: '3,6 3,0 0,4 4,4', 5: '4,0 0,0 0,3 3,3 4,4 4,5 3,6 0,6',
  6: '4,0 1,0 0,1 0,5 1,6 3,6 4,5 4,4 3,3 0,3', 7: '0,0 4,0 4,1 1.5,6', 8: '1,0 3,0 4,1 4,2 3,3 1,3 0,2 0,1 1,0|1,3 0,4 0,5 1,6 3,6 4,5 4,4 3,3',
  9: '4,3 1,3 0,2 0,1 1,0 3,0 4,1 4,5 3,6 0,6', '.': '1.7,6 2.3,6', '-': '1,3 3,3', '+': '0.5,3 3.5,3|2,1.5 2,4.5',
  '·': '1.7,3 2.3,3', '…': '0,6 0.4,6|1.8,6 2.2,6|3.6,6 4,6', ' ': '',
};

/** True when every character can be drawn with the panel lettering. */
export function canDraw(text: string): boolean {
  return Array.from(text).every((c) => Object.prototype.hasOwnProperty.call(GLYPHS, c));
}

interface Props {
  text: string;
  /** Centre of the line and its baseline. */
  x: number;
  y: number;
  /** Size of one grid unit; letters are six units tall. */
  unit: number;
  maxWidth: number;
  variant: 'title' | 'plain' | 'ink';
}

export function LaunchText({ text, x, y, unit, maxWidth, variant }: Props) {
  const chars = Array.from(text);
  const gap = variant === 'title' ? 2.6 : 2.2;
  const units = chars.length * (4 + gap) - gap;
  const u = Math.min(unit, maxWidth / units);
  const strokes = (color: string, width: number) =>
    chars.flatMap((c, i) =>
      (GLYPHS[c] || '').split('|').filter(Boolean).map((points, j) => (
        <polyline
          key={`${i}-${j}`}
          points={points}
          transform={`translate(${i * (4 + gap)} 0)`}
          fill="none"
          stroke={color}
          strokeWidth={width}
          strokeLinecap="square"
        />
      )),
    );

  return (
    <g transform={`translate(${x - (units * u) / 2} ${y - 6 * u}) scale(${u})`}>
      {variant === 'title' ? (
        <>
          {[7, 6, 5, 4, 3, 2, 1].map((d) => (
            <g key={d} transform={`translate(${(d * 0.7) / u} ${(d * 0.9) / u})`}>
              {strokes(d > 1 ? '#3d454e' : '#000', 1.35)}
            </g>
          ))}
          {strokes('url(#al-chrome)', 1.35)}
          {strokes('#07090b', 0.42)}
          {strokes('#fff', 0.1)}
          <rect x="-1" y="4.1" width={units + 2} height={1.4 / u} fill="#07090b" />
        </>
      ) : (
        strokes(variant === 'ink' ? '#000' : 'rgba(255,255,255,0.75)', variant === 'ink' ? 0.7 : 0.55)
      )}
    </g>
  );
}
