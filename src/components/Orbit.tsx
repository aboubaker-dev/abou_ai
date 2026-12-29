/** Decorative solar system. `busy` speeds it up while an answer is being written. */
const STARS = Array.from({ length: 26 }, (_, i) => ({ x: (i * 137) % 400, y: (i * 89) % 220, r: 0.6 + (i % 3) * 0.5, d: (i % 7) * 0.45 }));
const RINGS = [
  { rx: 74, ry: 24, dur: 6, dot: 5, color: 'var(--text)' },
  { rx: 122, ry: 42, dur: 11, dot: 8, color: 'var(--accent)' },
  { rx: 172, ry: 62, dur: 18, dot: 4, color: 'var(--coral)' },
];
const ellipse = (rx: number, ry: number) => `M ${200 - rx},110 a ${rx},${ry} 0 1,0 ${rx * 2},0 a ${rx},${ry} 0 1,0 ${-rx * 2},0`;
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Orbit({ busy = false, small = false }: { busy?: boolean; small?: boolean }) {
  if (small) {
    return (
      <svg className="orbit-mini" viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="6" className="sun" />
        <circle cx="20" cy="20" r="15" className="ring" />
        <g className="spin"><circle cx="35" cy="20" r="3.5" fill="var(--text)" /></g>
      </svg>
    );
  }
  return (
    <svg className="orbit" viewBox="0 0 400 220" aria-hidden="true">
      {STARS.map((s, i) => <circle key={i} className="star" cx={s.x} cy={s.y} r={s.r} style={{ animationDelay: `${s.d}s` }} />)}
      <g transform="rotate(-12 200 110)">
        {RINGS.map((r) => <path key={r.rx} className="ring" d={ellipse(r.rx, r.ry)} />)}
        <circle className="halo" cx="200" cy="110" r="42" />
        <circle className="sun" cx="200" cy="110" r="30" />
        {RINGS.map((r, i) => (
          <circle key={r.rx} r={r.dot} fill={r.color} cx={still() ? 200 + r.rx : 0} cy={still() ? 110 : 0}>
            {!still() && <animateMotion dur={`${busy ? r.dur / 4 : r.dur}s`} begin={`-${i * 2}s`} repeatCount="indefinite" path={ellipse(r.rx, r.ry)} />}
          </circle>
        ))}
      </g>
    </svg>
  );
}
