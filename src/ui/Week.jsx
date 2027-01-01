import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Link2, Minus, Plus } from 'lucide-react';
import { addDays, DAY_SHORT, fmt, mondayOf, weekDates } from '../domain/dates.js';
import { planFor, setGoalCount, setWeekField } from '../domain/model.js';
import { dayScore, grade, weekScore } from '../domain/score.js';
import { CAT_VAR, nameOf, pct } from './bits.jsx';

export function Week({ state, today, iso, setIso, update, openDay, onGoals }) {
  const mon = mondayOf(iso), dates = weekDates(iso), wk = weekScore(state, iso, today), entry = state.weeks[mon];
  const ids = [...new Set(dates.flatMap((d) => (state.days[d] || d >= today || mon === mondayOf(today) ? planFor(state, d).map(([id]) => id) : [])))];
  const habits = ids.map((id) => state.habits.find((h) => h.id === id)).filter(Boolean).sort((a, b) => a.order - b.order);
  const isThis = mon === mondayOf(today);
  return (
    <div className="week">
      <header className="page-head">
        <div><h1>{isThis ? 'This week' : fmt(mon, { day: 'numeric', month: 'long' }) + ' week'}</h1><p>{fmt(mon, { day: 'numeric', month: 'short' })} to {fmt(dates[6], { day: 'numeric', month: 'short', year: 'numeric' })}</p></div>
        <div className="row"><button className="icon-btn" aria-label="Previous week" onClick={() => setIso(addDays(mon, -7))}><ChevronLeft size={20} /></button>
          <button className="icon-btn" aria-label="Next week" disabled={isThis} onClick={() => setIso(addDays(mon, 7))}><ChevronRight size={20} /></button></div>
      </header>
      <div className="week-cols">
        <section className="panel score-card">
          <div className="big"><b className="grade" data-g={grade(wk.pct)}>{wk.hasData ? grade(wk.pct) : '–'}</b><span>{pct(wk.pct)}</span></div>
          <dl>
            <div><dt>Daily average</dt><dd>{pct(wk.avg)}</dd></div>
            {wk.goals.length > 0 && <div><dt>Weekly goals</dt><dd>{pct(wk.goalPct)}</dd></div>}
          </dl>
          <p className="muted small">{wk.goals.length ? 'Days are 70% of the score, goals 30%.' : 'With no weekly goals, the score is your daily average.'}{isThis ? ' Only days so far count.' : ''}</p>
        </section>

        <section className="panel">
          <div className="panel-head"><h2>Weekly goals</h2><button className="link" onClick={onGoals}>Edit</button></div>
          {wk.goals.length === 0 && <p className="muted">No weekly goals. Good ones are things you do a few times a week, like gym sessions.</p>}
          <ul className="goals">{wk.goals.map(({ goal, count, target }) => (
            <li key={goal.id} className={count >= target ? 'done' : ''}>
              <span className="goal-name">{count >= target && <Check size={16} strokeWidth={3} />}{goal.label}{goal.habitId && <Link2 size={14} aria-label="Counted from a habit" />}</span>
              <span className="dots" role="img" aria-label={`${count} of ${target}`}>{Array.from({ length: Math.min(target, 10) }, (_, i) => <i key={i} className={i < count ? 'on' : ''} />)}</span>
              {goal.habitId ? <b className="num">{count}/{target}</b> : (
                <span className="stepper">
                  <button className="icon-btn" disabled={!count} aria-label={`One less ${goal.label}`} onClick={() => update((s) => setGoalCount(s, mon, goal.id, count - 1), `${goal.label}: ${count - 1} of ${target}`)}><Minus size={16} /></button>
                  <b className="num">{count}/{target}</b>
                  <button className="icon-btn" aria-label={`One more ${goal.label}`} onClick={() => update((s) => setGoalCount(s, mon, goal.id, count + 1), `${goal.label}: ${count + 1} of ${target}`)}><Plus size={16} /></button>
                </span>)}
            </li>))}</ul>
        </section>
      </div>

      {habits.length > 0 && <section className="panel grid-wrap" tabIndex={0} aria-label="Habit grid, scrollable">
        <table className="grid">
          <thead><tr><th scope="col">Habit</th>{dates.map((d, i) => <th key={d} scope="col"><button disabled={d > today} onClick={() => openDay(d)} aria-label={`Open ${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}`} className={d === today ? 'is-today' : ''}>{DAY_SHORT[i]}</button></th>)}</tr></thead>
          <tbody>{habits.map((h) => (
            <tr key={h.id} style={{ '--c': CAT_VAR[h.cat] }}><th scope="row">{nameOf(h, state.profile)}</th>
              {dates.map((d) => {
                const row = planFor(state, d).find(([id]) => id === h.id), x = state.days[d]?.v[h.id] || 0, part = row ? Math.min(1, x / row[2]) : 0;
                const say = !row ? 'Not due' : d > today ? 'Upcoming' : part >= 1 ? 'Done' : part ? `${Math.round(part * 100)}%` : 'Not done';
                return <td key={d}><span className={`cell${!row ? ' off' : ''}${d > today ? ' later' : ''}${part >= 1 ? ' full' : ''}`} style={{ '--p': part }} title={say}><span className="sr">{say}</span>{part >= 1 && <Check size={13} strokeWidth={3.5} />}</span></td>;
              })}</tr>))}</tbody>
          <tfoot><tr><th scope="row">Score</th>{dates.map((d) => <td key={d} className="num">{d > today ? '' : state.days[d]?.rest ? 'Rest' : state.days[d] ? Math.round(dayScore(state, d).pct) : '–'}</td>)}</tr></tfoot>
        </table>
      </section>}

      <Review key={mon} entry={entry} onChange={(p) => update((s) => setWeekField(s, mon, p))} />
    </div>
  );
}

function Review({ entry, onChange }) {
  return (
    <section className="panel review">
      <h2>Week review</h2>
      <p className="muted">Two minutes on a Sunday. Your focus shows on Today all through the next week.</p>
      <div className="review-cols">
        <Field label="What worked?" value={entry?.win} onSave={(win) => onChange({ win })} />
        <Field label="What got in the way?" value={entry?.fix} onSave={(fix) => onChange({ fix })} />
        <Field label="Focus for next week" value={entry?.focus} onSave={(focus) => onChange({ focus })} />
      </div>
    </section>
  );
}
function Field({ label, value = '', onSave }) {
  const [text, setText] = useState(value);
  const saved = useRef(value), now = useRef(value), save = useRef(onSave);
  now.current = text; save.current = onSave;
  const flush = () => { if (now.current !== saved.current) { saved.current = now.current; save.current(now.current); } };
  useEffect(() => { const t = setTimeout(flush, 600); return () => clearTimeout(t); }, [text]);
  useEffect(() => () => flush(), []);
  return <label className="field"><span>{label}</span><textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onBlur={flush} /></label>;
}
