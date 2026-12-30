import { previews } from '../lib/previews';
import { useState } from 'react';
import { answerOf, copyText, formatBytes } from '../lib/utils';
import type { AssistantMessage, Attachment, Modifier, UserMessage } from '../types';
import { Icon } from './Icon';
import { Lightbox } from './Lightbox';
import { Markdown } from './LazyMarkdown';
import { Thinking } from './Thinking';
import { useTypewriter } from '../hooks/useTypewriter';

export function AttachmentChip({ a, onRemove }: { a: Attachment; onRemove?: () => void }) {
  const video = a.kind === 'video' ? previews.get(a.id) : undefined;
  const [open, setOpen] = useState(false);
  // Pictures and videos show themselves as a square; other files keep their name and size.
  if ((a.kind === 'image' && a.data) || video) {
    return (
      <span className="tile" title={`${a.name} · ${formatBytes(a.size)}`}>
        {video ? <><video src={`${video}#t=0.1`} muted playsInline preload="metadata" aria-label={a.name} /><em aria-hidden="true">▶</em></> : <button type="button" className="see" onClick={() => setOpen(true)} aria-label={`View ${a.name}`}><img src={a.data} alt={a.name} /></button>}
        {open && <Lightbox src={a.data} name={a.name} onClose={() => setOpen(false)} />}
        {onRemove && <button onClick={onRemove} aria-label={`Remove ${a.name}`}>✕</button>}
      </span>
    );
  }
  return (
    <span className="attachment">
      {a.kind === 'image' && a.data ? <img src={a.data} alt="" /> : <Icon name={a.kind === 'video' ? 'video' : a.kind === 'image' ? 'image' : 'file'} />}
      <span><b>{a.name}</b><small>{formatBytes(a.size)}{a.data ? '' : ' · content not stored'}</small></span>
      {onRemove && <button onClick={onRemove} aria-label={`Remove ${a.name}`}>✕</button>}
    </span>
  );
}

export function UserItem({ m, busy, onEdit, onSavePrompt }: {
  m: UserMessage; busy: boolean; onEdit: (text: string) => boolean; onSavePrompt: (text: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => { if (await copyText(m.content)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } };
  const submit = () => { if (draft !== null && (draft.trim() || m.attachments.length) && onEdit(draft.trim())) setDraft(null); };
  return (
    <article className="msg user" aria-label="Your message">
      {m.attachments.length > 0 && <div className="attachments">{m.attachments.map((a) => <AttachmentChip key={a.id} a={a} />)}</div>}
      {draft === null ? (
        <>
          {m.content && <div className="bubble" dir="auto">{m.content}</div>}
          <div className="actions">
            {m.content && <button onClick={copy}>{copied ? 'Copied ✓' : 'Copy'}</button>}
            <button disabled={busy} onClick={() => setDraft(m.content)}>Edit & resend</button>
            {m.content && <button onClick={() => onSavePrompt(m.content)}>Save as prompt</button>}
          </div>
        </>
      ) : (
        <div className="edit">
          <textarea dir="auto" aria-label="Edit message" autoFocus rows={4} value={draft} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
              if (e.key === 'Escape') { e.stopPropagation(); setDraft(null); }
            }} />
          <p className="hint">Resending replaces every message after this one.</p>
          <div className="row end">
            <button className="btn" onClick={() => setDraft(null)}>Cancel</button>
            <button className="btn primary" disabled={busy} onClick={submit}>Resend</button>
          </div>
        </div>
      )}
    </article>
  );
}

export function AssistantItem({ m, isLast, onRegenerate, onVersion, onFollowup }: {
  m: AssistantMessage; isLast: boolean;
  onRegenerate: (mod?: Modifier) => void; onVersion: (i: number) => void; onFollowup: (q: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const v = answerOf(m);
  const meta = v.meta;
  const streaming = m.status === 'streaming';
  const { shown, typing } = useTypewriter(v.content, streaming, m.status === 'stopped');
  const busy = streaming || typing;
  return (
    <article className="msg assistant" aria-label="Assistant answer" aria-busy={busy}>
      {v.provider === 'mock' && <span className="badge">Demo sample</span>}
      {streaming && !shown && <Thinking />}
      {shown && <Markdown text={shown} />}
      {busy && shown && <span className="caret" aria-hidden />}
      {m.status === 'stopped' && <p className="hint">Stopped. This answer is incomplete.</p>}
      {m.status === 'error' && (
        <div className="error" role="alert">
          <span>{m.error}</span>
          {isLast && <button className="btn" onClick={() => onRegenerate()}>Retry</button>}
        </div>
      )}
      {!busy && meta && meta.sources.length > 0 && (
        <div className="sources" aria-label="Sources">
          <b>Sources</b>
          {meta.sources.map((s, i) => <span key={s} dir="auto"><i>{i + 1}</i>{s}</span>)}
          <small>Named by the model, not verified.</small>
        </div>
      )}
      {!busy && (
        <div className="after">
          {!streaming && (
            <div className="actions">
              {m.versions.length > 1 && (
                <span className="versions">
                  <button aria-label="Previous version" disabled={m.active === 0} onClick={() => onVersion(m.active - 1)}>‹</button>
                  {v.label} {m.active + 1}/{m.versions.length}
                  <button aria-label="Next version" disabled={m.active === m.versions.length - 1} onClick={() => onVersion(m.active + 1)}>›</button>
                </span>
              )}
              {v.content && <button onClick={async () => { if (await copyText(v.content)) { setCopied(true); setTimeout(() => setCopied(false), 1500); } }}>{copied ? 'Copied ✓' : 'Copy'}</button>}
              {isLast && m.status !== 'error' && <button onClick={() => onRegenerate()}>Regenerate</button>}
              {isLast && m.status !== 'error' && v.content && <><button onClick={() => onRegenerate('shorter')}>Shorter</button><button onClick={() => onRegenerate('eli5')}>ELI5</button></>}
            </div>
          )}
          {isLast && !streaming && meta && meta.followups.length > 0 && (
            <div className="chips" aria-label="Suggested follow-ups">
              {meta.followups.map((q) => <button key={q} dir="auto" onClick={() => onFollowup(q)}>{q} <span aria-hidden>→</span></button>)}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
