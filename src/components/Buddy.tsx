import { useEffect, useRef, useState } from 'react';

const clamp = (n: number) => Math.max(-1, Math.min(1, n));

/** Where the writing has got to in a box, on screen. */
function caret(box: HTMLInputElement) {
  const at = box.getBoundingClientRect(), css = getComputedStyle(box);
  const pen = document.createElement('canvas').getContext('2d')!;
  pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
  const written = Math.min(pen.measureText(box.value).width, at.width - 24);
  return { x: at.left + 12 + written, y: at.top + at.height / 2 };
}

/**
 * The living light that greets people at the door. Its eyes follow the pointer, read
 * along while a box is being filled, and close for the password.
 */
export function Buddy({ peek, sad, busy }: { peek: boolean; sad: boolean; busy: boolean }) {
  const svg = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'watch' | 'read' | 'oops' | 'hide'>('watch');

  useEffect(() => {
    let box: HTMLInputElement | null = null;
    const look = (x: number, y: number) => {
      const r = svg.current?.getBoundingClientRect();
      if (!r?.width) return;
      svg.current!.style.setProperty('--px', `${clamp((x - (r.left + r.width / 2)) / 160) * 12}px`);
      svg.current!.style.setProperty('--py', `${clamp((y - (r.top + r.height / 2)) / 160) * 10}px`);
    };
    const move = (e: PointerEvent) => { if (!box) look(e.clientX, e.clientY); };
    const read = () => { if (box) { const c = caret(box); look(c.x, c.y); } };
    // At the password: he looks, catches himself ("Oops!"), and only then covers his eyes.
    let stage: 'no' | 'looking' | 'covered' = 'no';
    let timers: number[] = [];
    const reset = () => { timers.forEach(clearTimeout); timers = []; stage = 'no'; };
    const caught = () => {
      if (stage !== 'no' || !box?.value) return;
      stage = 'looking';
      timers = [
        window.setTimeout(() => setMode('oops'), 1100),
        window.setTimeout(() => { stage = 'covered'; setMode('hide'); }, 2000),
      ];
    };
    const settle = () => {
      const el = document.activeElement as HTMLElement | null;
      // The "Show" button belongs to the password box.
      if (el?.closest('.auth .secret button')) { reset(); box = null; setMode('hide'); return; }
      if (el instanceof HTMLInputElement && el.closest('.auth') && el.type !== 'radio') {
        if (el !== box) reset();
        box = el;
        read();
        if (!el.closest('.secret')) { setMode('read'); return; }
        if (stage !== 'covered') { setMode('read'); caught(); }
        return;
      }
      reset();
      box = null;
      setMode('watch');
    };
    const typed = () => {
      read();
      if (!box?.closest('.secret')) return;
      // An emptied box starts the little scene again.
      if (!box.value) { reset(); setMode('read'); } else caught();
    };
    const later = () => setTimeout(settle, 0);
    window.addEventListener('pointermove', move);
    document.addEventListener('focusin', settle);
    document.addEventListener('focusout', later);
    document.addEventListener('input', typed);
    return () => {
      window.removeEventListener('pointermove', move);
      document.removeEventListener('focusin', settle);
      document.removeEventListener('focusout', later);
      reset();
      document.removeEventListener('input', typed);
    };
  }, []);

  const state = [mode, mode === 'hide' && peek ? 'peek' : '', sad ? 'sad' : '', busy ? 'busy' : ''].filter(Boolean).join(' ');
  return (
    <div ref={svg} className={`buddy ${state}`} role="img" aria-label="elbo">
      <i className="halo" />
      <div className="ball">
        <i className="plasma" />
        <div className="face"><i className="eye" /><i className="eye" /><i className="cheek" /><i className="cheek" /></div>
      </div>
      <b className="oops-word">oops!</b>
    </div>
  );
}
