import { useEffect, useId, useRef } from 'react';

/** elbo ai's mark: the name itself, whose "o" is the little golden light that watches the pointer. */
export function Logo({ mood = 'idle', size }: { mood?: 'idle' | 'thinking' | 'waiting'; size: number }) {
  const paint = useId();
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const look = (e: PointerEvent) => {
      const el = svg.current;
      const box = el?.getBoundingClientRect();
      if (!el || !box?.width) return;
      const x = e.clientX - (box.left + box.width * 0.84), y = e.clientY - (box.top + box.height / 2);
      const far = Math.hypot(x, y) || 1, reach = Math.min(1, far / 160);
      el.style.setProperty('--lx', `${(x / far) * reach * 12}px`);
      el.style.setProperty('--ly', `${(y / far) * reach * 12}px`);
    };
    window.addEventListener('pointermove', look);
    return () => window.removeEventListener('pointermove', look);
  }, []);
  return (
    <span className={`eyelogo ${mood}`} style={{ height: size }} role="img" aria-label="elbo ai">
      <svg ref={svg} viewBox="14 26 374 148">
        <defs>
          <radialGradient id={paint} cx=".34" cy=".26" r=".85">
            <stop offset="0" stopColor="#fff3b8" /><stop offset=".3" stopColor="#ffc928" /><stop offset=".72" stopColor="#d97f06" /><stop offset="1" stopColor="#6b3500" />
          </radialGradient>
        </defs>
        <path className="letter l1" d="M28 120H104A38 38 0 1 0 93 147" />
        <path className="letter l2" d="M138 40V158" />
        <path className="letter l3" d="M175 40V120" />
        <circle className="letter bowl" cx="213" cy="120" r="38" />
        <g className="orb">
          <circle cx="328" cy="115" r="56" fill={`url(#${paint})`} />
          <g className="follow">
            <g className="gaze">
              {[310, 346].map((x, i) => <rect key={x} className={`eye eye${i}`} x={x - 8} y="92" width="16" height="42" rx="8" />)}
            </g>
          </g>
        </g>
      </svg>
    </span>
  );
}
