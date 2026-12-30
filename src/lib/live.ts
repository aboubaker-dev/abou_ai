import { startMagic } from './magic';

/** Backgrounds that move. They are plain CSS shapes behind the page, in the colours of the ring. */
export const LIVE: { id: string; name: string; bits: number }[] = [
  { id: 'magic', name: '🪄 Magic dust', bits: 0 },
  { id: 'aurora', name: '🌌 Aurora', bits: 3 },
  { id: 'stars', name: '✨ Stars', bits: 70 },
  { id: 'bubbles', name: '🫧 Bubbles', bits: 18 },
  { id: 'waves', name: '🌊 Waves', bits: 3 },
  { id: 'neon', name: '🕹️ Neon grid', bits: 2 },
  { id: 'fireflies', name: '🌟 Fireflies', bits: 28 },
];

const KEY = 'elbo.live';
let stop = () => {};

export function savedLive(): string {
  // Magic dust is on until someone chooses otherwise; 'none' means they switched it off.
  try { const v = localStorage.getItem(KEY); return v === 'none' ? '' : v ?? 'magic'; } catch { return 'magic'; }
}

export function paintLive(id: string) {
  stop(); stop = () => {};
  document.getElementById('living')?.remove();
  const live = LIVE.find((l) => l.id === id);
  if (live) {
    const layer = document.createElement('div');
    layer.id = 'living';
    layer.className = live.id;
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < live.bits; i++) {
      const bit = document.createElement('i');
      // --a and --b are two random numbers from 0 to 1 that set where and when each shape moves.
      bit.style.setProperty('--a', Math.random().toFixed(3));
      bit.style.setProperty('--b', Math.random().toFixed(3));
      bit.style.setProperty('--n', String(i));
      layer.append(bit);
    }
    document.body.prepend(layer);
    if (live.id === 'magic') {
      const canvas = document.createElement('canvas');
      layer.append(canvas);
      stop = startMagic(canvas);
    }
    document.documentElement.dataset.live = live.id;
  } else delete document.documentElement.dataset.live;
  try { localStorage.setItem(KEY, live ? live.id : 'none'); } catch { /* storage blocked */ }
}
