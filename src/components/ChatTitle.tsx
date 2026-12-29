import { useState } from 'react';

/** The open chat's name at the top. A click turns it into a box to rename it: Enter keeps, Escape cancels. */
export function ChatTitle({ title, onRename }: { title: string; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft === null) {
    return <button className="chat-title" dir="auto" title="Rename" onClick={() => setDraft(title)}>{title}</button>;
  }
  const keep = () => {
    const name = draft.trim();
    if (name && name !== title) onRename(name);
    setDraft(null);
  };
  return (
    <input className="chat-title" dir="auto" aria-label="Chat name" autoFocus value={draft} maxLength={120}
      style={{ width: `${Math.min(30, Math.max(8, draft.length + 2))}ch` }}
      onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)} onBlur={keep}
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); keep(); }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(null); }
      }} />
  );
}
