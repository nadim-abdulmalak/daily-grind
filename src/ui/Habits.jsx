import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, EyeOff, Pencil, Plus, RotateCcw } from 'lucide-react';
import { DAY_NAMES, DAY_SHORT } from '../domain/dates.js';
import { activeGoals, activeHabits, CATS, EVERY_DAY, makeGoal, makeHabit, moveHabit, saveGoal, saveHabit, SLOTS } from '../domain/model.js';
import { parseQuickAdd } from '../domain/quickadd.js';
import { amount, CAT_VAR, nameOf, Pick, Pips, Sheet, Toggle } from './bits.jsx';

export const daysText = (days) => (days.length === 7 ? 'Every day' : days.join() === '1,2,3,4,5' ? 'Weekdays' : days.join() === '6,7' ? 'Weekends' : days.map((d) => DAY_SHORT[d - 1]).join(', '));
const summary = (h) => [h.type === 'count' && amount(h.target, h.unit), daysText(h.days), h.slot !== 'any' && SLOTS.find((s) => s.id === h.slot).label].filter(Boolean).join(' · ');

export function QuickAdd({ onSave }) {
  const [text, setText] = useState('');
  const p = useMemo(() => (text.trim() ? parseQuickAdd(text) : null), [text]);
  return (
    <form className="quick" onSubmit={(e) => { e.preventDefault(); if (p?.label) { onSave(makeHabit(p)); setText(''); } }}>
      <div className="quick-in"><input aria-label="Add a habit" placeholder="Read 20 min weekday evenings !!!" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn primary" disabled={!p?.label}><Plus size={18} />Add</button></div>
      <p className="muted small">{p?.label ? <><b>{p.label}</b> · {summary(makeHabit(p))} · {p.cat} · weight {p.w}</> : 'Type it how you\'d say it. An amount, days, a time of day and ! to !!! for weight are all understood.'}</p>
    </form>
  );
}

export function Habits({ state, today, update, onEdit, onEditGoal }) {
  const list = activeHabits(state), goals = activeGoals(state);
  const old = state.habits.filter((h) => h.archived), oldGoals = state.goals.filter((g) => g.archived);
  const total = list.reduce((a, h) => a + (h.w * h.days.length) / 7, 0);
  return (
    <div className="manage">
      <header className="page-head"><div><h1>Habits</h1><p>{list.length} active. Edits apply from today and never change past scores.</p></div></header>
      <section className="panel"><QuickAdd onSave={(h) => update((s) => saveHabit(s, h, today), `${h.label} added`)} /></section>
      <section className="panel">
        <ul className="manage-list">{list.map((h, i) => (
          <li key={h.id}><i className="tick" style={{ background: CAT_VAR[h.cat] }} />
            <button className="manage-main" onClick={() => onEdit(h)}><b>{nameOf(h, state.profile)}{h.private && <EyeOff size={14} aria-label="Private" />}</b><span>{h.cat} · {summary(h)}</span></button>
            <Pips w={h.w} /><span className="num share" title="Share of an average day">{total ? Math.round(((h.w * h.days.length) / 7 / total) * 100) : 0}%</span>
            <span className="row tight"><button className="icon-btn" disabled={i === 0} aria-label={`Move ${nameOf(h, state.profile)} up`} onClick={() => update((s) => moveHabit(s, h.id, -1, today))}><ArrowUp size={16} /></button>
              <button className="icon-btn" disabled={i === list.length - 1} aria-label={`Move ${nameOf(h, state.profile)} down`} onClick={() => update((s) => moveHabit(s, h.id, 1, today))}><ArrowDown size={16} /></button></span></li>))}</ul>
        {!list.length && <p className="muted">No active habits. Add one above.</p>}
      </section>

      <section className="panel"><div className="panel-head"><h2>Weekly goals</h2><button className="btn small" onClick={() => onEditGoal(null)}><Plus size={16} />Add goal</button></div>
        <ul className="manage-list">{goals.map((g) => <li key={g.id}><button className="manage-main" onClick={() => onEditGoal(g)}><b>{g.label}</b><span>{g.target} {g.target === 1 ? 'time' : 'times'} a week{g.habitId ? `, counted from ${nameOf(state.habits.find((h) => h.id === g.habitId) || { label: 'a habit' }, state.profile)}` : ''}</span></button><Pencil size={16} aria-hidden="true" /></li>)}</ul>
        {!goals.length && <p className="muted">None yet. Goals are 30% of your week score.</p>}</section>

      {old.length + oldGoals.length > 0 && <details className="panel"><summary>Archived ({old.length + oldGoals.length})</summary><ul className="manage-list">
        {old.map((h) => <li key={h.id}><span className="manage-main"><b>{nameOf(h, state.profile)}</b><span>{h.cat}</span></span><button className="btn small" onClick={() => update((s) => saveHabit(s, { ...h, archived: false }, today), `${nameOf(h, state.profile)} restored`)}><RotateCcw size={15} />Restore</button></li>)}
        {oldGoals.map((g) => <li key={g.id}><span className="manage-main"><b>{g.label}</b><span>Weekly goal</span></span><button className="btn small" onClick={() => update((s) => saveGoal(s, { ...g, archived: false }), `${g.label} restored`)}><RotateCcw size={15} />Restore</button></li>)}</ul></details>}
    </div>
  );
}

export function HabitSheet({ habit, onSave, onClose }) {
  const [h, setH] = useState(() => ({ ...habit, target: String(habit.target), step: String(habit.step) }));
  const set = (p) => setH((x) => ({ ...x, ...p }));
  const n = (t) => Number(String(t).replace(',', '.'));
  const bad = !h.label.trim() ? 'Give it a name.' : h.type === 'count' && !(n(h.target) > 0) ? 'The daily amount must be more than 0.' : h.type === 'count' && !(n(h.step) > 0) ? 'The step must be more than 0.' : !h.days.length ? 'Pick at least one day.' : null;
  const [tried, setTried] = useState(false);
  return (
    <Sheet title={habit.u ? 'Edit habit' : 'New habit'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (bad) return setTried(true); onSave(makeHabit({ ...h, target: n(h.target), step: n(h.step) })); }}>
        <label className="field"><span>Name</span><input data-focus={h.label ? undefined : true} value={h.label} maxLength={120} onChange={(e) => set({ label: e.target.value })} /></label>
        <div className="field"><span>Weight</span><Pick label="Weight" value={h.w} onChange={(w) => set({ w })} options={[[1, 'Light'], [2, 'Solid'], [3, 'Heavy']]} /></div>
        <div className="field"><span>Category</span><Pick label="Category" value={h.cat} onChange={(cat) => set({ cat })} options={CATS.map((c) => [c, c])} /></div>
        <div className="field"><span>When</span><Pick label="When" value={h.slot} onChange={(slot) => set({ slot })} options={SLOTS.map((s) => [s.id, s.label])} /></div>
        <div className="field"><span>Track</span><Pick label="Track" value={h.type} onChange={(type) => set({ type })} options={[['check', 'Done or not'], ['count', 'An amount']]} /></div>
        {h.type === 'count' && <div className="thirds">
          <label className="field"><span>Per day</span><input inputMode="decimal" value={h.target} onChange={(e) => set({ target: e.target.value })} /></label>
          <label className="field"><span>Unit</span><input maxLength={16} placeholder="min" value={h.unit} onChange={(e) => set({ unit: e.target.value })} /></label>
          <label className="field"><span>Each tap adds</span><input inputMode="decimal" value={h.step} onChange={(e) => set({ step: e.target.value })} /></label></div>}
        {h.type === 'count' && h.unit === 'min' && <p className="muted small">Habits in "min" get a timer on Today.</p>}
        <div className="field"><span>Days</span><div className="days" role="group" aria-label="Days">{EVERY_DAY.map((d) => <button type="button" key={d} aria-pressed={h.days.includes(d)} aria-label={DAY_NAMES[d - 1]} onClick={() => set({ days: h.days.includes(d) ? h.days.filter((x) => x !== d) : [...h.days, d].sort() })}>{DAY_SHORT[d - 1][0]}</button>)}</div></div>
        <Toggle checked={h.private} onChange={(p) => set({ private: p })}>Private: hide the name in discreet mode</Toggle>
        {tried && bad && <p className="error" role="alert">{bad}</p>}
        <footer>{habit.u > 0 && <button type="button" className="btn danger" onClick={() => onSave({ ...habit, archived: true })}>Archive</button>}<span className="grow" /><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary">Save</button></footer>
      </form>
    </Sheet>
  );
}

export function GoalSheet({ goal, state, onSave, onClose }) {
  const [g, setG] = useState(() => goal || { ...makeGoal({ label: 'x' }), label: '', target: 3 });
  const known = !!goal;
  return (
    <Sheet title={known ? 'Edit weekly goal' : 'New weekly goal'} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); if (g.label.trim()) onSave(makeGoal(g)); }}>
        <label className="field"><span>Name</span><input data-focus={g.label ? undefined : true} value={g.label} maxLength={120} placeholder="Gym sessions" onChange={(e) => setG({ ...g, label: e.target.value })} /></label>
        <div className="field"><span>Times a week</span><Pick label="Times a week" value={g.target} onChange={(target) => setG({ ...g, target })} options={[...new Set([1, 2, 3, 4, 5, 6, 7, g.target])].map((n) => [n, String(n)])} /></div>
        <label className="field"><span>Count it from</span><select value={g.habitId || ''} onChange={(e) => setG({ ...g, habitId: e.target.value || null })}><option value="">I'll count it myself</option>{activeHabits(state).map((h) => <option key={h.id} value={h.id}>Days I finish: {nameOf(h, state.profile)}</option>)}</select></label>
        <footer>{known && <button type="button" className="btn danger" onClick={() => onSave({ ...goal, archived: true })}>Archive</button>}<span className="grow" /><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!g.label.trim()}>Save</button></footer>
      </form>
    </Sheet>
  );
}
