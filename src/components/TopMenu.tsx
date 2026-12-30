import { useEffect, useRef, type ReactNode } from 'react';

/** A small drop-down in the top bar. A click outside, on an item or Escape closes it. */
export function TopMenu({ label, icon, end, children }: { label: string; icon: ReactNode; end?: boolean; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const shut = () => { if (menu.current) menu.current.open = false; };
  useEffect(() => {
    const away = (e: PointerEvent) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) shut(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);
  return (
    <details className={end ? 'top-menu end' : 'top-menu'} ref={menu} onKeyDown={(e) => {
      if (!menu.current?.open || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); return; }
      const item = menu.current.querySelector<HTMLButtonElement>(`[data-key="${e.key.toLowerCase()}"]`);
      if (item) { e.preventDefault(); item.click(); }
    }}>
      <summary aria-label={label} title={label}>{icon}</summary>
      <div className="top-list" onClick={shut}>{children}</div>
    </details>
  );
}
