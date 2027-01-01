import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, TrendingDown, TrendingUp, Trophy, Lightbulb } from 'lucide-react';
import { addDays, DAY_SHORT, diffDays, fmt, mondayOf, monthOf, range, weekday } from '../domain/dates.js';
import { activeHabits, CATS, firstDay, isLogged } from '../domain/model.js';
import { averageScore, bestStreak, dayScore, dayStatuses, dayStreak, grade, habitRate, habitStreak, habitStrength, weekScore } from '../domain/score.js';
import { bestDayStreak, levelFor, milestones, xpFor } from '../domain/progress.js';
import { categoryRates, insights, weekdayPattern } from '../domain/insights.js';
import { CAT_VAR, nameOf, Pick, pct } from './bits.jsx';

const heat = (p) => (p <= 0 ? 0 : p < 30 ? 1 : p < 50 ? 2 : p < 65 ? 3 : p < 80 ? 4 : p < 90 ? 5 : 6);

export function Progress({ state, today, openDay, openWeek }) {
  const [days, setDays] = useState(30);
  const first = firstDay(state);
  const from = addDays(today, -(days - 1));
  const x = useMemo(() => {
    const lv = levelFor(xpFor(state));
    return {
      lv, streak: dayStreak(state, today), best: Math.max(bestDayStreak(state, today), dayStreak(state, today)),
      avg: averageScore(state, from, today, today), prev: averageScore(state, addDays(from, -days), addDays(from, -1), today),
      tips: insights(state, today), marks: milestones(state, today),
      cats: categoryRates(state, from, today, today), wd: weekdayPattern(state, from, today, today),
      rows: activeHabits(state).map((h) => ({ h, rate: habitRate(state, h, from, today, today), streak: habitStreak(state, h, today), best: bestStreak(state, h, today), strength: habitStrength(state, h, today) })),
    };
  }, [state, today, days, from]);

  if (!first) return <div className="empty tall"><h1>Nothing to show yet</h1><p>Tick your first habit and your streaks, heatmap and patterns start here.</p></div>;
  const delta = x.prev.n >= 5 && x.avg.n >= 5 ? Math.round(x.avg.avg - x.prev.avg) : null;

  return (
    <div className="progress">
      <header className="page-head"><h1>Progress</h1></header>
      <section className="panel level">
        <div className="level-n"><span>Level</span><b>{x.lv.level}</b></div>
        <div className="level-bar"><p><b>{x.lv.title}</b><span>{x.lv.need - x.lv.into} XP to level {x.lv.level + 1}</span></p>
          <div className="meter" role="progressbar" aria-label="Progress to next level" aria-valuemin={0} aria-valuemax={x.lv.need} aria-valuenow={x.lv.into}><i style={{ transform: `scaleX(${x.lv.into / x.lv.need})` }} /></div></div>
      </section>

      <div className="range-row"><Pick label="Period" value={days} onChange={setDays} options={[[30, '30 days'], [90, '90 days'], [365, 'Year']]} /></div>
      <dl className="tiles">
        <div><dt>Average score</dt><dd>{x.avg.n ? pct(x.avg.avg) : '–'}</dd><dd className="note">{delta === null ? `${x.avg.n} ${x.avg.n === 1 ? 'day' : 'days'} counted` : delta === 0 ? 'Same as the period before' : `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)} from the period before`}</dd></div>
        <div><dt>Current streak</dt><dd>{x.streak}</dd><dd className="note">days at {state.profile.passLine}% or more</dd></div>
        <div><dt>Best streak</dt><dd>{x.best}</dd><dd className="note">days in a row</dd></div>
        <div><dt>Days logged</dt><dd>{Object.values(state.days).filter((d) => isLogged(d) && !d.rest).length}</dd><dd className="note">since {fmt(first, { day: 'numeric', month: 'short', year: 'numeric' })}</dd></div>
      </dl>

      <section className="panel"><h2>What the numbers say</h2>
        {x.tips.length === 0 ? <p className="muted">Patterns appear after about a week of logged days.</p> : (
          <ul className="tips">{x.tips.slice(0, 5).map((t) => {
            const h = t.habitId && state.habits.find((q) => q.id === t.habitId);
            const Icon = t.kind === 'up' || t.kind === 'strong' ? TrendingUp : t.kind === 'down' || t.kind === 'sink' ? TrendingDown : Lightbulb;
            return <li key={t.kind}><Icon size={20} /><div><b>{h ? `${nameOf(h, state.profile)}: ${t.title[0].toLowerCase()}${t.title.slice(1)}` : t.title}</b><p>{t.body}</p></div></li>;
          })}</ul>)}
      </section>

      <Year state={state} today={today} openDay={openDay} />
      <div className="two">
        <Month state={state} today={today} openDay={openDay} />
        <div className="stack">
          <section className="panel"><h2>By weekday</h2><Bars rows={x.wd.map((d, i) => ({ key: d.day, label: DAY_SHORT[i], value: d.avg, note: `${d.day}: ${d.avg === null ? 'no data' : `${pct(d.avg)} over ${d.n} ${d.n === 1 ? 'day' : 'days'}`}` }))} /></section>
          <section className="panel"><h2>By category</h2><Bars rows={CATS.filter((c) => c in x.cats).map((c) => ({ key: c, label: c, value: x.cats[c], color: CAT_VAR[c], note: `${c}: ${pct(x.cats[c])} of its points` }))} /></section>
        </div>
      </div>

      <section className="panel grid-wrap" tabIndex={0} aria-label="Habits table, scrollable"><h2>Habits</h2>
        <table className="habits-table"><thead><tr><th scope="col">Habit</th><th scope="col">Done</th><th scope="col">Rate</th><th scope="col" title="Rises with every rep and fades slowly, so one miss barely dents it">Strength</th><th scope="col">Streak</th><th scope="col">Best</th></tr></thead>
          <tbody>{x.rows.sort((a, b) => b.strength - a.strength).map(({ h, rate, streak, best, strength }) => (
            <tr key={h.id}><th scope="row"><i style={{ background: CAT_VAR[h.cat] }} />{nameOf(h, state.profile)}</th><td className="num">{rate.done}/{rate.due}</td><td className="num">{rate.due ? pct(rate.pct) : '–'}</td>
              <td><span className="mini"><i style={{ transform: `scaleX(${strength / 100})` }} /></span><span className="num">{Math.round(strength)}</span></td><td className="num">{streak}</td><td className="num">{best}</td></tr>))}</tbody></table>
        <p className="muted small">Strength rises with every rep and fades slowly, so one miss barely dents it.</p>
      </section>

      <PastWeeks state={state} today={today} first={first} openWeek={openWeek} />

      <section className="panel"><h2>Milestones <span className="muted">{x.marks.filter((m) => m.done).length} of {x.marks.length}</span></h2>
        <ul className="marks">{x.marks.map((m) => <li key={m.id} className={m.done ? 'done' : ''}>{m.done ? <Trophy size={20} /> : <Lock size={18} />}<div><b>{m.label}</b><p>{m.how}</p>{!m.done && m.need > 1 && <span className="num">{m.have}/{m.need}</span>}</div></li>)}</ul></section>
    </div>
  );
}

function Bars({ rows }) {
  const [note, setNote] = useState(null);
  return (
    <div className="bars-box"><ul className="bars">{rows.map((r) => (
      <li key={r.key} tabIndex={0} aria-label={r.note} onPointerEnter={() => setNote(r.note)} onPointerLeave={() => setNote(null)} onFocus={() => setNote(r.note)} onBlur={() => setNote(null)}>
        <span>{r.label}</span><i><i style={{ transform: `scaleX(${(r.value || 0) / 100})`, background: r.color }} /></i><b className="num">{r.value === null ? '–' : Math.round(r.value)}</b></li>))}</ul>
      <p className="readout" aria-hidden="true">{note || '\u00a0'}</p></div>
  );
}

const sayDay = (state, d, status) => `${fmt(d, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}: ${status === 'logged' || (isLogged(state.days[d]) && !state.days[d].rest) ? `${pct(dayScore(state, d).pct)}, ${grade(dayScore(state, d).pct)}` : status === 'rest' ? 'rest day' : status === 'missed' ? 'missed' : status === 'away' ? 'away, not counted' : 'nothing logged'}`;

function Year({ state, today, openDay }) {
  const from = addDays(mondayOf(today), -52 * 7);
  const days = range(from, today);
  const status = useMemo(() => dayStatuses(state, from, today, today), [state, from, today]);
  const [hot, setHot] = useState(null);
  const S = 14;
  const months = days.filter((d) => weekday(d) === 1 && Number(d.slice(8)) <= 7);
  const at = (e) => { const d = e.target.dataset?.d; setHot(d || null); };
  return (
    <section className="panel"><div className="panel-head"><h2>The year</h2><p className="readout" aria-live="off">{hot ? sayDay(state, hot, status.get(hot)) : 'Point at a day, or click to open it'}</p></div>
      <div className="year-scroll" ref={(el) => { if (el && !el.dataset.set) { el.scrollLeft = el.scrollWidth; el.dataset.set = 1; } }}>
        <svg viewBox={`0 0 ${53 * S + 30} ${7 * S + 20}`} role="img" aria-label="Heatmap of daily scores for the past year. The month calendar below has the same days as buttons." onPointerMove={at} onPointerLeave={() => setHot(null)} onClick={(e) => e.target.dataset?.d && openDay(e.target.dataset.d)}>
          {months.map((d) => <text key={d} x={30 + Math.floor(diffDays(from, d) / 7) * S} y={11}>{fmt(d, { month: 'short' })}</text>)}
          {['Mon', 'Wed', 'Fri'].map((t, i) => <text key={t} x={0} y={18 + i * 2 * S + 10}>{t}</text>)}
          {days.map((d, i) => <rect key={d} data-d={d} x={30 + Math.floor(i / 7) * S} y={18 + (i % 7) * S} width={S - 2} height={S - 2} rx={2} className={`h${isLogged(state.days[d]) && !state.days[d].rest ? heat(dayScore(state, d).pct) : 0}${state.days[d]?.rest ? ' rest' : ''}${d === hot ? ' hot' : ''}`} />)}
        </svg></div>
      <p className="scale" aria-hidden="true">Less {[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} className={`h${i}`} />)} More</p>
    </section>
  );
}

function Month({ state, today, openDay }) {
  const [m, setM] = useState(monthOf(today));
  const start = `${m}-01`, next = addDays(start, 32).slice(0, 7), end = addDays(`${next}-01`, -1);
  return (
    <section className="panel month"><div className="panel-head"><h2>{fmt(start, { month: 'long', year: 'numeric' })}</h2><div className="row">
      <button className="icon-btn" aria-label="Previous month" onClick={() => setM(monthOf(addDays(start, -1)))}><ChevronLeft size={18} /></button>
      <button className="icon-btn" aria-label="Next month" disabled={m >= monthOf(today)} onClick={() => setM(next)}><ChevronRight size={18} /></button></div></div>
      <div className="cal">{DAY_SHORT.map((d) => <span key={d}>{d}</span>)}
        {range(start, end).map((d, i) => {
          const e = state.days[d], on = isLogged(e) && !e.rest, p = on ? dayScore(state, d).pct : 0;
          return <button key={d} disabled={d > today} style={i === 0 ? { gridColumnStart: weekday(d) } : undefined} className={`h${on ? heat(p) : 0}${d === today ? ' is-today' : ''}`} onClick={() => openDay(d)}
            aria-label={`${fmt(d, { day: 'numeric', month: 'long' })}${e?.rest ? ', rest day' : on ? `, ${pct(p)}, ${grade(p)}` : ''}`}><span>{Number(d.slice(8))}</span><b>{e?.rest ? 'Rest' : on ? grade(p) : ''}</b></button>;
        })}</div>
    </section>
  );
}

function PastWeeks({ state, today, first, openWeek }) {
  const [all, setAll] = useState(false);
  const weeks = useMemo(() => range(mondayOf(first), addDays(mondayOf(today), -7)).filter((d) => weekday(d) === 1).reverse().map((m) => ({ m, ...weekScore(state, m, today) })).filter((w) => w.hasData), [state, today, first]);
  if (!weeks.length) return null;
  return (
    <section className="panel"><h2>Past weeks</h2><ul className="weeks">{(all ? weeks : weeks.slice(0, 8)).map((w) => (
      <li key={w.m}><button onClick={() => openWeek(w.m)}><b className="grade" data-g={grade(w.pct)}>{grade(w.pct)}</b><span>{fmt(w.m, { day: 'numeric', month: 'short' })} to {fmt(addDays(w.m, 6), { day: 'numeric', month: 'short', year: w.m.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric' })}</span><i className="mini"><i style={{ transform: `scaleX(${w.pct / 100})` }} /></i><span className="num">{pct(w.pct)}</span></button></li>))}</ul>
      {weeks.length > 8 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${weeks.length}`}</button>}
    </section>
  );
}
