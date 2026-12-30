// bg, panel, card, text, muted, line, ring from, ring middle, ring to, highlighted words
export const COLORS: string[][] = [
  ['linear-gradient(160deg,#1b1442,#0d1b3e)','#171236','#251d52','#f1efff','#aaa5d6','#372d6e','#f0abfc','#a855f7','#6d28d9','#c4a3ff'],
  ['#000000','#0d0d0f','#17171a','#f5f5f7','#a1a1aa','#2a2a30','#5eead4','#10b981','#047857','#4ade9f'],
  ['linear-gradient(160deg,#ffe8da,#ffdbe8)','#fdd5c6','#ffffff','#2b1620','#6d4553','#f0bfb4','#fdba74','#f43f5e','#be185d','#c91f55'],
  ['linear-gradient(160deg,#0f2027,#10343a)','#0b1f26','#123038','#eafcff','#93bcc4','#1f4650','#a5f3fc','#22d3ee','#0e7490','#5ee4f5'],
  ['#faf6ee','#f2ecdf','#fffdf8','#2a2418','#6f6450','#e6ddc9','#fbbf24','#f97316','#c2410c','#c2410c'],
  ['linear-gradient(160deg,#f1eaff,#e6f0ff)','#e4dcfb','#ffffff','#1c1433','#564a7c','#d3c8f2','#818cf8','#7c3aed','#db2777','#6d28d9'],
  ['linear-gradient(160deg,#141414,#1f1a0c)','#111008','#24200f','#fff8e1','#c9bd8f','#4a411c','#fde68a','#f5b70a','#b45309','#ffcf33'],
  ['linear-gradient(160deg,#1a0508,#2b0a12)','#16040a','#331019','#fff0f2','#d7a3ad','#57202d','#fca5a5','#ef4444','#991b1b','#ff6b6b'],
  ['linear-gradient(160deg,#d9fbe9,#f6ffd9)','#c6f0d8','#ffffff','#0d2a18','#3f6650','#aee0c2','#a3e635','#16a34a','#065f46','#127c3b'],
  ['#ffffff','#f3f3f3','#ffffff','#0a0a0a','#5c5c5c','#e3e3e3','#71717a','#27272a','#000000','#111111'],
  ['linear-gradient(160deg,#0b0b2a,#2a0b3f)','#0a0920','#1d1747','#f4f0ff','#b3a7df','#3a2f6e','#22d3ee','#818cf8','#f472b6','#8be9ff'],
  ['linear-gradient(160deg,#dff6ff,#ffe9f7)','#d3ecfa','#ffffff','#0f2233','#4b6478','#c3dff2','#38bdf8','#818cf8','#f472b6','#5b54d6'],
  ['linear-gradient(160deg,#2b1208,#3a1a10)','#241006','#43200f','#fff3ea','#d8ad95','#62331d','#fed7aa','#d97706','#92400e','#ffb366'],
  ['linear-gradient(160deg,#0a2540,#05505a)','#082036','#0f3d55','#eafffb','#9accc9','#1b5a6b','#6ee7b7','#06b6d4','#3b82f6','#6ff0d0'],
  ['linear-gradient(160deg,#ffd9a0,#ff9e9e)','#ffcb90','#fff8f0','#33140c','#73402f','#f2ae84','#f97316','#e11d48','#7e22ce','#a80f4a'],
  ['linear-gradient(160deg,#1f2430,#2a3040)','#1a1e28','#333a4c','#f1f4fa','#aab3c5','#444d63','#e2e8f0','#94a3b8','#64748b','#cbd5e1'],
  ['linear-gradient(160deg,#fff7c2,#d6f5ff)','#fdedb0','#ffffff','#1d2433','#56607a','#eadd9c','#facc15','#22c55e','#0ea5e9','#0369a1'],
  ['linear-gradient(160deg,#12001f,#001a2e)','#0e0018','#22103a','#fbf5ff','#b9a6d6','#3d2460','#f0f','#8b5cf6','#00e5ff','#5cf2ff'],
];

const KEY = 'elbo.colors';
/** The black and gold set everyone starts with, until they choose another in Settings. */
const START = COLORS[6];
const NAMES = ['--page', '--panel', '--card', '--text', '--muted', '--line', '--c1', '--c2', '--c3', '--c-text'];

/** A new set of colours nobody has seen: one random hue, dark or light. */
export function surprise(): string[] {
  const h = Math.floor(Math.random() * 360), h2 = (h + 40 + Math.floor(Math.random() * 60)) % 360;
  const c = (hue: number, s: number, l: number) => `hsl(${hue} ${s}% ${l}%)`;
  return Math.random() < 0.5
    ? [`linear-gradient(160deg,${c(h, 45, 9)},${c(h2, 50, 12)})`, c(h, 45, 8), c(h, 35, 17), c(h, 40, 96), c(h, 25, 72), c(h, 30, 30), c(h, 95, 75), c(h, 85, 60), c(h2, 75, 48), c(h, 95, 76)]
    : [`linear-gradient(160deg,${c(h, 90, 94)},${c(h2, 90, 93)})`, c(h, 70, 89), '#ffffff', c(h, 45, 12), c(h, 20, 36), c(h, 50, 82), c(h, 90, 60), c(h, 80, 48), c(h2, 75, 40), c(h, 80, 34)];
}

export function savedColors(): string[] | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v === 'white') return null;
    return Array.isArray(v) && v.length === NAMES.length ? v : START;
  } catch { return START; }
}

/** Paints the whole app with a set, or goes back to the usual light and dark look with null. */
export function paintColors(set: string[] | null) {
  const root = document.documentElement;
  NAMES.forEach((name, i) => (set ? root.style.setProperty(name, set[i]) : root.style.removeProperty(name)));
  if (set) {
    root.style.setProperty('--bg', set[1]);
    root.dataset.colors = 'on';
  } else {
    root.style.removeProperty('--bg');
    delete root.dataset.colors;
  }
  try { localStorage.setItem(KEY, JSON.stringify(set ?? 'white')); } catch { /* storage blocked */ }
}
