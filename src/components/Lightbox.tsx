import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/** A sent picture, full screen. Click it to zoom; Esc, ✕ or the dark area closes. */
export function Lightbox({ src, name, onClose }: { src: string; name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [zoom, setZoom] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  // In <body>, so the small thumbnail's styles do not reach it.
  return createPortal(
    <dialog ref={ref} className={zoom ? 'lightbox zoom' : 'lightbox'} aria-label={name}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <img src={src} alt={name} onClick={() => setZoom(!zoom)} />
      <div>
        <a href={src} download={name}>Download</a>
        <button onClick={onClose} aria-label="Close">✕</button>
      </div>
    </dialog>,
    document.body,
  );
}
