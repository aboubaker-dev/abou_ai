import { useEffect, useRef } from 'react';
import type { Effort, ResponseLength } from '../types';

/** Each AI under its own name. The model is kept in the chat as `length`, the effort beside it. */
export const MODELS: { id: ResponseLength; name: string; note: string }[] = [
  { id: 'balanced', name: 'elbo AI', note: 'The everyday one, for almost anything' },
  { id: 'turbo', name: 'Groq', note: 'GPT-OSS: very fast, free with limits, text only' },
  { id: 'deep', name: 'Claude Opus', note: 'For hard problems (paid)' },
  { id: 'fable', name: 'Claude Fable', note: 'The strongest (paid)' },
];
const EFFORTS: { id: Effort; name: string }[] = [{ id: 'low', name: 'Low' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'Max' }];

// Every model keeps its own effort, on this device.
const KEY = 'elbo.efforts';
const saved = (): Partial<Record<ResponseLength, Effort>> => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; }
};
const keep = (model: ResponseLength, effort: Effort) => {
  try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), [model]: effort })); } catch { /* storage blocked */ }
};

export function ModelMenu({ value, effort, onChange }: {
  value: ResponseLength; effort: Effort; onChange: (model: ResponseLength, effort: Effort) => void;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const shut = () => { if (menu.current) menu.current.open = false; };
  useEffect(() => {
    const away = (e: PointerEvent) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) shut(); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);
  const current = MODELS.find((m) => m.id === value) ?? MODELS[0];
  const level = EFFORTS.find((e) => e.id === effort) ?? EFFORTS[1];
  return (
    <details className="model-menu" ref={menu}
      onKeyDown={(e) => { if (e.key === 'Escape' && menu.current?.open) { e.preventDefault(); e.stopPropagation(); shut(); menu.current.querySelector('summary')?.focus(); } }}>
      <summary aria-label={`Model: ${current.name}, effort ${level.name}. Change`}>{current.name} <span>{level.name}</span></summary>
      <div className="model-list">
        {MODELS.map((m) => {
          const on = m.id === current.id;
          return (
            <div key={m.id} className={on ? 'model on' : 'model'}>
              <button className="pick" aria-pressed={on} onClick={() => { if (!on) onChange(m.id, saved()[m.id] ?? 'medium'); }}>
                <span><b>{m.name}</b><small>{m.note}</small></span>
                {on && <em aria-hidden>✓</em>}
              </button>
              {on && (
                <div className="efforts" role="group" aria-label={`${m.name} effort`}>
                  <span>Effort</span>
                  {EFFORTS.map((e) => (
                    <button key={e.id} aria-pressed={e.id === level.id} onClick={() => { keep(m.id, e.id); onChange(m.id, e.id); shut(); }}>{e.name}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </details>
  );
}
