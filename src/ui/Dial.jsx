import { useEffect, useRef, useState } from 'react';
import { CATS, planFor } from '../domain/model.js';
import { dayScore, grade } from '../domain/score.js';
import { amount, CAT_VAR, nameOf } from './bits.jsx';

const R = 132, C = 160, STROKE = 26;
const arc = (a0, a1) => {
  const p = (a) => `${(C + R * Math.sin(a)).toFixed(2)} ${(C - R * Math.cos(a)).toFixed(2)}`;
  return `M${p(a0)}A${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
};

/** A perfect day is rare, so it gets sparks. Nothing else in the app does. */
function burst(el) {
  if (!el?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.clientWidth / 2;
  for (let i = 0; i < 40; i++) {
    const s = document.createElement('i'), a = (i / 40) * Math.PI * 2, far = r * (1.15 + Math.random() * 0.6);
    s.className = 'spark';
    s.style.background = Object.values(CAT_VAR)[i % 4];
    el.append(s);
    const at = (d, k) => `translate(${Math.sin(a) * d}px, ${-Math.cos(a) * d}px) rotate(${a}rad) scale(${k})`;
    s.animate([{ transform: at(r * 0.85, 1), opacity: 1 }, { transform: at(far, 0.4), opacity: 0 }], { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.23,1,.32,1)' }).onfinish = () => s.remove();
  }
}

/** The day as a ring: one segment per habit, as long as the habit is worth. */
export function Dial({ state, iso, onHit, disabled }) {
  const [hot, setHot] = useState(null);
  const { pct, total, done, count } = dayScore(state, iso);
  const v = state.days[iso]?.v || {};
  const box = useRef(null), was = useRef({ iso, pct });
  useEffect(() => {
    if (was.current.iso === iso && was.current.pct < 100 && pct >= 100) burst(box.current);
    was.current = { iso, pct };
  }, [iso, pct]);
  const rest = state.days[iso]?.rest;
  const segs = planFor(state, iso)
    .map(([id, w, target]) => ({ w, target, value: v[id] || 0, habit: state.habits.find((h) => h.id === id) }))
    .filter((s) => s.habit)
    .sort((a, b) => CATS.indexOf(a.habit.cat) - CATS.indexOf(b.habit.cat) || a.habit.order - b.habit.order);
  const gap = segs.length > 1 ? 0.028 : 0;
  let at = 0;
  const h = hot && segs.find((s) => s.habit.id === hot);
  return (
    <div ref={box} className={`dial${rest ? ' resting' : ''}`}>
      <svg viewBox="0 0 320 320" role="img" aria-label={`${Math.round(pct)}%, grade ${grade(pct)}, ${done} of ${count} habits done`}>
        {segs.length === 0 && <circle cx={C} cy={C} r={R} fill="none" stroke="var(--raised)" strokeWidth={STROKE} />}
        {segs.map((s) => {
          const a0 = at + gap / 2, len = (s.w / total) * Math.PI * 2, a1 = Math.min(at + len, Math.PI * 2 - 0.0001) - gap / 2;
          at += len;
          const part = Math.min(1, s.value / s.target);
          const d = arc(a0, a1);
          return (
            <g key={s.habit.id} className={hot === s.habit.id ? 'hot' : ''} style={{ '--c': CAT_VAR[s.habit.cat], cursor: disabled ? 'default' : 'pointer' }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHot(s.habit.id)} onPointerLeave={() => setHot(null)}
              onClick={() => !disabled && onHit(s.habit, s.target, s.value)}>
              <path d={d} className="track" strokeWidth={STROKE} />
              <path d={d} className="fill" strokeWidth={STROKE} pathLength="1" strokeDasharray="1 1.01" strokeDashoffset={1 - part} style={{ opacity: part ? 1 : 0 }} />
              <path d={d} className="hit" strokeWidth={STROKE + 14} />
            </g>
          );
        })}
      </svg>
      <div className="dial-mid" aria-hidden="true">
        {h ? (
          <><b className="dial-name">{nameOf(h.habit, state.profile)}</b><span>worth {Math.round((h.w / total) * 100)}%{h.habit.type === 'count' ? `, ${amount(h.value, '')} of ${amount(h.target, h.habit.unit)}` : ''}</span></>
        ) : rest ? (<><b className="grade">Rest</b><span>Doesn't count today</span></>) : (
          <><b className="grade" data-g={grade(pct)}>{grade(pct)}</b><span className="dial-pct">{Math.round(pct)}%</span><span className="dial-count">{done} of {count} done</span></>
        )}
      </div>
    </div>
  );
}
