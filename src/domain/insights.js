import { addDays, DAY_NAMES, weekday } from './dates.js';
import { activeHabits, planFor } from './model.js';
import { averageScore, dayScore, dayStatuses, habitRate, isDone, wasDue } from './score.js';

const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const r = Math.round;

/** The day's score with one habit left out, so a habit can't take credit for its own points. */
function scoreWithout(s, iso, habitId) {
  const v = s.days[iso]?.v || {};
  let got = 0, total = 0;
  for (const [id, w, t] of planFor(s, iso)) {
    if (id === habitId) continue;
    total += w; got += w * Math.min(1, (v[id] || 0) / t);
  }
  return total ? (got / total) * 100 : 0;
}

export function weekdayPattern(s, from, to, today) {
  const by = Array.from({ length: 7 }, () => []);
  for (const [d, k] of dayStatuses(s, from, to, today)) {
    if (k === 'logged' && d !== today) by[weekday(d) - 1].push(dayScore(s, d).pct);
    else if (k === 'missed') by[weekday(d) - 1].push(0);
  }
  return by.map((a, i) => ({ day: DAY_NAMES[i], n: a.length, avg: a.length ? mean(a) : null }));
}

export function categoryRates(s, from, to, today) {
  const out = {};
  for (const [d, k] of dayStatuses(s, from, to, today)) {
    if (k !== 'logged') continue;
    const v = s.days[d].v;
    for (const [id, w, t] of planFor(s, d)) {
      const cat = s.habits.find((h) => h.id === id)?.cat;
      if (!cat) continue;
      const c = (out[cat] ||= { got: 0, total: 0 });
      c.total += w; c.got += w * Math.min(1, (v[id] || 0) / t);
    }
  }
  return Object.fromEntries(Object.entries(out).map(([c, x]) => [c, (x.got / x.total) * 100]));
}

/**
 * Plain-language findings, strongest first. Every rule has a minimum sample,
 * and nothing here claims cause: it only says what happened together.
 */
export function insights(s, today, days = 90) {
  const from = addDays(today, -days);
  const out = [];
  const habits = activeHabits(s);
  const loggedDays = [...dayStatuses(s, from, addDays(today, -1), today)].filter(([, k]) => k === 'logged').map(([d]) => d);
  if (loggedDays.length < 7) return out;

  const recent = averageScore(s, addDays(today, -14), addDays(today, -1), today);
  const before = averageScore(s, addDays(today, -28), addDays(today, -15), today);
  if (recent.n >= 7 && before.n >= 7 && Math.abs(recent.avg - before.avg) >= 5) {
    const up = recent.avg > before.avg;
    out.push({ kind: up ? 'up' : 'down', rank: 5 + Math.abs(recent.avg - before.avg) / 5,
      title: up ? `Up ${r(recent.avg - before.avg)} points in two weeks` : `Down ${r(before.avg - recent.avg)} points in two weeks`,
      body: `Your last 14 days average ${r(recent.avg)}%. The 14 before that averaged ${r(before.avg)}%.` });
  }

  const wd = weekdayPattern(s, from, today, today).filter((x) => x.n >= 3);
  if (wd.length >= 5) {
    const lo = wd.reduce((a, b) => (b.avg < a.avg ? b : a)), hi = wd.reduce((a, b) => (b.avg > a.avg ? b : a));
    if (hi.avg - lo.avg >= 12) out.push({ kind: 'pattern', rank: (hi.avg - lo.avg) / 6,
      title: `${lo.day} is your weak spot`,
      body: `${lo.day}s average ${r(lo.avg)}%, against ${r(hi.avg)}% on ${hi.day}s. Consider scheduling less on ${lo.day}s.` });
  }

  let key = null;
  for (const h of habits) {
    const w = [], wo = [];
    for (const d of loggedDays) if (wasDue(s, h, d)) (isDone(s, h, d) ? w : wo).push(scoreWithout(s, d, h.id));
    if (w.length < 8 || wo.length < 8) continue;
    const gap = mean(w) - mean(wo);
    if (gap >= 10 && (!key || gap > key.gap)) key = { h, gap, w: mean(w), wo: mean(wo) };
  }
  if (key) out.push({ kind: 'key', rank: key.gap / 5, habitId: key.h.id,
    title: 'Good days include this one',
    body: `On days you do it, everything else averages ${r(key.w)}%. On days you don't, ${r(key.wo)}%. It may be worth doing first.` });

  const rates = habits.map((h) => ({ h, ...habitRate(s, h, addDays(today, -30), addDays(today, -1), today) })).filter((x) => x.due >= 10);
  const sink = rates.filter((x) => x.pct < 35).sort((a, b) => a.pct - b.pct || b.h.w - a.h.w)[0];
  if (sink) out.push({ kind: 'sink', rank: 6, habitId: sink.h.id,
    title: 'This one keeps slipping',
    body: `Done ${sink.done} of ${sink.due} times in 30 days. Make it smaller, move it to fewer days, or archive it.` });

  const all30 = averageScore(s, addDays(today, -30), addDays(today, -1), today);
  if (habits.length >= 12 && all30.n >= 14 && all30.avg < 55) out.push({ kind: 'load', rank: 7,
    title: `${habits.length} habits may be too many right now`,
    body: `You're averaging ${r(all30.avg)}%. Archiving the few you care about least would leave more room for the rest.` });

  const hi = [], lo = [];
  for (const d of loggedDays) { const e = s.days[d].energy; if (e >= 4) hi.push(dayScore(s, d).pct); else if (e && e <= 2) lo.push(dayScore(s, d).pct); }
  if (hi.length >= 5 && lo.length >= 5 && Math.abs(mean(hi) - mean(lo)) >= 10) out.push({ kind: 'energy', rank: 4,
    title: 'Energy and score move together',
    body: `High-energy days average ${r(mean(hi))}%, low-energy days ${r(mean(lo))}%.` });

  const strong = rates.filter((x) => x.pct >= 85).sort((a, b) => b.pct - a.pct)[0];
  if (strong) out.push({ kind: 'strong', rank: 3, habitId: strong.h.id, title: 'This one is locked in', body: `Done ${strong.done} of ${strong.due} times in 30 days.` });

  return out.sort((a, b) => b.rank - a.rank);
}
