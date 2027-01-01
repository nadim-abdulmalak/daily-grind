import { addDays, mondayOf, weekday } from './dates.js';
import { emptyDay, emptyWeek, isDue, livePlan, weekPlanFor } from './model.js';
import { starterState } from './starter.js';

export const SAMPLE_DAYS = 84;

// A fixed sequence, so the demo looks the same to everyone on a given day.
const sequence = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
};

/** Twelve invented weeks that slowly improve, for `?demo`. Today is left half done. */
export function sampleState(today) {
  const next = sequence(20261);
  const s = starterState(addDays(today, -SAMPLE_DAYS), 'Demo');
  for (let i = SAMPLE_DAYS; i >= 0; i--) {
    const iso = addDays(today, -i);
    const d = emptyDay();
    const keen = 0.62 + 0.3 * (1 - i / SAMPLE_DAYS) - (weekday(iso) > 5 ? 0.1 : 0);
    s.habits.filter((h) => isDue(h, iso)).forEach((h, k) => {
      const roll = next();
      const share = roll < keen ? 1 : roll < keen + 0.2 ? 0.5 : 0;
      if (i === 0 && k > 2) return;
      const amount = h.type === 'count' ? Math.round((h.target * share) / h.step) * h.step : Number(share === 1);
      if (amount > 0) d.v[h.id] = amount;
    });
    d.plan = livePlan(s, iso);
    d.mood = 3 + Math.round(next() * 2);
    d.energy = 2 + Math.round(next() * 3);
    s.days[iso] = d;
  }
  for (let m = mondayOf(addDays(today, -SAMPLE_DAYS)); m <= today; m = addDays(m, 7)) {
    const w = emptyWeek();
    s.goals.forEach((g) => { w.g[g.id] = m === mondayOf(today) ? 1 : 2 + Math.round(next()); });
    w.plan = weekPlanFor(s, m, today);
    s.weeks[m] = w;
  }
  return s;
}
