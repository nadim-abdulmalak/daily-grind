import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export const CAT_VAR = { Body: 'var(--body)', Mind: 'var(--mind)', Academic: 'var(--academic)', Habits: 'var(--habits)' };
export const pct = (x) => `${Math.round(x)}%`;
export const nice = (x) => (x >= 1000 ? x.toLocaleString('en-GB') : String(Math.round(x * 100) / 100));
export const amount = (x, unit) => `${nice(x)}${unit ? (unit === 'L' ? ' L' : ` ${unit}`) : ''}`;

/** Private habits show as "Private" whenever discreet mode is on. */
export const nameOf = (habit, profile) => (profile.discreet && habit.private ? 'Private' : habit.label);

/** Native <dialog>: focus trap, Escape and backdrop come from the browser. */
export function Sheet({ title, onClose, children, wide }) {
  const ref = useRef(null);
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); d.querySelector('[data-focus]')?.focus(); }, []);
  return (
    <dialog ref={ref} className={`sheet${wide ? ' wide' : ''}`} aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      <div className="sheet-in">
        <header><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button></header>
        {children}
      </div>
    </dialog>
  );
}

export const Pips = ({ w }) => (
  <span className="pips" aria-label={`Weight ${w} of 3`} role="img">{[1, 2, 3].map((i) => <i key={i} className={i <= w ? 'on' : ''} />)}</span>
);

export function Pick({ value, onChange, options, label }) {
  return (
    <div className="pick" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, children }) {
  return (
    <label className="toggle"><input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} /><i /><span>{children}</span></label>
  );
}
