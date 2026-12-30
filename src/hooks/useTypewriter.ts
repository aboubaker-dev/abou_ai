import { useEffect, useRef, useState } from 'react';

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Writes a new answer out letter by letter. Answers already on screen are shown whole. */
export function useTypewriter(text: string, streaming: boolean, stopped: boolean) {
  const live = useRef(streaming);
  if (streaming) live.current = true;
  // Half-written picture markup would show as symbols, so pictures appear at once.
  const whole = !live.current || stopped || text.startsWith('![') || still();
  const [count, setCount] = useState(0);
  const length = text.length;

  useEffect(() => {
    if (whole) return;
    if (count > length) { setCount(0); return; } // a new version started
    if (count === length) { if (!streaming) live.current = false; return; }
    // The further behind, the faster, so a long answer never drags.
    const t = setTimeout(() => setCount((c) => c + Math.max(1, Math.ceil((length - c) / 30))), 16);
    return () => clearTimeout(t);
  }, [count, length, streaming, whole]);

  return { shown: whole ? text : text.slice(0, count), typing: !whole && count < length };
}
