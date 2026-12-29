import { useEffect, useRef } from 'react';
import { TOPIC_LIST, TOPICS, topicName } from '../data/topics';
import type { CustomTopic, TopicId } from '../types';

/** The topic chooser under the text box. */
export function TopicMenu({ value, custom, onPick }: { value: TopicId; custom?: CustomTopic; onPick: (id: TopicId) => void }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (e: PointerEvent) => {
      if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false;
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);
  const short = value === 'custom' ? topicName(value, custom) : TOPICS[value].name.split(' &')[0];
  return (
    <details className="topic-menu" ref={menu} onKeyDown={(e) => { if (e.key === 'Escape' && menu.current?.open) { e.preventDefault(); e.stopPropagation(); menu.current.open = false; menu.current.querySelector('summary')?.focus(); } }}>
      <summary aria-label={`Topic: ${topicName(value, custom)}. Change topic`} title="Topic"><span dir="auto">{short}</span> ▾</summary>
      <div className="topic-list">
        {TOPIC_LIST.map((t) => (
          <button key={t.id} aria-pressed={t.id === value} onClick={() => { if (menu.current) menu.current.open = false; onPick(t.id); }}>
            <span><b>{t.name}</b><small>{t.tagline}</small></span>
            {t.id === value && <span aria-hidden>✓</span>}
          </button>
        ))}
      </div>
    </details>
  );
}
