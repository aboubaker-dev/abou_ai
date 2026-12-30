import { download, filesIn, zip } from '../lib/files';
import { answerOf } from '../lib/utils';
import type { Chat } from '../types';
import { Icon } from './Icon';

/** The right-hand panel: what this chat holds. Questions, files, pictures and sources. */
export function SidePanel({ chat, onClose, onJump }: { chat: Chat; onClose: () => void; onJump: (i: number) => void }) {
  const questions = chat.messages.filter((m) => m.role === 'user');
  const answers = chat.messages.flatMap((m) => (m.role === 'assistant' ? [answerOf(m)] : []));
  const files = filesIn(answers.map((a) => a.content));
  const pictures = [
    ...chat.messages.flatMap((m) => (m.role === 'user' ? m.attachments.filter((a) => a.kind === 'image' && a.data).map((a) => ({ src: a.data, name: a.name })) : [])),
    ...answers.flatMap((a) => [...a.content.matchAll(/\/api\/images\/[a-f0-9]+\.jpg/g)].map((m) => ({ src: m[0], name: 'elbo.jpg' }))),
  ];
  const sources = [...new Set(answers.flatMap((a) => a.meta?.sources ?? []))];
  return (
    <aside className="side-panel" aria-label="This chat">
      <header><b>This chat</b><button className="icon-btn" onClick={onClose} aria-label="Close panel" title="Close panel">✕</button></header>
      <section>
        <h3>Files <small>{files.length}</small></h3>
        {files.length === 0 && <p>Code and files from the answers show up here.</p>}
        {files.map((f) => <button key={f.name} className="row-btn" onClick={() => download(f.name.split('/').pop()!, f.body)} title={`Download ${f.name}`}><Icon name="file" /><span>{f.name}</span><Icon name="download" /></button>)}
        {files.length > 0 && <button className="btn primary" onClick={() => download('elbo-files.zip', zip(files), 'application/zip')}><Icon name="download" />Download all (.zip)</button>}
      </section>
      <section>
        <h3>Pictures <small>{pictures.length}</small></h3>
        {pictures.length === 0 && <p>Pictures you send or ask for show up here.</p>}
        <div className="pics">{pictures.map((p, i) => <a key={i} href={p.src} download={p.name}><img src={p.src} alt={p.name} /></a>)}</div>
      </section>
      <section>
        <h3>History <small>{questions.length}</small></h3>
        {questions.length === 0 && <p>Your questions show up here.</p>}
        {questions.map((m, i) => <button key={m.id} className="row-btn" onClick={() => onJump(i)}><span dir="auto">{(m.role === 'user' && m.content) || 'Attachment'}</span></button>)}
      </section>
      {sources.length > 0 && <section><h3>Sources <small>{sources.length}</small></h3>{sources.map((s) => <p key={s} dir="auto">{s}</p>)}</section>}
    </aside>
  );
}
