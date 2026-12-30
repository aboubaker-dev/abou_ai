import { useId } from 'react';

/** elbo's welcome ring: blue strokes chasing each other round an open centre. */
const ARCS = [
  { r: 80, w: 16, dash: '330 173', cls: 'a' },
  { r: 58, w: 11, dash: '150 214', cls: 'b' },
  { r: 39, w: 7, dash: '70 175', cls: 'c' },
];

export function Ring() {
  const paint = useId();
  return (
    <svg className="bluering" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id={paint} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--c1)' }} /><stop offset=".55" style={{ stopColor: 'var(--c2)' }} /><stop offset="1" style={{ stopColor: 'var(--c3)' }} />
        </linearGradient>
      </defs>
      {ARCS.map((a) => (
        <g key={a.cls} className={`ring-${a.cls}`}>
          <circle cx="100" cy="100" r={a.r} fill="none" stroke={`url(#${paint})`} strokeWidth={a.w} strokeLinecap="round" strokeDasharray={a.dash} />
        </g>
      ))}
    </svg>
  );
}
