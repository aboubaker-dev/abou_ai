import { useEffect, useState } from 'react';
import { TOPICS } from '../data/topics';
import { readSnapshot, type Snapshot } from '../lib/snapshot';
import { Markdown } from './LazyMarkdown';

export function SnapshotView({ hash, onExit }: { hash: string; onExit: () => void }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { readSnapshot(hash).then(setSnap, () => setFailed(true)); }, [hash]);
  return (
    <main className="snapshot">
      <header><span className="badge">Read-only snapshot</span><button className="btn" onClick={onExit}>Open elbo</button></header>
      {failed && <p className="error" role="alert">This link is damaged or incomplete.</p>}
      {!failed && !snap && <div className="skeleton"><i /><i /><i /></div>}
      {snap && (
        <>
          <h1 dir="auto">{snap.title}</h1>
          <p className="hint">Anyone can edit and re-create a link like this, so do not treat it as proof of what an AI said.</p>
          {TOPICS[snap.topic]?.disclaimer && <p className="banner">{TOPICS[snap.topic].disclaimer}</p>}
          {snap.turns.map((t, i) => t.role === 'user'
            ? <article key={i} className="msg user"><div className="bubble" dir="auto">{t.text}</div></article>
            : <article key={i} className="msg assistant">{t.demo && <span className="badge">Demo sample</span>}<Markdown text={t.text} /></article>)}
        </>
      )}
    </main>
  );
}
