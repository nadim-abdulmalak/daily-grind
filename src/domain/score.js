import { addDays, diffDays, mondayOf, range, weekDates } from './dates.js';
import { firstDay, isDue, isLogged, planFor, weekPlanFor } from './model.js';

export const GRADES = [['S', 90], ['A', 80], ['B', 65], ['C', 50], ['D', 30], ['F', 0]];
export const grade = (p) => GRADES.find(([, min]) => p >= min)?.[0] ?? 'F';
export const WEIGHTS = { daily: 0.7, weekly: 0.3 };
/** This many silent days in a row reads as time away, not as a week of zeros. */
export const BREAK_AFTER = 7;

const part = (value, target) => Math.min(1, (value || 0) / (target || 1));

export function dayScore(s, iso) {
  const plan = planFor(s, iso);
  const v = s.days[iso]?.v || {};
  const total = plan.reduce((a, [, w]) => a + w, 0);
  const got = plan.reduce((a, [id, w, t]) => a + w * part(v[id], t), 0);
  const done = plan.filter(([id, , t]) => part(v[id], t) >= 1).length;
  return { pct: total ? (got / total) * 100 : 0, got, total, done, count: plan.length };
}

export const goalCount = (s, iso, goal) => {
  const m = mondayOf(iso);
  if (!goal.habitId) return s.weeks[m]?.g[goal.id] || 0;
  return weekDates(m).filter((d) => {
    const row = planFor(s, d).find(([id]) => id === goal.habitId);
    const h = s.habits.find((x) => x.id === goal.habitId);
    const v = s.days[d]?.v[goal.habitId] || 0;
    return v > 0 && part(v, row?.[2] ?? h?.target ?? 1) >= 1;
  }).length;
};

/**
 * What each day in a range means for averages:
 * logged, missed, rest, away (part of a long silence) or before (not started).
 */
export function dayStatuses(s, from, to, today) {
  const first = firstDay(s);
  const out = new Map();
  if (!first) { for (const d of range(from, to)) out.set(d, 'before'); return out; }
  // Look past both ends so a break that crosses the edge is still seen whole.
  const lo = first < from ? addDays(from, -BREAK_AFTER) : from;
  const days = range(lo < first ? first : lo, to < today ? (addDays(to, BREAK_AFTER) < today ? addDays(to, BREAK_AFTER) : today) : today);
  let run = [];
  const flush = () => { const k = run.length >= BREAK_AFTER ? 'away' : 'missed'; run.forEach((d) => out.set(d, k)); run = []; };
  for (const d of days) {
    const e = s.days[d];
    if (isLogged(e)) { flush(); out.set(d, e.rest ? 'rest' : 'logged'); }
    else if (d === today) { flush(); out.set(d, 'today'); }
    else run.push(d);
  }
  flush();
  for (const d of range(from, to)) if (!out.has(d)) out.set(d, d > today ? 'future' : 'before');
  for (const d of [...out.keys()]) if (d < from || d > to) out.delete(d);
  return out;
}

/** Average over days that count. Today only counts once something is logged. */
export function averageScore(s, from, to, today) {
  let sum = 0, n = 0;
  for (const [d, k] of dayStatuses(s, from, to, today)) {
    if (k === 'logged') { sum += dayScore(s, d).pct; n++; } else if (k === 'missed') n++;
  }
  return { avg: n ? sum / n : 0, n };
}

export function weekScore(s, iso, today) {
  const dates = weekDates(iso);
  const { avg, n } = averageScore(s, dates[0], dates[6], today);
  const plan = weekPlanFor(s, iso, today);
  const goals = plan.map(([id, target]) => {
    const goal = s.goals.find((g) => g.id === id) || { id, label: 'Removed goal', habitId: null };
    const count = goalCount(s, iso, goal);
    return { goal, target, count, part: part(count, target) };
  });
  const goalPct = goals.length ? (goals.reduce((a, g) => a + g.part, 0) / goals.length) * 100 : 0;
  const pct = goals.length ? avg * WEIGHTS.daily + goalPct * WEIGHTS.weekly : avg;
  return { pct, avg, goalPct, goals, days: n, hasData: n > 0 || goals.some((g) => g.count > 0) };
}

/** Days in a row at or above the pass line. An unfinished today never breaks it; rest days are skipped. */
export function dayStreak(s, today) {
  const pass = s.profile.passLine;
  const ok = (d) => isLogged(s.days[d]) && dayScore(s, d).pct >= pass;
  let n = !s.days[today]?.rest && ok(today) ? 1 : 0;
  for (let d = addDays(today, -1); ; d = addDays(d, -1)) {
    if (s.days[d]?.rest) continue;
    if (!ok(d)) break;
    n++;
  }
  return n;
}

const isDone = (s, habit, d) => {
  const e = s.days[d];
  if (!e) return false;
  const row = e.plan?.find(([id]) => id === habit.id);
  return part(e.v[habit.id], row?.[2] ?? habit.target) >= 1;
};
/** The day's own plan says whether a habit was due; otherwise today's schedule does. */
const wasDue = (s, habit, d) => (s.days[d]?.plan ? s.days[d].plan.some(([id]) => id === habit.id) : isDue(habit, d));

export function habitStreak(s, habit, today) {
  const first = firstDay(s);
  if (!first) return 0;
  let n = isDone(s, habit, today) ? 1 : 0;
  for (let d = addDays(today, -1); d >= first; d = addDays(d, -1)) {
    if (s.days[d]?.rest) continue;
    if (isDone(s, habit, d)) n++;
    else if (wasDue(s, habit, d)) break;
  }
  return n;
}

export function bestStreak(s, habit, today) {
  const first = firstDay(s);
  if (!first) return 0;
  let best = 0, run = 0;
  for (const d of range(first, today)) {
    if (s.days[d]?.rest) continue;
    if (isDone(s, habit, d)) best = Math.max(best, ++run);
    else if (d !== today && wasDue(s, habit, d)) run = 0;
  }
  return best;
}

export function habitRate(s, habit, from, to, today) {
  let due = 0, done = 0;
  for (const [d, k] of dayStatuses(s, from, to, today)) {
    if (k !== 'logged' && k !== 'missed') continue;
    if (habit.since && d < habit.since && !s.days[d]?.plan) continue;
    if (!wasDue(s, habit, d)) continue;
    if (d === today && !isDone(s, habit, d)) continue;
    due++;
    if (isDone(s, habit, d)) done++;
  }
  return { due, done, pct: due ? (done / due) * 100 : 0 };
}

/** 0–100. Rises with every rep and fades slowly, so one miss dents it instead of zeroing it. */
export function habitStrength(s, habit, today) {
  const first = firstDay(s);
  if (!first) return 0;
  const from = diffDays(first, today) > 180 ? addDays(today, -180) : first;
  const perWeek = habit.days.length / 7;
  const keep = 0.5 ** (Math.sqrt(perWeek) / 13);
  let x = 0;
  for (const d of range(from, today)) {
    if (s.days[d]?.rest || !wasDue(s, habit, d)) continue;
    const done = isDone(s, habit, d);
    if (d === today && !done) continue;
    x = x * keep + (done ? 1 - keep : 0);
  }
  return x * 100;
}

/** Missed on its last due day and still open today: the one to protect. */
export function slipping(s, habit, today) {
  const first = firstDay(s);
  if (!first || isDone(s, habit, today) || !isDue(habit, today)) return false;
  for (let d = addDays(today, -1), i = 0; d >= first && i < 14; d = addDays(d, -1), i++) {
    if (s.days[d]?.rest || !wasDue(s, habit, d)) continue;
    return !isDone(s, habit, d) && habitRate(s, habit, addDays(today, -30), addDays(today, -1), today).done > 0;
  }
  return false;
}

/** Fewest remaining habits that lift the day to the next grade. */
export function pathToNext(s, iso) {
  const { pct, got, total } = dayScore(s, iso);
  const next = [...GRADES].reverse().find(([, min]) => min > pct + 1e-9);
  const target = next ? next : pct < 100 - 1e-9 ? ['100%', 100] : null;
  if (!target || !total) return null;
  const v = s.days[iso]?.v || {};
  const left = planFor(s, iso)
    .map(([id, w, t]) => ({ id, gain: w * (1 - part(v[id], t)) }))
    .filter((x) => x.gain > 0)
    .sort((a, b) => b.gain - a.gain);
  let need = (target[1] / 100) * total - got;
  const picks = [];
  for (const x of left) { if (need <= 1e-9) break; picks.push(x.id); need -= x.gain; }
  return { grade: target[0], at: target[1], picks };
}

export { isDone, wasDue };
