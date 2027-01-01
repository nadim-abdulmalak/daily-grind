import { addDays, isISO, mondayOf } from './dates.js';
import { emptyDay, emptyState, emptyWeek, EVERY_DAY, makeGoal, makeHabit, normalizeState } from './model.js';

/**
 * Reads every shape the old Daily Grind ever wrote:
 *  - the app's own export      { tasks, wtasks, bests, cache: { '2026-03-16': week } }
 *  - the browser rescue file   { data: { customTasks, 'wk:2026-03-16': week, … } }
 *  - rows of the old database  [ { key, value: '<json>' } ] (or CSV of the same)
 *  - this app's own backups    { app: 'daily-grind', state }
 */
export function parseBackup(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { raw = csvRows(text); }
  if (!raw) throw new Error("This file isn't a Daily Grind backup.");
  if (raw.app === 'daily-grind' && raw.state) return { kind: 'backup', state: normalizeState(raw.state) };

  const src = { tasks: null, wtasks: null, weeks: {} };
  const take = (key, value) => {
    let v = value;
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch { return; } }
    if (key === 'customTasks') src.tasks = v;
    else if (key === 'customWtasks') src.wtasks = v;
    else if (key.startsWith('wk:')) src.weeks[key.slice(3)] = v;
  };
  if (Array.isArray(raw)) raw.forEach((r) => r?.key && take(String(r.key), r.value));
  else if (raw.data && typeof raw.data === 'object') Object.entries(raw.data).forEach(([k, v]) => take(k, v));
  else if (raw.cache) { src.tasks = raw.tasks; src.wtasks = raw.wtasks; src.weeks = raw.cache; }
  if (!Array.isArray(src.tasks) && !Object.keys(src.weeks).length) throw new Error("This file isn't a Daily Grind backup.");
  return { kind: 'legacy', state: convert(src) };
}

function csvRows(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const head = rows.shift()?.map((h) => h.trim());
  const k = head?.indexOf('key'), v = head?.indexOf('value');
  return k >= 0 && v >= 0 ? rows.map((r) => ({ key: r[k], value: r[v] })) : null;
}

const COUNT_WORDS = { once: 1, twice: 2, 'three times': 3 };
export function goalFromLabel(label, id) {
  const t = String(label);
  let target = 1, name = t;
  const lead = /^(\d{1,2})\s+(.+)$/.exec(t);
  const tail = /^(.*?)\s+(?:at least\s+)?(once|twice|three times|(\d{1,2})\s*(?:x|times))$/i.exec(t);
  if (lead) { target = Number(lead[1]); name = lead[2]; }
  else if (tail) { target = tail[3] ? Number(tail[3]) : COUNT_WORDS[tail[2].toLowerCase()]; name = tail[1]; }
  return makeGoal({ id, label: name.replace(/^./, (c) => c.toUpperCase()), target });
}

const legacyHabit = (id, t, extra) => makeHabit({
  id: `old_${id}`, label: t.label, w: t.w, cat: t.cat, slot: t.am ? 'morning' : 'evening', days: EVERY_DAY,
  private: /\bfap\b/i.test(t.label || ''), order: Number(id) + 1, u: 1, ...extra,
});

function convert({ tasks, wtasks, weeks }) {
  const s = emptyState();
  const habits = new Map();
  for (const t of Array.isArray(tasks) ? tasks : []) if (t && t.label) habits.set(`old_${t.id}`, legacyHabit(t.id, t));

  const goals = new Map(), goalByLabel = new Map(), goalList = [];
  const addGoal = (label, id, archived = false) => {
    if (goalByLabel.has(label)) return goalByLabel.get(label);
    const slug = id || label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const g = { ...goalFromLabel(label, `old_${slug}`), order: goals.size + 1, u: 1, archived };
    goals.set(g.id, g); goalByLabel.set(label, g);
    return g;
  };
  for (const g of Array.isArray(wtasks) ? wtasks : []) {
    const label = typeof g === 'string' ? g : g?.label;
    if (label) goalList.push(addGoal(String(label), typeof g === 'object' ? g.id : null));
  }

  for (const [key, week] of Object.entries(weeks)) {
    if (!isISO(key) || !week || !Array.isArray(week.days)) continue;
    const monday = mondayOf(key);
    week.days.slice(0, 7).forEach((d, i) => {
      const done = Array.isArray(d) ? d : Array.isArray(d?.completed) ? d.completed : [];
      if (!done.length) return;
      const snap = !Array.isArray(d) && d.snapshot && typeof d.snapshot === 'object' ? d.snapshot : null;
      if (snap) for (const [id, t] of Object.entries(snap)) {
        // On that day's list but since deleted: keep its name and record, archived.
        if (t?.label && !habits.has(`old_${id}`)) habits.set(`old_${id}`, legacyHabit(id, t, { archived: true }));
      }
      const plan = snap
        ? Object.entries(snap).map(([id, t]) => [`old_${id}`, Number(t.w) || 1, 1])
        : [...habits.values()].filter((h) => !h.archived).map((h) => [h.id, h.w, 1]);
      s.days[addDays(monday, i)] = { ...emptyDay(), v: Object.fromEntries(done.map((id) => [`old_${id}`, 1])), plan };
    });
    const g = {}, defs = Array.isArray(week.weeklyGoalSnapshot) ? week.weeklyGoalSnapshot : null;
    for (const x of Array.isArray(week.wtasks) ? week.wtasks : []) {
      let goal = null;
      if (typeof x === 'number') goal = defs?.[x]?.label ? addGoal(defs[x].label, defs[x].id, true) : goalList[x];
      else if (goals.has(`old_${x}`)) goal = goals.get(`old_${x}`);
      else { const def = defs?.find((q) => String(q.id) === String(x)); goal = addGoal(String(def?.label || x), def?.id, true); }
      if (goal) g[goal.id] = goal.target;
    }
    if (Object.keys(g).length) s.weeks[monday] = { ...emptyWeek(), g, plan: goalList.length ? goalList.map((q) => [q.id, q.target]) : [...goals.values()].map((q) => [q.id, q.target]) };
  }
  s.habits = [...habits.values()];
  s.goals = [...goals.values()];
  s.profile.onboarded = true;
  return normalizeState(s);
}
