import { useState } from 'react';
import type { Chat } from '../types';
import { Icon } from './Icon';
import { Logo } from './Logo';

export function Sidebar({ email, onSignOut, onProjects, chats, activeId, open, onClose, onSelect, onNew, onPin, onDelete, onDetails, onSearch, onLibrary, onSettings }: {
  email: string; onSignOut: () => void; onProjects: () => void;
  chats: Chat[]; activeId: string; open: boolean; onClose: () => void;
  onSelect: (id: string) => void; onNew: () => void; onPin: (id: string) => void; onDelete: (c: Chat) => void;
  onDetails: (c: Chat) => void; onSearch: () => void; onLibrary: () => void; onSettings: () => void;
}) {
  const [recents, setRecents] = useState(true);
  const [filter, setFilter] = useState('');
  const [archive, setArchive] = useState(false);
  const folders = [...new Set(chats.map((c) => c.folder).filter(Boolean))].sort();
  const tags = [...new Set(chats.flatMap((c) => c.tags))].sort();
  const options = [...folders.map((f) => `folder:${f}`), ...tags.map((t) => `tag:${t}`)];
  const active = options.includes(filter) ? filter : '';

  const shown = chats
    .filter((c) => !active || (active.startsWith('folder:') ? c.folder === active.slice(7) : c.tags.includes(active.slice(4))))
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const groups: [string, Chat[]][] = [
    ['Pinned', shown.filter((c) => c.pinned && !c.archived)],
    ...folders.map((f): [string, Chat[]] => [`▸ ${f}`, shown.filter((c) => !c.pinned && !c.archived && c.folder === f)]),
    ['Recents', shown.filter((c) => !c.pinned && !c.folder && !c.archived)],
    ['Archived', shown.filter((c) => c.archived)],
  ];

  return (
    <>
      {open && <div className="scrim" onClick={onClose} />}
      <aside className={open ? 'sidebar open' : 'sidebar'} aria-label="Chat history">
        <div className="brand"><Logo size={42} />
          <button className="icon-btn close-menu" onClick={onClose} aria-label="Close menu" title="Close menu"><Icon name="panel" /></button>
        </div>
        <div className="side-nav">
          <button onClick={onNew}><Icon name="plus" />New chat</button>
          <button onClick={onSearch} title="Search chats and commands (Ctrl K)"><Icon name="search" />Search</button>
          <button onClick={onProjects}><Icon name="folder" />Projects</button>
          <button onClick={onLibrary}><Icon name="library" />Library</button>
          <button onClick={onSettings}><Icon name="settings" />Settings</button>
        </div>
        {options.length > 0 && (
          <select aria-label="Filter by project or tag" value={active} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All projects and tags</option>
            {folders.map((f) => <option key={f} value={`folder:${f}`}>Project: {f}</option>)}
            {tags.map((t) => <option key={t} value={`tag:${t}`}>Tag: {t}</option>)}
          </select>
        )}
        <nav className="history">
          {chats.length === 0 && <p className="empty">No chats yet. Your conversations will appear here.</p>}
          {chats.length > 0 && shown.length === 0 && <p className="empty">No chats match.</p>}
          {groups.filter(([, list]) => list.length).map(([name, list]) => (
            <section key={name}>
              <h3>{name === 'Recents'
                ? <button aria-expanded={recents} onClick={() => setRecents(!recents)}>Recents <span aria-hidden>{recents ? '⌄' : '›'}</span></button>
                : name === 'Archived'
                  ? <button aria-expanded={archive} onClick={() => setArchive(!archive)}>Archived <span aria-hidden>{archive ? '⌄' : '›'}</span></button>
                  : name}</h3>
              <ul hidden={(name === 'Recents' && !recents) || (name === 'Archived' && !archive)}>
                {list.map((c) => (
                  <li key={c.id} className={[c.id === activeId ? 'active' : '', c.unread ? 'unread' : ''].join(' ').trim()}>
                    <button className="title" aria-current={c.id === activeId ? 'page' : undefined} title={c.title} onClick={() => onSelect(c.id)}>
                      <span dir="auto">{c.title}</span>
                    </button>
                    <span className="item-actions">
                      <button onClick={() => onPin(c.id)} aria-label={`${c.pinned ? 'Unpin' : 'Pin'} ${c.title}`} title={c.pinned ? 'Unpin' : 'Pin'}><Icon name="star" /></button>
                      <button onClick={() => onDetails(c)} aria-label={`Rename ${c.title}`} title="Rename"><Icon name="edit" /></button>
                      <button className="danger" onClick={() => onDelete(c)} aria-label={`Delete ${c.title}`} title="Delete"><Icon name="trash" /></button>
                    </span>
                    {c.tags.length > 0 && <span className="tags">{c.tags.map((t) => <button key={t} onClick={() => setFilter(`tag:${t}`)}>#{t}</button>)}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        {email && (
          <div className="account">
            <span className="avatar" aria-hidden>{email[0].toUpperCase()}</span>
            <span className="who" title={email}>{email}</span>
            <button className="link" onClick={onSignOut}>Sign out</button>
          </div>
        )}
      </aside>
    </>
  );
}
