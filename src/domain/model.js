import { isISO, mondayOf, weekday } from './dates.js';

export const CATS = ['Body', 'Mind', 'Academic', 'Habits'];
export const SLOTS = [
  { id: 'morning', label: 'Morning', from: 5 },
  { id: 'afternoon', label: 'Afternoon', from: 12 },
  { id: 'evening', label: 'Evening', from: 18 },
  { id: 'any', label: 'Any time', from: 0 },
];
export const THEMES = ['grind', 'glow', 'paper'];
export const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

let n = 0;
export const uid = (p) => `${p}_${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const num = (v, lo, hi, dflt) => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : dflt;
};
const str = (v, max, dflt = '') => (typeof v === 'string' ? v.slice(0, max) : dflt);

export const makeHabit = (h = {}) => {
  const type = h.type === 'count' ? 'count' : 'check';
  const days = Array.isArray(h.days) ? [...new Set(h.days.map(Number))].filter((d) => d >= 1 && d <= 7).sort() : [];
  return {
    id: String(h.id || uid('h')),
    label: str(h.label, 120).trim() || 'New habit',
    w: Math.round(num(h.w, 1, 3, 2)),
    cat: CATS.includes(h.cat) ? h.cat : 'Habits',
    slot: SLOTS.some((s) => s.id === h.slot) ? h.slot : 'any',
    type,
    target: type === 'count' ? num(h.target, 0.1, 1e6, 1) : 1,
    unit: type === 'count' ? str(h.unit, 16) : '',
    step: type === 'count' ? num(h.step, 0.01, 1e6, 1) : 1,
    days: days.length ? days : EVERY_DAY,
    private: !!h.private,
    since: isISO(h.since) ? h.since : null,
    archived: !!h.archived,
    order: num(h.order, -1e9, 1e9, 0),
    u: num(h.u, 0, 1e15, 0),
  };
};

export const makeGoal = (g = {}) => ({
  id: String(g.id || uid('g')),
  label: str(g.label, 120).trim() || 'New goal',
  target: Math.round(num(g.target, 1, 99, 1)),
  habitId: g.habitId ? String(g.habitId) : null,
  archived: !!g.archived,
  order: num(g.order, -1e9, 1e9, 0),
  u: num(g.u, 0, 1e15, 0),
});

export const emptyState = () => ({
  v: 1,
  profile: { name: '', theme: 'grind', passLine: 75, discreet: false, onboarded: false, u: 0 },
  habits: [],
  goals: [],
  days: {},
  weeks: {},
});

export const emptyDay = () => ({ v: {}, t: {}, plan: null, note: '', mood: 0, energy: 0, rest: false, u: 0 });
export const emptyWeek = () => ({ g: {}, t: {}, plan: null, win: '', fix: '', focus: '', u: 0 });

/** Anything read from disk, a file or the network goes through here first. */
export function normalizeState(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;
  const p = raw.profile || {};
  s.profile = {
    name: str(p.name, 40),
    theme: THEMES.includes(p.theme) ? p.theme : 'grind',
    passLine: num(p.passLine, 30, 100, 75),
    discreet: !!p.discreet,
    onboarded: !!p.onboarded,
    u: num(p.u, 0, 1e15, 0),
  };
  const unique = (list, make) => {
    const seen = new Map();
    for (const x of Array.isArray(list) ? list : []) if (x && typeof x === 'object') { const m = make(x); seen.set(m.id, m); }
    return [...seen.values()];
  };
  s.habits = unique(raw.habits, makeHabit);
  s.goals = unique(raw.goals, makeGoal);
  const numMap = (o) => Object.fromEntries(
    Object.entries(o && typeof o === 'object' ? o : {}).filter(([, v]) => Number.isFinite(v) && v >= 0),
  );
  for (const [iso, d] of Object.entries(raw.days || {})) {
    if (!isISO(iso) || !d || typeof d !== 'object') continue;
    s.days[iso] = {
      v: numMap(d.v), t: numMap(d.t),
      plan: Array.isArray(d.plan)
        ? d.plan.filter((r) => Array.isArray(r) && r.length >= 3).map(([id, w, target]) => [String(id), num(w, 1, 3, 1), num(target, 0.1, 1e6, 1)])
        : null,
      note: str(d.note, 4000), mood: num(d.mood, 0, 5, 0), energy: num(d.energy, 0, 5, 0), rest: !!d.rest, u: num(d.u, 0, 1e15, 0),
    };
  }
  for (const [iso, w] of Object.entries(raw.weeks || {})) {
    if (!isISO(iso) || !w || typeof w !== 'object' || mondayOf(iso) !== iso) continue;
    s.weeks[iso] = {
      g: numMap(w.g), t: numMap(w.t),
      plan: Array.isArray(w.plan) ? w.plan.filter(Array.isArray).map(([id, target]) => [String(id), num(target, 1, 99, 1)]) : null,
      win: str(w.win, 2000), fix: str(w.fix, 2000), focus: str(w.focus, 2000), u: num(w.u, 0, 1e15, 0),
    };
  }
  return s;
}

const byOrder = (a, b) => a.order - b.order || (a.id < b.id ? -1 : 1);
export const activeHabits = (s) => s.habits.filter((h) => !h.archived).sort(byOrder);
export const activeGoals = (s) => s.goals.filter((g) => !g.archived).sort(byOrder);
export const isDue = (h, iso) => h.days.includes(weekday(iso));

/** What a day asked of you. A written day keeps its own copy, so editing your
 *  habits later never rewrites scores you already earned. */
export const livePlan = (s, iso) => activeHabits(s).filter((h) => isDue(h, iso)).map((h) => [h.id, h.w, h.target]);
export const planFor = (s, iso) => s.days[iso]?.plan || livePlan(s, iso);
export const weekPlanFor = (s, iso, today) => {
  const m = mondayOf(iso);
  if (m === mondayOf(today)) return activeGoals(s).map((g) => [g.id, g.target]);
  return s.weeks[m]?.plan || activeGoals(s).map((g) => [g.id, g.target]);
};

// ── Mutations: pure, always return a new state ──────────────────────────

const putDay = (s, iso, patch) => {
  const prev = s.days[iso] || emptyDay();
  return { ...s, days: { ...s.days, [iso]: { ...prev, plan: prev.plan || livePlan(s, iso), ...patch } } };
};

export function setValue(s, iso, habitId, value, now = Date.now()) {
  const prev = s.days[iso] || emptyDay();
  const v = { ...prev.v, [habitId]: Math.max(0, Math.round(value * 100) / 100) };
  return putDay(s, iso, { v, t: { ...prev.t, [habitId]: now } });
}

export const setDayField = (s, iso, patch, now = Date.now()) => putDay(s, iso, { ...patch, u: now });

export function setGoalCount(s, iso, goalId, count, now = Date.now()) {
  const m = mondayOf(iso);
  const prev = s.weeks[m] || emptyWeek();
  return { ...s, weeks: { ...s.weeks, [m]: {
    ...prev, plan: prev.plan || activeGoals(s).map((g) => [g.id, g.target]),
    g: { ...prev.g, [goalId]: Math.max(0, count) }, t: { ...prev.t, [goalId]: now },
  } } };
}

export function setWeekField(s, iso, patch, now = Date.now()) {
  const m = mondayOf(iso);
  const prev = s.weeks[m] || emptyWeek();
  return { ...s, weeks: { ...s.weeks, [m]: { ...prev, plan: prev.plan || activeGoals(s).map((g) => [g.id, g.target]), ...patch, u: now } } };
}

const upsert = (list, item) => (list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]);

/** Habit edits apply from today on: today's plan is refreshed, older days keep theirs. */
const replan = (s, today) => (s.days[today] ? { ...s, days: { ...s.days, [today]: { ...s.days[today], plan: livePlan(s, today) } } } : s);

export function saveHabit(s, habit, today, now = Date.now()) {
  const known = s.habits.find((h) => h.id === habit.id);
  const order = known ? habit.order : Math.max(0, ...s.habits.map((h) => h.order)) + 1;
  return replan({ ...s, habits: upsert(s.habits, makeHabit({ ...habit, since: habit.since || today, order, u: now })) }, today);
}

export function moveHabit(s, id, dir, today, now = Date.now()) {
  const list = activeHabits(s);
  const i = list.findIndex((h) => h.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return s;
  [list[i], list[j]] = [list[j], list[i]];
  const order = new Map(list.map((h, k) => [h.id, k + 1]));
  return replan({ ...s, habits: s.habits.map((h) => (order.has(h.id) && order.get(h.id) !== h.order ? { ...h, order: order.get(h.id), u: now } : h)) }, today);
}

export function saveGoal(s, goal, now = Date.now()) {
  const known = s.goals.find((g) => g.id === goal.id);
  const order = known ? goal.order : Math.max(0, ...s.goals.map((g) => g.order)) + 1;
  return { ...s, goals: upsert(s.goals, makeGoal({ ...goal, order, u: now })) };
}

export const saveProfile = (s, patch, now = Date.now()) => ({ ...s, profile: { ...s.profile, ...patch, u: now } });

/** First day that has anything in it, or null. */
export const firstDay = (s) => Object.keys(s.days).filter((k) => isLogged(s.days[k])).sort()[0] || null;
export const isLogged = (d) => !!d && (d.rest || !!d.note || d.mood > 0 || d.energy > 0 || Object.values(d.v).some((x) => x > 0));
