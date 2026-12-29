import { useState } from 'react';
import type { Chat, Project } from '../types';
import { Icon } from './Icon';
import { Modal } from './Modal';

export function ProjectsModal({ projects, chats, onSave, onDelete, onOpenChat, onNewChat, onClose }: {
  projects: Project[]; chats: Chat[];
  onSave: (p: Project) => void; onDelete: (name: string) => void;
  onOpenChat: (id: string) => void; onNewChat: (name: string) => void; onClose: () => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [instructions, setInstructions] = useState('');
  const project = projects.find((p) => p.name === picked);
  const inside = chats.filter((c) => c.folder === picked).sort((a, b) => b.updatedAt - a.updatedAt);

  if (!project) {
    return (
      <Modal title="Projects" onClose={onClose}>
        <div className="fields">
          <form className="row" onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim();
            if (!n) return;
            if (!projects.some((p) => p.name === n)) onSave({ name: n, instructions: '' });
            setInstructions(projects.find((p) => p.name === n)?.instructions ?? '');
            setPicked(n);
            setName('');
          }}>
            <input dir="auto" aria-label="New project name" placeholder="New project name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn primary" disabled={!name.trim()}>Create</button>
          </form>
          {projects.length === 0 && <p className="hint">A project keeps related chats together and gives them the same instructions.</p>}
          <ul className="project-list">
            {projects.map((p) => (
              <li key={p.name}>
                <button onClick={() => { setPicked(p.name); setInstructions(p.instructions); }}>
                  <Icon name="folder" /><span dir="auto">{p.name}</span><small>{chats.filter((c) => c.folder === p.name).length} chats</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Modal>
    );
  }

  const save = () => onSave({ name: project.name, instructions: instructions.trim() });
  return (
    <Modal title={project.name} onClose={() => { save(); onClose(); }}>
      <div className="fields">
        <button className="link" onClick={() => { save(); setPicked(null); }}>‹ All projects</button>
        <label>Instructions for every chat in this project
          <textarea dir="auto" rows={4} maxLength={2000} value={instructions} placeholder="Example: explain in Moroccan Darija, with a small example." onChange={(e) => setInstructions(e.target.value)} />
        </label>
        <ul className="project-list">
          {inside.map((c) => <li key={c.id}><button onClick={() => { save(); onOpenChat(c.id); onClose(); }}><span dir="auto">{c.title}</span></button></li>)}
        </ul>
        <div className="row end">
          <button className="btn" onClick={() => { onDelete(project.name); setPicked(null); }} title="The chats are kept">Delete project</button>
          <button className="btn primary" onClick={() => { save(); onNewChat(project.name); onClose(); }}>New chat in project</button>
        </div>
      </div>
    </Modal>
  );
}
