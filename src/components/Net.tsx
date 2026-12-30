import { useEffect, useRef } from 'react';

/** A quiet web of points behind the sign-in page; the ones near the pointer link up with it. */
export function Net() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, pen = canvas.getContext('2d');
    if (!pen) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mouse = { x: -999, y: -999 };
    let dots: { x: number; y: number; vx: number; vy: number }[] = [];
    let w = 0, h = 0, frame = 0;
    const size = () => {
      const k = Math.min(devicePixelRatio || 1, 2);
      w = innerWidth; h = innerHeight;
      canvas.width = w * k; canvas.height = h * k;
      pen.setTransform(k, 0, 0, k, 0, 0);
      const n = Math.min(80, Math.round((w * h) / 16000));
      dots = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25 }));
    };
    const line = (a: { x: number; y: number }, b: { x: number; y: number }, reach: number, strength: number) => {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > reach) return;
      pen.globalAlpha = (1 - d / reach) * strength;
      pen.beginPath(); pen.moveTo(a.x, a.y); pen.lineTo(b.x, b.y); pen.stroke();
    };
    const draw = () => {
      pen.clearRect(0, 0, w, h);
      pen.strokeStyle = pen.fillStyle = '#f5c542';
      dots.forEach((p, i) => {
        if (!still) { p.x = (p.x + p.vx + w) % w; p.y = (p.y + p.vy + h) % h; }
        pen.globalAlpha = .45;
        pen.beginPath(); pen.arc(p.x, p.y, 1.4, 0, 7); pen.fill();
        for (let j = i + 1; j < dots.length; j++) line(p, dots[j], 115, .16);
        line(p, mouse, 190, .6);
      });
      if (!still) frame = requestAnimationFrame(draw);
    };
    const move = (e: PointerEvent) => { mouse.x = e.clientX; mouse.y = e.clientY; };
    const resize = () => { size(); if (still) draw(); };
    size();
    draw();
    addEventListener('pointermove', move);
    addEventListener('resize', resize);
    return () => { cancelAnimationFrame(frame); removeEventListener('pointermove', move); removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} className="net" aria-hidden />;
}
