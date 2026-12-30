import { tab } from '../lib/tab';
import { Logo } from './Logo';
import { useEffect, useRef, useState } from 'react';
import { TOPICS } from '../data/topics';
import type { TopicId } from '../types';
import { Ring } from './Ring';

const CARDS: { id: TopicId; label: string }[] = [
  { id: 'study', label: 'Study & Code' },
  { id: 'travel', label: 'Travel' },
  { id: 'career', label: 'Career' },
  { id: 'finance', label: 'Finance' },
  { id: 'custom', label: 'Custom' },
];

const CAN = ['writes clean, reliable code', 'turns ideas into products', 'answers hard questions clearly', 'designs beautiful screens', 'helps you build your own AI'];

/** What circles around the eyes; a tap puts the start of the request in the box. */
const ORBIT: [string, string][] = [
  ['</> Code', 'Write the code for '],
  ['✦ Design', 'Design a screen for '],
  ['❖ Picture', 'Create a picture of '],
  ['✎ Write', 'Write a professional '],
  ['⚡ Ideas', 'Give me creative ideas for '],
  ['◎ Learn', 'Explain to me, with an example, '],
];

function Orbit({ onPick }: { onPick: (start: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const chips = Array.from(box.current!.querySelectorAll<HTMLButtonElement>('.sat'));
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, turn = 0, last = 0;
    const move = (now: number) => {
      // It slows to a stop under the pointer, so a chip is easy to tap.
      if (!box.current!.matches(':hover')) turn += Math.min(now - last, 50) * 0.00022;
      last = now;
      const rx = Math.min(box.current!.clientWidth / 2 - 48, 250), ry = box.current!.clientHeight / 2 - 18;
      chips.forEach((c, i) => {
        const a = turn + (i / chips.length) * Math.PI * 2, depth = (Math.sin(a) + 1) / 2;
        c.style.transform = `translate(-50%,-50%) translate(${Math.cos(a) * rx}px,${Math.sin(a) * ry}px) scale(${0.8 + depth * 0.28})`;
        c.style.opacity = String(0.45 + depth * 0.55);
        c.style.zIndex = depth > 0.5 ? '3' : '1';
      });
      if (!still) raf = requestAnimationFrame(move);
    };
    raf = requestAnimationFrame(move);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div className="orbit-hero" ref={box}>
      <span className="track" aria-hidden="true" />
      <span className="core" aria-hidden="true"><Logo size={78} /></span>
      {ORBIT.map(([label, start]) => <button key={label} className="sat" onClick={() => onPick(start)}>{label}</button>)}
    </div>
  );
}

/** One line that types itself, rubs itself out and types the next. */
function Typed() {
  const [text, setText] = useState('');
  useEffect(() => {
    let word = 0, n = 0, back = false, t = 0;
    const step = () => {
      n += back ? -1 : 1;
      setText(CAN[word].slice(0, n));
      let wait = back ? 22 : 48;
      if (!back && n === CAN[word].length) { back = true; wait = 2000; }
      else if (back && n === 0) { back = false; word = (word + 1) % CAN.length; wait = 280; }
      t = window.setTimeout(step, wait);
    };
    t = window.setTimeout(step, 500);
    return () => clearTimeout(t);
  }, []);
  return <p className="typed"><span>elbo</span> {text}<i aria-hidden="true" /></p>;
}

// The ring spins only when the app is opened (not on a refresh), then makes way for the greeting.

export function Welcome({ onPick }: { onPick: (start: string) => void }) {
  const [spinning, setSpinning] = useState(() => !tab.get('greeted'));
  useEffect(() => {
    const done = setTimeout(() => { tab.set('greeted', 'yes'); setSpinning(false); }, tab.get('greeted') ? 0 : 2600);
    return () => clearTimeout(done);
  }, []);
  return (
    <section className={spinning ? 'hello intro' : 'hello'}>
      {/* the sparks write in this place, and the orbit steps aside for them */}
      <div className="dust-stage">{spinning ? <Ring /> : <Orbit onPick={onPick} />}</div>
      <div className="words">
        {!spinning && (
          <>
            <h1 aria-label="Welcome to elbo ai">{['Welcome', 'to', 'elbo', 'ai'].map((w, i) => <b key={w} aria-hidden="true" style={{ animationDelay: `${i * 0.12}s` }}>{w}</b>)}</h1>
            <Typed />
          </>
        )}
      </div>
    </section>
  );
}

export function WelcomeChips({ topic, onTopic, onAsk }: { topic: TopicId; onTopic: (id: TopicId) => void; onAsk: (text: string) => void }) {
  return (
    <div className="chips-row">
      <div role="group" aria-label="Topic for this chat">
        {CARDS.map((c) => <button key={c.id} className="topic-chip" aria-pressed={topic === c.id} onClick={() => onTopic(c.id)}>{c.label}</button>)}
      </div>
      <div>{TOPICS[topic].starters.slice(0, 3).map((q) => <button key={q} dir="auto" onClick={() => onAsk(q)}>{q}</button>)}</div>
    </div>
  );
}
