import { TOPICS } from '../data/topics';
import type { TopicId } from '../types';
import { Orbit } from './Orbit';

const CARDS: { id: TopicId; label: string }[] = [
  { id: 'study', label: 'Study & Code' },
  { id: 'travel', label: 'Travel' },
  { id: 'career', label: 'Career' },
  { id: 'finance', label: 'Finance' },
  { id: 'custom', label: 'Custom' },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Good evening' : h < 12 ? 'Good morning' : 'Good afternoon';
};

/** Small drawing on each topic card. Decorative only. */
function Art({ id }: { id: TopicId }) {
  if (id === 'study') return <div className="paper code-art"><i /><i /><i /><i /><b>{'</>'}</b></div>;
  if (id === 'travel') return <div className="paper map-art"><svg viewBox="0 0 100 80"><path d="M8 66C30 20 50 74 66 40S88 24 92 14" /><circle cx="8" cy="66" r="4" /><circle cx="92" cy="14" r="6" /></svg></div>;
  if (id === 'career') return <div className="paper cv-art"><em /><i /><i /><i /></div>;
  if (id === 'finance') return <div className="paper chart-art"><svg viewBox="0 0 100 80"><path className="area" d="M6 64L24 44 38 54 56 26 70 38 94 12V74H6z" /><path d="M6 64L24 44 38 54 56 26 70 38 94 12" /></svg></div>;
  return <div className="paper ring-art">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ rotate: `${i * 30}deg` }} />)}</div>;
}

export function Welcome({ topic, typing, onTopic, onAsk }: {
  topic: TopicId; typing: boolean; onTopic: (id: TopicId) => void; onAsk: (text: string) => void;
}) {
  const words = `${greeting()}, welcome to`.split(' ');
  return (
    <section className="welcome">
      <div className="sky" aria-hidden><span /><span /></div>
      <div className="hero">
        <Orbit busy={typing} />
        <h1 aria-label={`${words.join(' ')} abou.ai`}>
          {words.map((w, i) => <span aria-hidden key={w} style={{ animationDelay: `${0.35 + i * 0.12}s` }}>{w} </span>)}
          <em aria-hidden style={{ animationDelay: `${0.35 + words.length * 0.12}s` }}>abou.ai</em>
        </h1>
        <p>{TOPICS[topic].tagline}</p>
      </div>
      <div className="cards" role="group" aria-label="Topic for this chat">
        {CARDS.map((c, i) => (
          <button key={c.id} aria-pressed={topic === c.id} onClick={() => onTopic(c.id)} style={{ animationDelay: `${0.8 + i * 0.08}s` }}>
            <span className="art" aria-hidden><Art id={c.id} /></span>
            <span className="label">{c.label}</span>
          </button>
        ))}
      </div>
      <div className="suggest">{TOPICS[topic].starters.map((s) => <button key={s} dir="auto" onClick={() => onAsk(s)}>{s} <i aria-hidden>↗</i></button>)}</div>
    </section>
  );
}
