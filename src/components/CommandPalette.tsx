import { useState } from 'react';
import { textOf } from '../lib/utils';
import type { Chat } from '../types';
import { Modal } from './Modal';

export interface Command { id: string; label: string; detail?: string; run: () => void }

export function CommandPalette({ chats, commands, onSelect, onClose }: {
  chats: Chat[]; commands: Command[]; onSelect: (id: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const q = query.trim().toLowerCase();

  const items: Command[] = [
    ...commands.filter((c) => c.label.toLowerCase().includes(q)),
    ...chats.flatMap((c): Command[] => {
      const hit = q ? c.messages.map(textOf).find((t) => t.toLowerCase().includes(q)) : undefined;
      if (q && !hit && !c.title.toLowerCase().includes(q)) return [];
      const at = hit ? Math.max(0, hit.toLowerCase().indexOf(q) - 30) : 0;
      return [{ id: c.id, label: c.title, detail: hit?.slice(at, at + 90), run: () => onSelect(c.id) }];
    }),
  ].slice(0, 12);

  const current = Math.min(index, items.length - 1);
  const choose = (c?: Command) => { if (c) { onClose(); c.run(); } };

  return (
    <Modal title="Search" onClose={onClose}>
      <input autoFocus className="palette-input" role="combobox" aria-expanded="true" aria-controls="palette-list"
        aria-activedescendant={items[current] ? `cmd-${items[current].id}` : undefined}
        aria-label="Search chats and commands" placeholder="Search chats and commands…" value={query}
        onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(Math.min(current + 1, items.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(Math.max(current - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); choose(items[current]); }
        }} />
      <ul id="palette-list" role="listbox" className="palette">
        {items.map((c, i) => (
          <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === current} onMouseEnter={() => setIndex(i)} onClick={() => choose(c)}>
            <b dir="auto">{c.label}</b>{c.detail && <small dir="auto">{c.detail}</small>}
          </li>
        ))}
      </ul>
      {items.length === 0 && <p className="empty">No results.</p>}
    </Modal>
  );
}
