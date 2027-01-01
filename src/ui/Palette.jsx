import { useMemo, useState } from 'react';
import { planFor } from '../domain/model.js';
import { amount, nameOf, Sheet } from './bits.jsx';

export function Palette({ state, today, commands, onHabit, onClose }) {
  const [q, setQ] = useState(''), [i, setI] = useState(0);
  const items = useMemo(() => {
    const v = state.days[today]?.v || {};
    const habits = planFor(state, today).map(([id, , target]) => ({ h: state.habits.find((x) => x.id === id), target, value: v[id] || 0 })).filter((x) => x.h)
      .sort((a, b) => (a.value >= a.target) - (b.value >= b.target))
      .map(({ h, target, value }) => ({ key: h.id, label: nameOf(h, state.profile), hint: value >= target ? 'Done. Clear it' : h.type === 'count' ? `Add ${amount(h.step, h.unit)}` : 'Tick', run: () => onHabit(h, target, value) }));
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return [...habits, ...commands].filter((x) => words.every((w) => x.label.toLowerCase().includes(w)));
  }, [state, today, q, commands, onHabit]);
  const at = Math.min(i, items.length - 1);
  return (
    <Sheet title="Tick or find anything" onClose={onClose}>
      <input data-focus className="palette-in" role="combobox" aria-expanded="true" aria-controls="pal" aria-activedescendant={items[at] ? `pal-${at}` : undefined} aria-label="Search habits and pages" value={q} onChange={(e) => { setQ(e.target.value); setI(0); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setI(Math.min(at + 1, items.length - 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setI(Math.max(at - 1, 0)); }
          else if (e.key === 'Enter' && items[at]) { e.preventDefault(); items[at].run(); onClose(); }
        }} />
      <ul id="pal" role="listbox" aria-label="Results" className="palette">{items.map((x, k) => <li key={x.key} id={`pal-${k}`} role="option" aria-selected={k === at} ref={(el) => k === at && el?.scrollIntoView({ block: 'nearest' })} onPointerMove={() => setI(k)} onClick={() => { x.run(); onClose(); }}><span>{x.label}</span><em>{x.hint}</em></li>)}</ul>
      {!items.length && <p className="muted">Nothing matches "{q}".</p>}
    </Sheet>
  );
}
