import { useState } from 'react';
import { TOPICS } from '../data/topics';
import type { SavedPrompt, TopicId } from '../types';
import { uid } from '../lib/utils';
import { Modal } from './Modal';

export function PromptLibrary({ topic, saved, seed, onSaved, onUse, onClose }: {
  topic: TopicId; saved: SavedPrompt[]; seed: string;
  onSaved: (p: SavedPrompt[]) => void; onUse: (body: string) => void; onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState(seed);
  const [editing, setEditing] = useState<string | null>(null);
  const mine = saved.filter((p) => p.topic === topic);

  function save() {
    const item = { id: editing ?? uid(), title: title.trim() || body.trim().slice(0, 40), body: body.trim(), topic };
    onSaved(editing ? saved.map((p) => (p.id === editing ? item : p)) : [item, ...saved]);
    setTitle(''); setBody(''); setEditing(null);
  }

  return (
    <Modal title={`Prompt library · ${TOPICS[topic].name}`} onClose={onClose} wide>
      <h3>Built-in templates</h3>
      <ul className="prompts">
        {TOPICS[topic].templates.map((t) => (
          <li key={t.title}><button onClick={() => onUse(t.body)}><b>{t.title}</b><small>{t.body}</small></button></li>
        ))}
      </ul>
      <h3>My prompts</h3>
      {mine.length === 0 && <p className="empty">Nothing saved for this topic yet.</p>}
      <ul className="prompts">
        {mine.map((p) => (
          <li key={p.id}>
            <button onClick={() => onUse(p.body)}><b>{p.title}</b><small>{p.body}</small></button>
            <button className="icon-btn" aria-label={`Edit ${p.title}`} onClick={() => { setEditing(p.id); setTitle(p.title); setBody(p.body); }}>✎</button>
            <button className="icon-btn" aria-label={`Delete ${p.title}`} onClick={() => { onSaved(saved.filter((x) => x.id !== p.id)); if (editing === p.id) { setEditing(null); setTitle(''); setBody(''); } }}>🗑</button>
          </li>
        ))}
      </ul>
      <div className="fields">
        <h3>{editing ? 'Edit prompt' : 'New prompt'}</h3>
        <label>Title<input dir="auto" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Prompt<textarea dir="auto" rows={4} value={body} onChange={(e) => setBody(e.target.value)} /></label>
        <div className="row end"><button className="btn primary" disabled={!body.trim()} onClick={save}>{editing ? 'Update' : 'Save prompt'}</button></div>
      </div>
    </Modal>
  );
}
