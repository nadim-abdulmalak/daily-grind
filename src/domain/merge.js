import { emptyDay, emptyWeek, normalizeState } from './model.js';

/**
 * Combine two copies of the data (another tab, another device, a backup file).
 * The newest edit wins per habit per day, so ticking different habits on two
 * devices keeps both. Order of arguments never changes the result.
 */
const tie = (a, b) => (JSON.stringify(a) >= JSON.stringify(b) ? a : b);
const newer = (a, b) => (!a ? b : !b ? a : a.u !== b.u ? (a.u > b.u ? a : b) : tie(a, b));

const mergeList = (a, b) => {
  const m = new Map(a.map((x) => [x.id, x]));
  for (const x of b) m.set(x.id, newer(m.get(x.id), x));
  return [...m.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
};

function mergeValues(a, at, b, bt) {
  const v = {}, t = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = at[k] ?? 0, y = bt[k] ?? 0;
    const takeA = !(k in b) || (k in a && (x > y || (x === y && a[k] >= b[k])));
    v[k] = takeA ? a[k] : b[k];
    const stamp = Math.max(k in a ? x : 0, k in b ? y : 0);
    if (stamp) t[k] = stamp;
  }
  return [v, t];
}
const stampOf = (e) => Math.max(e.u, 0, ...Object.values(e.t));

function mergeEntry(a, b, empty, field) {
  if (!a || !b) return a || b;
  const [vals, t] = mergeValues(a[field], a.t, b[field], b.t);
  const text = newer(a, b);
  const sa = stampOf(a), sb = stampOf(b);
  const plan = !a.plan ? b.plan : !b.plan ? a.plan : sa !== sb ? (sa > sb ? a.plan : b.plan) : tie(a.plan, b.plan);
  return { ...empty(), ...text, [field]: vals, t, plan };
}
const mergeMap = (a, b, empty, field) => Object.fromEntries(
  [...new Set([...Object.keys(a), ...Object.keys(b)])].sort().map((k) => [k, mergeEntry(a[k], b[k], empty, field)]),
);

export function mergeStates(x, y) {
  const a = normalizeState(x), b = normalizeState(y);
  return {
    v: 1,
    profile: newer(a.profile, b.profile),
    habits: mergeList(a.habits, b.habits),
    goals: mergeList(a.goals, b.goals),
    days: mergeMap(a.days, b.days, emptyDay, 'v'),
    weeks: mergeMap(a.weeks, b.weeks, emptyWeek, 'g'),
  };
}

// ── Rows: how the same data travels to the cloud, one row per thing ─────

const canon = (x) => (Array.isArray(x) ? x.map(canon) : x && typeof x === 'object'
  ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, canon(x[k])])) : x);
/** Postgres reorders JSON keys, so compare with keys sorted. */
export const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

export function toRows(s) {
  const rows = new Map([['profile', s.profile]]);
  for (const h of s.habits) rows.set(`habit:${h.id}`, h);
  for (const g of s.goals) rows.set(`goal:${g.id}`, g);
  for (const [k, d] of Object.entries(s.days)) rows.set(`day:${k}`, d);
  for (const [k, w] of Object.entries(s.weeks)) rows.set(`week:${k}`, w);
  return rows;
}
export function fromRows(rows) {
  const raw = { profile: {}, habits: [], goals: [], days: {}, weeks: {} };
  for (const { key, value } of rows) {
    const i = key.indexOf(':');
    const kind = i < 0 ? key : key.slice(0, i), id = key.slice(i + 1);
    if (kind === 'profile') raw.profile = value;
    else if (kind === 'habit') raw.habits.push(value);
    else if (kind === 'goal') raw.goals.push(value);
    else if (kind === 'day') raw.days[id] = value;
    else if (kind === 'week') raw.weeks[id] = value;
  }
  return normalizeState(raw);
}

/**
 * Undo, written as a fresh edit. Simply restoring the old copy would lose to
 * the newer timestamps already sent to other devices.
 */
export function revert(cur, prev, now) {
  const list = (a, b) => {
    const old = new Map(b.map((x) => [x.id, x]));
    return a.map((x) => (old.has(x.id) ? (same(x, old.get(x.id)) ? x : { ...old.get(x.id), u: now }) : { ...x, archived: true, u: now }));
  };
  const map = (a, b, empty, field) => Object.fromEntries(Object.entries(a).map(([k, x]) => {
    const y = b[k] || { ...empty(), plan: x.plan };
    if (same(x, y)) return [k, x];
    const vals = {}, t = {};
    for (const id of new Set([...Object.keys(x[field]), ...Object.keys(y[field])])) {
      vals[id] = y[field][id] ?? 0;
      t[id] = (x[field][id] ?? 0) === vals[id] ? x.t[id] ?? 0 : now;
    }
    return [k, { ...y, [field]: vals, t, u: now }];
  }));
  return {
    ...cur,
    profile: same(cur.profile, prev.profile) ? cur.profile : { ...prev.profile, u: now },
    habits: list(cur.habits, prev.habits), goals: list(cur.goals, prev.goals),
    days: map(cur.days, prev.days, emptyDay, 'v'), weeks: map(cur.weeks, prev.weeks, emptyWeek, 'g'),
  };
}
