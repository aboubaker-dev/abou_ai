import { useEffect, useState } from 'react';
import { download, fileName, toJSON, toMarkdown } from '../lib/export';
import { createSnapshotLink } from '../lib/snapshot';
import { SANDBOX } from '../lib/env';
import { copyText } from '../lib/utils';
import type { Chat } from '../types';
import { Modal } from './Modal';

export function DetailsModal({ chat, folders, onSave, onClose }: {
  chat: Chat; folders: string[]; onSave: (v: Pick<Chat, 'title' | 'folder' | 'tags'>) => void; onClose: () => void;
}) {
  const [title, setTitle] = useState(chat.title);
  const [folder, setFolder] = useState(chat.folder);
  const [tags, setTags] = useState(chat.tags.join(', '));
  return (
    <Modal title="Chat details" onClose={onClose}>
      <form className="fields" onSubmit={(e) => {
        e.preventDefault();
        onSave({
          title: title.trim() || chat.title,
          folder: folder.trim(),
          tags: [...new Set(tags.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean))].slice(0, 8),
        });
        onClose();
      }}>
        <label>Name<input autoFocus dir="auto" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /></label>
        <label>Project<input dir="auto" list="folders" value={folder} maxLength={40} placeholder="None" onChange={(e) => setFolder(e.target.value)} /></label>
        <datalist id="folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
        <label>Tags (comma separated)<input dir="auto" value={tags} onChange={(e) => setTags(e.target.value)} /></label>
        <div className="row end"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">Save</button></div>
      </form>
    </Modal>
  );
}

export function ExportModal({ chat, onClose, notify }: { chat: Chat; onClose: () => void; notify: (m: string) => void }) {
  const [link, setLink] = useState('');
  useEffect(() => setLink(''), [chat.id]);
  const copy = async (text: string, what: string) => notify((await copyText(text)) ? `${what} copied.` : 'Copy failed. Select the text and copy it manually.');

  return (
    <Modal title="Export & share" onClose={onClose}>
      <div className="fields">
        {SANDBOX ? (
          <>
            <p className="hint">This preview blocks downloads and printing, so copy instead. The local project can download files, print and create share links.</p>
            <button className="btn" onClick={() => copy(toMarkdown(chat), 'Markdown')}>Copy as Markdown</button>
            <button className="btn" onClick={() => copy(toJSON(chat), 'JSON')}>Copy as JSON</button>
          </>
        ) : (
          <>
            <button className="btn" onClick={() => download(fileName(chat, 'md'), toMarkdown(chat), 'text/markdown')}>Download Markdown</button>
            <button className="btn" onClick={() => download(fileName(chat, 'json'), toJSON(chat), 'application/json')}>Download JSON</button>
            <button className="btn" onClick={() => { onClose(); setTimeout(() => window.print(), 100); }}>Print / Save as PDF</button>
            <h3>Read-only snapshot link</h3>
            <p className="hint">There is no server: the chat text is packed into the link itself. Anyone with the link can read it, and it opens only where this app is hosted. Attached files are not included.</p>
            <button className="btn primary" onClick={async () => {
              try {
                const url = await createSnapshotLink(chat);
                setLink(url);
                await copy(url, 'Link');
              } catch { notify('This browser cannot create snapshot links.'); }
            }}>Create link</button>
            {link && <><input readOnly aria-label="Snapshot link" value={link} onFocus={(e) => e.target.select()} />{link.length > 8000 && <p className="hint">This link is very long; some apps may cut it off.</p>}</>}
          </>
        )}
      </div>
    </Modal>
  );
}
