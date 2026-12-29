import { useEffect, useRef, useState } from 'react';
import { COUNTRIES } from '../data/countries';

// Windows has no flag emoji, so the flags are small pictures (flag-icons, MIT).
const FLAGS = import.meta.glob('../assets/flags/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const flag = (iso: string) => <img className="flag" src={FLAGS[`../assets/flags/${iso.toLowerCase()}.svg`]} alt="" />;

export function CountryPicker({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [, name, dial] = COUNTRIES.find(([iso]) => iso === value) ?? COUNTRIES[0];
  const q = query.trim().toLowerCase();
  const found = COUNTRIES.filter(([, n, code]) => !q || n.toLowerCase().includes(q) || code.includes(q));

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  const pick = (iso: string) => { onChange(iso); setOpen(false); button.current?.focus(); };

  return (
    <span className="country" ref={box} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); button.current?.focus(); } }}>
      <button type="button" ref={button} className="dial" aria-expanded={open} aria-label={`Country: ${name} ${dial}`} onClick={() => { setQuery(''); setOpen(!open); }}>
        {flag(value)}{dial}<span aria-hidden>▾</span>
      </button>
      {open && (
        <span className="country-list">
          <input autoFocus aria-label="Search countries" placeholder="Search a country…" value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (found[0]) pick(found[0][0]); } }} />
          <span className="rows">
            {found.map(([iso, n, code]) => (
              <button type="button" key={iso} aria-pressed={iso === value} onClick={() => pick(iso)}>{flag(iso)}<span>{n}</span><small>{code}</small></button>
            ))}
            {found.length === 0 && <span className="none">No country found.</span>}
          </span>
        </span>
      )}
    </span>
  );
}
