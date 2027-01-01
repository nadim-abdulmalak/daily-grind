import { memo, useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Flame, Minus, Moon, Play, Plus, ShieldAlert, Square } from 'lucide-react';
import { addDays, DAY_SHORT, fmt, mondayOf, weekDates } from '../domain/dates.js';
import { planFor, setDayField, setValue, SLOTS } from '../domain/model.js';
import { dayScore, grade, habitStreak, pathToNext, slipping } from '../domain/score.js';
import { amount, CAT_VAR, nameOf, nice, Pick, Pips } from './bits.jsx';
import { Dial } from './Dial.jsx';

const LINES = {
  grind: [[25, "You haven't started. Get up."], [50, 'Weak so far. Push harder.'], [70, 'Decent. Not good enough.'], [85, 'Solid work. Keep it up.'], [100, 'Almost perfect. Lock in.'], [101, 'Flawless. Legend.']],
  soft: [[25, 'A fresh page. Pick one.'], [50, 'You have begun. Keep going.'], [70, 'Past halfway. Lovely.'], [85, 'Strong day.'], [100, 'So close to all of it.'], [101, 'Every single one. Wow.']],
};

export function Today({ state, today, iso, setIso, update, timer, setTimer, onAdd }) {
  const [hideDone, setHideDone] = useState(false);
  const future = iso > today, entry = state.days[iso], v = entry?.v || {};
  const { pct, done, count } = dayScore(state, iso);
  const plan = planFor(state, iso);
  const rows = plan.map(([id, w, target]) => ({ habit: state.habits.find((h) => h.id === id), w, target, value: v[id] || 0 })).filter((r) => r.habit);
  const next = !future && !entry?.rest ? pathToNext(state, iso) : null;
  const lines = state.profile.theme === 'glow' ? LINES.soft : LINES.grind;
  const focus = iso === today ? state.weeks[addDays(mondayOf(today), -7)]?.focus : '';

  const hit = (habit, target, value) => {
    if (future) return;
    const full = value >= target;
    const to = habit.type === 'check' ? (full ? 0 : 1) : full ? 0 : Math.min(target, value + habit.step);
    update((s) => setValue(s, iso, habit.id, to), full ? `${nameOf(habit, state.profile)} cleared` : to >= target ? `${nameOf(habit, state.profile)} done` : `${nameOf(habit, state.profile)}: ${amount(to, habit.unit)}`);
  };

  const hour = new Date().getHours();
  const now = hour < 5 ? 'evening' : [...SLOTS].filter((s) => s.id !== 'any' && hour >= s.from).pop()?.id;

  return (
    <div className="today">
      <WeekStrip state={state} today={today} iso={iso} setIso={setIso} />
      <div className="today-cols">
        <section className="panel hero" aria-label="Score">
          <Dial state={state} iso={iso} onHit={hit} disabled={future} />
          <div className="hero-say"><p className="shout">{future ? "Not here yet." : entry?.rest ? 'Recover well.' : count === 0 ? 'Nothing due today.' : lines.find(([m]) => pct < m)[1]}</p>
          {next && next.picks.length > 0 && (
            <div className="next">
              <p>{next.picks.length === 1 ? 'One more gets you' : `${next.picks.length} more get you`} {next.grade === '100%' ? 'to 100%' : `${'AS'.includes(next.grade) ? 'an' : 'a'} ${next.grade}`}:</p>
              <ul>{next.picks.slice(0, 3).map((id) => { const r = rows.find((x) => x.habit.id === id); return r && <li key={id}><i style={{ background: CAT_VAR[r.habit.cat] }} />{nameOf(r.habit, state.profile)}</li>; })}
                {next.picks.length > 3 && <li className="muted">and {next.picks.length - 3} more</li>}</ul>
            </div>
          )}</div>
          <Legend rows={rows} />
          {focus && <p className="focus-note"><b>This week's focus</b>{focus}</p>}
        </section>

        <section className="list" aria-label="Habits">
          {rows.length > 0 && <div className="list-top"><span>{done} of {count} done</span><button className="link" aria-pressed={hideDone} onClick={() => setHideDone(!hideDone)}>{hideDone ? 'Show done' : 'Hide done'}</button></div>}
          {rows.length === 0 && <div className="empty"><p>{state.habits.length ? 'No habits are due on this day.' : 'No habits yet.'}</p><button className="btn primary" onClick={onAdd}><Plus size={18} />Add a habit</button></div>}
          {SLOTS.map((slot) => {
            const all = rows.filter((r) => r.habit.slot === slot.id);
            const list = hideDone ? all.filter((r) => r.value < r.target) : all;
            if (!all.length) return null;
            const left = all.filter((r) => r.value < r.target).length;
            return (
              <div key={slot.id} className="slot">
                <h2>{slot.label}{iso === today && now === slot.id && left > 0 && <em>Now</em>}<span>{all.length - left}/{all.length}</span></h2>
                <ul>{list.map((r) => (
                  <HabitRow key={r.habit.id} {...r} name={nameOf(r.habit, state.profile)} state={state} today={today} iso={iso} future={future}
                    onHit={() => hit(r.habit, r.target, r.value)}
                    onSet={(x) => update((s) => setValue(s, iso, r.habit.id, x), `${nameOf(r.habit, state.profile)}: ${amount(x, r.habit.unit)}`)}
                    timer={timer} setTimer={setTimer} />
                ))}</ul>
              </div>
            );
          })}
          {!future && <Journal key={iso} entry={entry} onChange={(p) => update((s) => setDayField(s, iso, p))} onRest={(rest) => update((s) => setDayField(s, iso, { rest }), rest ? 'Marked as a rest day' : 'Rest day removed')} />}
        </section>
      </div>
    </div>
  );
}

function Legend({ rows }) {
  const cats = ['Body', 'Mind', 'Academic', 'Habits'].filter((c) => rows.some((r) => r.habit.cat === c));
  return <ul className="legend">{cats.map((c) => { const l = rows.filter((r) => r.habit.cat === c); return <li key={c}><i style={{ background: CAT_VAR[c] }} />{c}<b>{l.filter((r) => r.value >= r.target).length}/{l.length}</b></li>; })}</ul>;
}

function WeekStrip({ state, today, iso, setIso }) {
  const nextWeek = addDays(mondayOf(iso), 7);
  return (
    <nav className="strip" aria-label="Choose a day">
      <button className="icon-btn" aria-label="Previous week" onClick={() => setIso(addDays(iso, -7))}><ChevronLeft size={20} /></button>
      {weekDates(iso).map((d, i) => {
        const { pct } = dayScore(state, d), has = !!state.days[d] && pct > 0, rest = state.days[d]?.rest;
        return (
          <button key={d} className={`day${d === today ? ' is-today' : ''}`} aria-current={d === iso ? 'date' : undefined} disabled={d > today} onClick={() => setIso(d)}
            aria-label={`${fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}${rest ? ', rest day' : has ? `, ${Math.round(pct)}%, ${grade(pct)}` : ''}`}>
            <span>{DAY_SHORT[i]}</span><b>{Number(d.slice(8))}</b>
            <i className="bar"><i style={{ transform: `scaleX(${rest ? 0 : pct / 100})` }} /></i>
          </button>
        );
      })}
      <button className="icon-btn" aria-label="Next week" disabled={nextWeek > today} onClick={() => setIso(addDays(iso, 7) > today ? today : addDays(iso, 7))}><ChevronRight size={20} /></button>
    </nav>
  );
}

const HabitRow = memo(function HabitRow({ habit, w, target, value, name, state, today, iso, future, onHit, onSet, timer, setTimer }) {
  const done = value >= target, count = habit.type === 'count';
  const streak = habitStreak(state, habit, today);
  const risk = iso === today && slipping(state, habit, today);
  const running = timer?.habitId === habit.id;
  return (
    <li className={`habit${done ? ' done' : ''}`} style={{ '--c': CAT_VAR[habit.cat] }}>
      {count && <i className="habit-fill" style={{ transform: `scaleX(${Math.min(1, value / target)})` }} />}
      <button className="habit-main" disabled={future} onClick={onHit} aria-pressed={done}
        aria-label={count ? `${name}, ${nice(value)} of ${amount(target, habit.unit)}. ${done ? 'Clear' : `Add ${amount(habit.step, habit.unit)}`}` : name}>
        <span className="box"><Check size={16} strokeWidth={3.5} /></span>
        <span className="habit-text"><b>{name}</b>
          <span className="meta"><Pips w={w} />
            {streak >= 2 && <span className="streak"><Flame size={13} />{streak}</span>}
            {risk && <span className="risk"><ShieldAlert size={13} />Don't miss twice</span>}
          </span>
        </span>
      </button>
      {count && !future && (
        <span className="stepper">
          {habit.unit === 'min' && iso === today && (running
            ? <button className="icon-btn on" onClick={() => setTimer(null)} aria-label={`Stop timer for ${name}`}><Square size={15} fill="currentColor" /></button>
            : !timer && !done && <button className="icon-btn" onClick={() => setTimer({ habitId: habit.id, iso, start: Date.now() })} aria-label={`Start timer for ${name}`}><Play size={16} /></button>)}
          <button className="icon-btn" disabled={value <= 0} onClick={() => onSet(Math.max(0, value - habit.step))} aria-label={`Less ${name}`}><Minus size={16} /></button>
          <Amount value={value} target={target} unit={habit.unit} name={name} onSet={onSet} />
          <button className="icon-btn" onClick={() => onSet(value + habit.step)} aria-label={`More ${name}`}><Plus size={16} /></button>
        </span>
      )}
    </li>
  );
});

function Amount({ value, target, unit, name, onSet }) {
  const [text, setText] = useState(null);
  const commit = () => { const x = Number(String(text).replace(',', '.')); if (text !== null && text !== '' && Number.isFinite(x) && x >= 0 && x !== value) onSet(x); setText(null); };
  return (
    <label className="amount">
      <input inputMode="decimal" aria-label={`${name} amount`} value={text ?? nice(value)} onFocus={(e) => { setText(String(value)); const t = e.target; requestAnimationFrame(() => t.select()); }}
        onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.stopPropagation(); setText(null); } }} />
      <span>/ {amount(target, unit)}</span>
    </label>
  );
}

const FACES = [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']];
function Journal({ entry, onChange, onRest }) {
  const [note, setNote] = useState(entry?.note || '');
  const typing = useRef(false), last = useRef(note), save = useRef(onChange);
  save.current = onChange;
  useEffect(() => { if (!typing.current) { setNote(entry?.note || ''); last.current = entry?.note || ''; } }, [entry?.note]);
  // Save as you type, and again on leaving the day, so nothing is lost.
  useEffect(() => { if (note === last.current) return; const t = setTimeout(() => { last.current = note; save.current({ note }); }, 500); return () => clearTimeout(t); }, [note]);
  const latest = useRef(note); latest.current = note;
  useEffect(() => () => { if (latest.current !== last.current) save.current({ note: latest.current }); }, []);
  return (
    <div className="journal">
      <h2>How was it?</h2>
      <div className="scales">
        <div><span>Mood</span><Pick label="Mood, 1 low to 5 high" value={entry?.mood || 0} onChange={(m) => onChange({ mood: m === entry?.mood ? 0 : m })} options={FACES} /></div>
        <div><span>Energy</span><Pick label="Energy, 1 low to 5 high" value={entry?.energy || 0} onChange={(m) => onChange({ energy: m === entry?.energy ? 0 : m })} options={FACES} /></div>
      </div>
      <textarea aria-label="Note for the day" placeholder="One line about today" rows={2} maxLength={4000} value={note} onFocus={() => { typing.current = true; }} onBlur={() => { typing.current = false; }} onChange={(e) => setNote(e.target.value)} />
      <button className="link" onClick={() => onRest(!entry?.rest)}><Moon size={15} />{entry?.rest ? 'Undo rest day' : 'Make this a rest day'}</button>
    </div>
  );
}
