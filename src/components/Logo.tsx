/** abou.ai's mark, "the living liquid": two blobs turning behind a still letter. */
export function Logo({ mood = 'idle', size }: { mood?: 'idle' | 'thinking' | 'waiting'; size: number }) {
  return (
    <span className={`liquid ${mood}`} style={{ width: size, height: size }} aria-hidden>
      <svg viewBox="0 0 130 130">
        <circle className="liquid-ring" cx="65" cy="65" r="48" />
        <path className="blob back" d="M65 10C96 10 122 36 116 68C109 100 90 118 60 114C28 109 12 92 14 62C17 32 34 10 65 10Z" />
        <path className="blob front" d="M65 22C90 20 109 42 104 68C100 95 82 105 56 100C34 96 24 78 29 54C34 32 46 24 65 22Z" />
        <text x="65" y="85" textAnchor="middle">a</text>
      </svg>
    </span>
  );
}
