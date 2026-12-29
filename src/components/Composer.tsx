import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useSpeech } from '../hooks/useSpeech';
import { detectPII, MAX_CHARS } from '../lib/guardrails';
import { formatBytes, uid } from '../lib/utils';
import type { Attachment } from '../types';
import { Icon } from './Icon';
import { AttachmentChip } from './MessageItem';
import { uploadVideo } from '../lib/upload';

const IMAGE = /^image\/(png|jpeg|gif|webp)$/;
const TEXT = /\.(txt|md|csv|json|py|js|jsx|ts|tsx|html|css|sql|java|c|cpp|php|yml|yaml|log|xml)$/i;
const LIMIT = { image: 2 * 1048576, text: 200 * 1024 };
const MAX_FILES = 4;
const VIDEO = /^video\/(mp4|webm|quicktime|mpeg)$/;
// The most Gemini's file store takes on the free tier.
const VIDEO_LIMIT = 2 * 1024 * 1048576;

// What each menu entry lets the file window show, with the limit that add() enforces.
const KINDS: { label: string; icon: 'image' | 'video' | 'file' | 'clip'; note: string; accept: string }[] = [
  { label: 'Photo', icon: 'image', note: 'PNG, JPG, GIF, WebP · max 2 MB', accept: 'image/png,image/jpeg,image/gif,image/webp' },
  { label: 'Video', icon: 'video', note: 'MP4, WebM, MOV · up to 2 GB', accept: 'video/mp4,video/webm,video/quicktime,video/mpeg' },
  { label: 'Document', icon: 'file', note: 'Text and code files · max 200 KB (no PDF or Word)', accept: '.txt,.md,.csv,.json,.py,.js,.jsx,.ts,.tsx,.html,.css,.sql,.java,.c,.cpp,.php,.yml,.yaml,.log,.xml' },
  { label: 'Any file', icon: 'clip', note: 'Any of the types above', accept: '' },
];

const read = (f: File, as: 'url' | 'text') => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(r.error);
  if (as === 'url') r.readAsDataURL(f); else r.readAsText(f);
});

export function Composer({ value, setValue, streaming, onSend, onStop, notify, focusKey, options, allowVideo }: {
  options?: ReactNode; allowVideo: boolean;
  value: string; setValue: (v: string) => void; streaming: boolean; focusKey: string;
  onSend: (text: string, files: Attachment[]) => boolean; onStop: () => void; notify: (m: string) => void;
}) {
  const [files, setFiles] = useState<Attachment[]>([]);
  const area = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const away = (e: Event) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);
  const choose = (accept: string) => {
    if (menu.current) menu.current.open = false;
    if (!picker.current) return;
    picker.current.accept = accept;
    picker.current.click();
  };
  const [upload, setUpload] = useState<number | null>(null);
  const busy = useRef(false);
  const chatRef = useRef(focusKey);
  chatRef.current = focusKey;
  const valueRef = useRef(value);
  valueRef.current = value;
  const speech = useSpeech((t) => setValue(`${valueRef.current} ${t}`.trim()), notify, allowVideo);

  useEffect(() => { setFiles([]); if (window.matchMedia('(pointer: fine)').matches) area.current?.focus(); }, [focusKey]);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  async function add(list: FileList | File[]) {
    const next: Attachment[] = [];
    for (const f of Array.from(list)) {
      if (f.type.startsWith('video/')) {
        if (!allowVideo) { notify('Video only works when the site server is connected (the button at the top shows abou.ai).'); continue; }
        if (!VIDEO.test(f.type)) { notify(`${f.name}: use an MP4, WebM, MOV or MPEG video.`); continue; }
        if (f.size > VIDEO_LIMIT) { notify(`${f.name} is too large (limit ${formatBytes(VIDEO_LIMIT)}). Cut or compress the video.`); continue; }
        if (next.some((a) => a.kind === 'video')) { notify('One video per message.'); continue; }
        if (busy.current) { notify('A video is already uploading.'); continue; }
        busy.current = true;
        const chat = chatRef.current;
        try {
          const uri = await uploadVideo(f, setUpload);
          if (chat === chatRef.current) next.push({ id: uid(), name: f.name, mime: f.type, size: f.size, kind: 'video', data: uri });
        } catch (e) { notify(`${f.name}: ${e instanceof Error ? e.message : 'upload failed'}`); }
        busy.current = false;
        setUpload(null);
        continue;
      }
      const kind = IMAGE.test(f.type) ? 'image' : f.type.startsWith('text/') || TEXT.test(f.name) ? 'text' : null;
      if (!kind) { notify(`${f.name}: only images, videos and text or code files are supported.`); continue; }
      if (f.size > LIMIT[kind]) { notify(`${f.name} is too large (limit ${formatBytes(LIMIT[kind])}).`); continue; }
      try {
        next.push({ id: uid(), name: f.name, mime: f.type || 'text/plain', size: f.size, kind, data: await read(f, kind === 'image' ? 'url' : 'text') });
      } catch { notify(`Could not read ${f.name}.`); }
    }
    setFiles((cur) => {
      const all = [...cur.filter((a) => a.kind !== 'video' || !next.some((n) => n.kind === 'video')), ...next];
      if (all.length > MAX_FILES) notify(`Up to ${MAX_FILES} files per message.`);
      return all.slice(0, MAX_FILES);
    });
  }

  const empty = !value.trim() && !files.length;
  const tooLong = value.length > MAX_CHARS;
  const pii = detectPII([value, ...files.filter((f) => f.kind === 'text').map((f) => f.data)].join('\n'));

  function submit() {
    if (streaming) return;
    if (upload !== null) { notify('Wait for the video to finish uploading.'); return; }
    if (empty) { notify('Type a question or attach a file first.'); return; }
    if (tooLong) { notify('Your message is too long.'); return; }
    if (onSend(value.trim(), files)) { setValue(''); setFiles([]); }
  }

  return (
    <div className="composer-wrap">
      {pii.length > 0 && <p className="pii" role="status">⚠ This looks like it contains a {pii.join(' and a ')}. Remove it unless the answer truly needs it.</p>}
      {tooLong && <p className="pii" role="alert">{value.length.toLocaleString()} / {MAX_CHARS.toLocaleString()} characters. Shorten your message.</p>}
      <div className="composer" onDragOver={(e: DragEvent) => e.preventDefault()}
        onDrop={(e: DragEvent) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
        {files.length > 0 && <div className="attachments">{files.map((a) => <AttachmentChip key={a.id} a={a} onRemove={() => setFiles(files.filter((f) => f.id !== a.id))} />)}</div>}
        {upload !== null && (
          <div className="uploading" role="status">
            <progress max={100} value={upload} aria-label="Video upload" />
            <span>{upload < 100 ? `Uploading video… ${upload}%` : 'Gemini is preparing the video…'}</span>
          </div>
        )}
        {allowVideo && (speech.listening || speech.working) && (
          <div className="uploading" role="status">{speech.working ? 'Writing the last words…' : 'Listening… the text appears at each pause. Click the microphone to finish.'}</div>
        )}
        <textarea ref={area} rows={1} dir="auto" value={value} aria-label="Your question" placeholder="Ask anything…"
          onChange={(e) => setValue(e.target.value)}
          onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); void add(e.clipboardData.files); } }}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
        <div className="composer-bar">
          <input ref={picker} type="file" multiple hidden onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ''; }} />
          <details className="attach" ref={menu} onKeyDown={(e) => { if (e.key === 'Escape' && menu.current?.open) { e.preventDefault(); e.stopPropagation(); menu.current.open = false; } }}>
            <summary aria-label="Attach files" title="Attach files"><Icon name="plus" /></summary>
            <div className="attach-menu">
              {allowVideo && (
                <button type="button" onClick={() => {
                  if (menu.current) menu.current.open = false;
                  setValue(`Create an image of ${value}`);
                  setTimeout(() => document.querySelector<HTMLTextAreaElement>('.composer textarea')?.focus(), 30);
                }}>
                  <Icon name="image" /><span><b>Create image</b><small>Describe it, then send</small></span>
                </button>
              )}
              {KINDS.map((k) => (
                <button key={k.label} onClick={() => choose(k.accept)}>
                  <Icon name={k.icon} /><span><b>{k.label}</b><small>{k.note}</small></span>
                </button>
              ))}
            </div>
          </details>
          {speech.supported && (
            <button className={speech.listening ? 'icon-btn live' : 'icon-btn'} aria-pressed={speech.listening}
              aria-label={speech.listening ? 'Stop voice input' : 'Voice input'} title={allowVideo ? 'Voice input: click, speak, click again (audio goes to Gemini)' : 'Voice input (your browser may send audio to its speech service)'}
              disabled={speech.working} onClick={speech.toggle}><Icon name="mic" /></button>
          )}
          <span className="spacer" />
          {options}
          {streaming
            ? <button className="send" onClick={onStop} aria-label="Stop generating" title="Stop (Esc)"><Icon name="stop" /></button>
            : <button className="send" disabled={empty || tooLong || upload !== null} onClick={submit} aria-label="Send" title="Send (Enter)"><Icon name="up" /></button>}
        </div>
      </div>
    </div>
  );
}
