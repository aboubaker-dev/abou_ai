/**
 * "Magic dust": a few hundred sparks that are alive behind the page.
 * They spell the word being typed, run away from the pointer, burst on a click,
 * and spin into a vortex while an answer is being thought out
 */

export function startMagic(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext('2d');
  if (!ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const count = window.innerWidth < 700 ? 380 : 900;
  let w = 0, h = 0, tick = 0, raf = 0;
  let word = '', until = 0;
  let targets: number[][] = [];
  let colors = ['#38d5ff', '#2563eb', '#1e2a9a'];
  const mouse = { x: -999, y: -999 };

  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  size();
  const dust = Array.from({ length: count }, (_, i) => ({ x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, s: 1.4 + Math.random() * 2.2, c: i % 3 }));

  /** Where the writing goes: over the welcome, or in the middle of the chat. */
  const stage = () => {
    const box = (document.querySelector('.dust-stage') ?? document.querySelector('main'))?.getBoundingClientRect();
    return box ? { x: box.left + box.width / 2, y: box.top + Math.min(box.height / 2, h * 0.42), height: box.height, width: box.width } : { x: w / 2, y: h * 0.35, height: 220, width: w };
  };

  /** Draws the text out of sight and keeps the points it covers. */
  const spell = (text: string) => {
    const at = stage(), pad = document.createElement('canvas');
    pad.width = Math.max(10, Math.floor(Math.min(at.width * 0.9, 760))); pad.height = Math.max(60, Math.floor(Math.min(at.height, 220)));
    const p = pad.getContext('2d', { willReadFrequently: true })!;
    let font = Math.floor(pad.height * 0.9);
    do { p.font = `900 ${font}px system-ui, sans-serif`; font -= 8; } while (p.measureText(text).width > pad.width - 8 && font > 24);
    p.textAlign = 'center'; p.textBaseline = 'middle'; p.fillText(text, pad.width / 2, pad.height / 2);
    const data = p.getImageData(0, 0, pad.width, pad.height).data, found: number[][] = [];
    for (let y = 0; y < pad.height; y += 5) for (let x = 0; x < pad.width; x += 5) {
      if (data[(y * pad.width + x) * 4 + 3] > 128) found.push([at.x - pad.width / 2 + x, at.y - pad.height / 2 + y]);
    }
    for (let i = found.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [found[i], found[j]] = [found[j], found[i]]; }
    targets = found;
  };

  const onType = (e: Event) => {
    const box = e.target as HTMLTextAreaElement;
    if (box.tagName !== 'TEXTAREA' || !box.closest?.('.composer')) return; // not the file picker
    const last = box.value.trim().split(/\s+/).pop() ?? '';
    word = last.slice(-12);
    if (word) { spell(word); until = performance.now() + 1800; } else until = 0;
  };
  const onMove = (e: PointerEvent) => { mouse.x = e.clientX; mouse.y = e.clientY; };
  const onDown = (e: PointerEvent) => {
    for (const d of dust) {
      const dx = d.x - e.clientX, dy = d.y - e.clientY, far = Math.hypot(dx, dy) || 1;
      if (far < 260) { const push = (260 - far) / 14; d.vx += (dx / far) * push; d.vy += (dy / far) * push; }
    }
  };
  window.addEventListener('resize', size);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerdown', onDown);
  document.addEventListener('input', onType);

  const draw = (now: number) => {
    raf = requestAnimationFrame(draw);
    tick++;
    if (tick % 30 === 1) {
      const css = getComputedStyle(document.documentElement);
      colors = ['--c1', '--c2', '--c3'].map((n, i) => css.getPropertyValue(n).trim() || colors[i]);
    }
    const thinking = tick % 10 === 0 ? Boolean(document.querySelector('.thinking')) : canvas.dataset.thinking === 'yes';
    canvas.dataset.thinking = thinking ? 'yes' : 'no';
    // The word goes away once the message is sent.
    if (tick % 10 === 0 && until && !document.querySelector<HTMLTextAreaElement>('.composer textarea')?.value) until = 0;
    const forming = now < until && targets.length > 0 && !thinking;
    document.documentElement.toggleAttribute('data-spelling', forming && Boolean(document.querySelector('main.fresh')));
    const centre = stage();
    ctx.clearRect(0, 0, w, h);
    dust.forEach((d, i) => {
      let goal: number[] | undefined;
      if (forming && i < targets.length * 1.5) goal = targets[i % targets.length];
      if (goal) {
        d.vx += (goal[0] - d.x) * 0.018; d.vy += (goal[1] - d.y) * 0.018;
        d.vx *= 0.8; d.vy *= 0.8;
      } else if (thinking) {
        const dx = d.x - centre.x, dy = d.y - centre.y, far = Math.hypot(dx, dy) || 1;
        const ring = 90 + (i % 7) * 16;
        d.vx += (-dy / far) * 0.5 + (dx / far) * (ring - far) * 0.004;
        d.vy += (dx / far) * 0.5 + (dy / far) * (ring - far) * 0.004;
        d.vx *= 0.93; d.vy *= 0.93;
      } else {
        const a = Math.sin(d.x * 0.004 + now * 0.0002) * 3 + Math.cos(d.y * 0.005 - now * 0.00015) * 3;
        // a little noise keeps the sparks from lining up into streaks
        d.vx = d.vx * 0.95 + Math.cos(a) * 0.012 + (Math.random() - 0.5) * 0.06; d.vy = d.vy * 0.95 + Math.sin(a) * 0.012 + (Math.random() - 0.5) * 0.06;
      }
      const dx = d.x - mouse.x, dy = d.y - mouse.y, near = Math.hypot(dx, dy);
      if (near < 90 && near > 0) { d.vx += (dx / near) * (90 - near) * 0.02; d.vy += (dy / near) * (90 - near) * 0.02; }
      d.x += d.vx; d.y += d.vy;
      if (!goal) { d.x = (d.x + w) % w; d.y = (d.y + h) % h; }
      ctx.globalAlpha = goal ? 0.95 : 0.4;
      ctx.fillStyle = colors[d.c];
      ctx.beginPath(); ctx.arc(d.x, d.y, goal ? 2.4 : d.s, 0, Math.PI * 2); ctx.fill();
    });
  };
  raf = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', size);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerdown', onDown);
    document.removeEventListener('input', onType);
    document.documentElement.removeAttribute('data-spelling');
  };
}
