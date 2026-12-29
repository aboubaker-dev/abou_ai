import { useRef, useState } from 'react';
import { Icon } from './Icon';

const asFile = async (src: string) => new File([await (await fetch(src)).blob()], 'abou-ai.jpg', { type: 'image/jpeg' });

// The clipboard only takes PNG, so the picture is redrawn first.
const asPng = async (src: string) => {
  const bitmap = await createImageBitmap(await asFile(src));
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  return new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail()), 'image/png'));
};

/** A generated picture with its Download and Share buttons. The file itself is shared: its address needs a sign-in. */
export function MadePicture({ src, alt }: { src: string; alt: string }) {
  const [note, setNote] = useState('');
  const viewer = useRef<HTMLDialogElement>(null);
  const share = async () => {
    setNote('');
    try {
      const data = { files: [await asFile(src)] };
      if (navigator.canShare?.(data)) return await navigator.share(data);
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // the share window was closed
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': asPng(src) })]);
      setNote('Picture copied. Paste it anywhere.');
    } catch {
      setNote('Sharing is not available here. Use Download.');
    }
  };
  return (
    <span className="made">
      <button type="button" className="zoom" onClick={() => viewer.current?.showModal()} aria-label="View the picture full screen">
        <img src={src} alt={alt} />
      </button>
      {/* A click anywhere, or Esc, closes it. */}
      <dialog ref={viewer} className="viewer" onClick={() => viewer.current?.close()}>
        <img src={src} alt={alt} />
        <button type="button" aria-label="Close">✕</button>
      </dialog>
      <span className="made-actions">
        <a href={src} download="abou-ai.jpg"><Icon name="download" />Download</a>
        <button type="button" onClick={share}><Icon name="share" />Share</button>
      </span>
      {note && <small role="status">{note}</small>}
    </span>
  );
}
