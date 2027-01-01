import { describe, expect, it } from 'vitest';
import { fromRows, mergeStates, same, toRows } from '../src/domain/merge.js';
import { goalFromLabel, parseBackup } from '../src/domain/legacy.js';
import { emptyState, makeHabit, normalizeState, saveHabit, setDayField, setGoalCount, setValue } from '../src/domain/model.js';
import { dayScore } from '../src/domain/score.js';
import { starterState } from '../src/domain/starter.js';

const T = '2026-12-24';
const base = { ...emptyState(), habits: ['a', 'b'].map((id) => makeHabit({ id, label: id, w: 1, u: 1 })) };

describe('merging two devices', () => {
  it('keeps different habits ticked on each', () => {
    const phone = setValue(base, T, 'a', 1, 10), laptop = setValue(base, T, 'b', 1, 20);
    expect(mergeStates(phone, laptop).days[T].v).toEqual({ a: 1, b: 1 });
  });
  it('lets the later edit win, including an untick', () => {
    const on = setValue(base, T, 'a', 1, 10), off = setValue(on, T, 'a', 0, 20);
    expect(mergeStates(on, off).days[T].v.a).toBe(0);
    expect(mergeStates(off, on).days[T].v.a).toBe(0);
  });
  it('gives the same answer in any order and when repeated', () => {
    const x = setGoalCount(setDayField(setValue(base, T, 'a', 1, 5), T, { note: 'one' }, 6), T, 'g', 1, 7);
    const y = saveHabit(setDayField(setValue(base, T, 'a', 1, 5), T, { note: 'two' }, 6), { ...base.habits[0], w: 3 }, T, 8);
    const z = setValue(base, '2026-12-01', 'b', 1, 9);
    const xy = mergeStates(x, y);
    expect(mergeStates(y, x)).toEqual(xy);
    expect(mergeStates(xy, xy)).toEqual(xy);
    expect(mergeStates(mergeStates(x, y), z)).toEqual(mergeStates(x, mergeStates(y, z)));
  });
  it('round-trips through cloud rows', () => {
    const s = normalizeState(setGoalCount(setValue(starterState(T), T, 'start_1', 1.5, 5), T, 'start_gym', 1, 6));
    expect(same(fromRows([...toRows(s)].map(([key, value]) => ({ key, value }))), s)).toBe(true);
    expect(same({ a: 1, b: { c: 1, d: 2 } }, { b: { d: 2, c: 1 }, a: 1 })).toBe(true);
  });
});

describe('old Daily Grind backups', () => {
  const tasks = [{ id: 0, label: 'Sleep', w: 3, cat: 'Body', am: true }, { id: 5, label: 'Chess', w: 1, cat: 'Mind', am: false }];
  const snap = { 0: { label: 'Sleep', w: 3, cat: 'Body', am: true }, 5: { label: 'Chess', w: 1, cat: 'Mind', am: false }, 9: { label: 'Deleted one', w: 2, cat: 'Habits', am: true } };
  const week = (wtasks, extra) => ({ days: [{ completed: [0, 9], snapshot: snap }, [5], null, null, null, null, { completed: [], snapshot: snap }], wtasks, ...extra });
  const wtasks = ['4 gym sessions', 'Core twice'];

  it('reads the app export and scores the day as the old app did', () => {
    const { kind, state: s } = parseBackup(JSON.stringify({ tasks, wtasks, cache: { '2026-03-16': week(['Core twice']) } }));
    expect(kind).toBe('legacy');
    expect(dayScore(s, '2026-03-16').pct).toBeCloseTo((5 / 6) * 100);
    expect(s.days['2026-03-17'].v).toEqual({ old_5: 1 });
    expect(Object.keys(s.days)).toHaveLength(2);
    expect(s.habits.find((h) => h.id === 'old_9')).toMatchObject({ label: 'Deleted one', archived: true });
    expect(s.goals.map((g) => [g.label, g.target])).toEqual([['Gym sessions', 4], ['Core', 2]]);
    expect(Object.values(s.weeks['2026-03-16'].g)).toEqual([2]);
  });
  it('reads database rows, the rescue file, CSV and all three goal formats alike', () => {
    const rows = [{ key: 'customTasks', value: JSON.stringify(tasks) }, { key: 'customWtasks', value: JSON.stringify(wtasks) }, { key: 'wk:2026-03-16', value: JSON.stringify(week([1])) }];
    const a = parseBackup(JSON.stringify(rows)).state;
    const csv = 'key,value\n' + rows.map((r) => `${r.key},"${r.value.replaceAll('"', '""')}"`).join('\n');
    expect(parseBackup(csv).state).toEqual(a);
    expect(parseBackup(JSON.stringify({ data: { customTasks: tasks, customWtasks: wtasks, 'wk:2026-03-16': week(['Core twice']) } })).state).toEqual(a);
    const byId = parseBackup(JSON.stringify({ tasks, wtasks: [{ id: 'wg_core', label: 'Core twice' }], cache: { '2026-03-16': week(['wg_core']) } })).state;
    expect(byId.weeks['2026-03-16'].g).toEqual({ old_wg_core: 2 });
  });
  it('can be imported twice without duplicating or undoing newer edits', () => {
    const old = parseBackup(JSON.stringify({ tasks, wtasks, cache: { '2026-03-16': week([]) } })).state;
    const edited = setValue(old, '2026-03-16', 'old_5', 1, 99);
    expect(mergeStates(edited, old).days['2026-03-16'].v.old_5).toBe(1);
    expect(mergeStates(edited, old).habits).toHaveLength(3);
  });
  it('understands goal wording', () => {
    expect(goalFromLabel('Cardio at least once', 'x')).toMatchObject({ label: 'Cardio', target: 1 });
    expect(goalFromLabel('Vitamin D supplement (Saturday)', 'x')).toMatchObject({ label: 'Vitamin D supplement (Saturday)', target: 1 });
  });
  it('rejects other files and restores its own backups', () => {
    for (const bad of ['hello', '{}', '[]', '{"a":1}']) expect(() => parseBackup(bad)).toThrow(/isn't a Daily Grind backup/);
    const s = normalizeState(starterState(T));
    expect(parseBackup(JSON.stringify({ app: 'daily-grind', state: s }))).toEqual({ kind: 'backup', state: s });
  });
});
