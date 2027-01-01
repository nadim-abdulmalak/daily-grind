import { mondayOf, range, weekday } from './dates.js';
import { activeHabits, firstDay, isLogged } from './model.js';
import { dayScore, dayStreak, bestStreak } from './score.js';

const TITLES = [[1, 'Cold start'], [3, 'Warming up'], [6, 'Showing up'], [10, 'In rhythm'], [15, 'Hard to stop'], [21, 'Iron routine'], [28, 'Relentless'], [36, 'Forged']];

/** Ten points per unit of weight finished, plus a bonus for S days. Never goes down for missing. */
export function xpFor(s) {
  let xp = 0;
  for (const iso of Object.keys(s.days)) {
    if (!isLogged(s.days[iso])) continue;
    const { got, pct } = dayScore(s, iso);
    xp += Math.round(got * 10) + (pct >= 90 ? 50 : 0);
  }
  return xp;
}
const xpAt = (level) => 150 * (level - 1) * level; // total XP needed to reach a level
export function levelFor(xp) {
  let level = 1;
  while (xp >= xpAt(level + 1)) level++;
  const from = xpAt(level), to = xpAt(level + 1);
  return { level, title: [...TITLES].reverse().find(([l]) => level >= l)[1], xp, into: xp - from, need: to - from };
}

export function bestDayStreak(s, today) {
  const first = firstDay(s);
  if (!first) return 0;
  let best = 0, run = 0;
  for (const d of range(first, today)) {
    if (s.days[d]?.rest) continue;
    if (isLogged(s.days[d]) && dayScore(s, d).pct >= s.profile.passLine) best = Math.max(best, ++run);
    else if (d !== today) run = 0;
  }
  return best;
}

export function milestones(s, today) {
  const logged = Object.keys(s.days).filter((d) => isLogged(s.days[d]) && !s.days[d].rest).sort();
  const scores = logged.map((d) => dayScore(s, d).pct);
  const best = Math.max(bestDayStreak(s, today), dayStreak(s, today));
  const topHabit = Math.max(0, ...activeHabits(s).map((h) => bestStreak(s, h, today)));
  const sDays = scores.filter((p) => p >= 90).length;
  const perfectWeeks = new Map();
  logged.forEach((d, i) => { if (scores[i] >= s.profile.passLine) perfectWeeks.set(mondayOf(d), (perfectWeeks.get(mondayOf(d)) || 0) + 1); });
  const comeback = logged.some((d, i) => i > 0 && range(logged[i - 1], d).length > 8);
  const mondays = logged.filter((d, i) => weekday(d) === 1 && scores[i] >= 80).length;
  const m = (id, label, how, have, need) => ({ id, label, how, have: Math.min(have, need), need, done: have >= need });
  return [
    m('first', 'Day one', 'Log your first day', logged.length, 1),
    m('back', 'Came back', 'Return after a week or more away', comeback ? 1 : 0, 1),
    m('s1', 'S-tier', 'Score 90% or more in a day', sDays, 1),
    m('streak7', 'Full week', '7 days in a row above your pass line', best, 7),
    m('habit21', 'Three weeks deep', 'Keep one habit going 21 times in a row', topHabit, 21),
    m('monday', 'Mondays too', 'Score 80% or more on 5 Mondays', mondays, 5),
    m('perfect', 'Clean sweep', 'Finish all 7 days of a week above your pass line', Math.max(0, ...perfectWeeks.values()), 7),
    m('d30', 'Thirty logged', 'Log 30 days', logged.length, 30),
    m('streak30', 'Month of iron', '30 days in a row above your pass line', best, 30),
    m('s25', 'Twenty-five S days', 'Score 90% or more 25 times', sDays, 25),
    m('d100', 'Hundred club', 'Log 100 days', logged.length, 100),
    m('d365', 'A year of grind', 'Log 365 days', logged.length, 365),
  ];
}
