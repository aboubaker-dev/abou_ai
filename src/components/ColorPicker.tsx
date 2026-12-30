import { useState } from 'react';
import { COLORS, paintColors, savedColors, surprise } from '../lib/colors';
import { LIVE, paintLive, savedLive } from '../lib/live';

/** Changes the background, ring and logo colours together, at once. */
export function ColorPicker() {
  const [now, setNow] = useState(savedColors);
  const pick = (set: string[] | null) => { paintColors(set); setNow(set); };
  const [live, setLive] = useState(savedLive);
  const move = (id: string) => { paintLive(id); setLive(id); };
  return (
    <>
    <fieldset className="colors">
      <legend>Colors</legend>
      <button type="button" className="swatch" aria-pressed={!now} title="Default" aria-label="Default colors" style={{ background: 'linear-gradient(135deg,#fff 50%,#2563eb 50%)' }} onClick={() => pick(null)} />
      {COLORS.map((c, i) => (
        <button type="button" key={i} className="swatch" aria-pressed={now?.[0] === c[0] && now?.[7] === c[7]} title={`Color ${i + 1}`} aria-label={`Color ${i + 1}`}
          style={{ background: c[0] }} onClick={() => pick(c)}><i style={{ background: `linear-gradient(135deg,${c[6]},${c[8]})` }} /></button>
      ))}
      <button type="button" className="btn" onClick={() => pick(surprise())}>Surprise me 🎲</button>
    </fieldset>
    <fieldset className="lives">
      <legend>Live background</legend>
      {[{ id: '', name: 'None' }, ...LIVE].map((l) => (
        <button type="button" key={l.id} className="btn" aria-pressed={live === l.id} onClick={() => move(l.id)}>{l.name}</button>
      ))}
    </fieldset>
    </>
  );
}
