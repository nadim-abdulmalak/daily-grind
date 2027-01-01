import { describe, expect, it } from 'vitest';
import { addDays, mondayOf, range, todayISO, weekday, weekDates } from '../src/domain/dates.js';
import { emptyState, makeGoal, makeHabit, normalizeState, planFor, saveHabit, setDayField, setGoalCount, setValue } from '../src/domain/model.js';
import { averageScore, bestStreak, dayScore, dayStatuses, dayStreak, grade, habitRate, habitStreak, habitStrength, pathToNext, slipping, weekScore } from '../src/domain/score.js';
import { levelFor, milestones, xpFor } from '../src/domain/progress.js';
import { insights, weekdayPattern } from '../src/domain/insights.js';
import { parseQuickAdd } from '../src/domain/quickadd.js';

const T = '2026-12-24'; // a Thursday
const H = (id, w = 1, x = {}) => makeHabit({ id, label: id, w, cat: 'Body', since: '2026-01-01', ...x });
const base = (...habits) => ({ ...emptyState(), habits });
const fill = (s, id, dates, v = 1) => dates.reduce((a, d) => setValue(a, d, id, v, 1), s);

describe('dates', () => {
  it('crosses clock changes, months and years without losing a day', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(new Set(range('2026-01-01', '2026-12-31')).size).toBe(365);
  });
  it('starts weeks on Monday', () => {
    expect(weekday(T)).toBe(4);
    expect(mondayOf('2026-12-27')).toBe('2026-12-21');
    expect(weekDates(T)).toEqual(range('2026-12-21', '2026-12-27'));
  });
  it('uses the local calendar day just before midnight', () => {
    expect(todayISO(new Date(2026, 11, 24, 23, 59))).toBe(T);
  });
});

describe('scoring', () => {
  it('weights habits and gives partial credit for amounts', () => {
    let s = base(H('a', 3), H('w', 1, { type: 'count', target: 3, unit: 'L' }));
    s = setValue(s, T, 'w', 1.5, 1);
    expect(dayScore(s, T).pct).toBeCloseTo(12.5);
    s = setValue(s, T, 'a', 1, 1);
    expect(dayScore(s, T).pct).toBeCloseTo(87.5);
    expect(dayScore(setValue(s, T, 'w', 9, 1), T).pct).toBe(100);
  });
  it('grades on the original scale', () => {
    expect([90, 89.9, 80, 65, 50, 30, 0].map(grade)).toEqual(['S', 'A', 'A', 'B', 'C', 'D', 'F']);
  });
  it('never rewrites an old day when habits change', () => {
    let s = fill(base(H('a', 1), H('b', 1)), 'a', ['2026-12-20', T]);
    s = saveHabit(s, H('a', 3), T, 2);
    s = saveHabit(s, H('c', 2), T, 2);
    expect(dayScore(s, '2026-12-20').pct).toBe(50);
    expect(dayScore(s, T).pct).toBe(50); // today follows the edit: 3 of 6
    expect(planFor(s, T)).toHaveLength(3);
  });
  it('only asks for habits on their days', () => {
    const s = base(H('a', 1, { days: [1, 2] }), H('b', 1));
    expect(planFor(s, T).map((p) => p[0])).toEqual(['b']);
  });
  it('averages the week so far, not the days still to come', () => {
    const s = fill(base(H('a')), 'a', ['2026-12-21', '2026-12-22', '2026-12-23']);
    expect(weekScore(s, T, T).avg).toBe(100);
  });
  it('blends weekly goals 70/30 with partial credit', () => {
    let s = fill(base(H('a')), 'a', ['2026-12-21', '2026-12-22', '2026-12-23']);
    s.goals = [makeGoal({ id: 'g', label: 'Gym', target: 4 })];
    s = setGoalCount(s, T, 'g', 2, 1);
    expect(weekScore(s, T, T).pct).toBeCloseTo(85);
  });
  it('counts a linked goal from its habit', () => {
    const s = fill(base(H('a')), 'a', ['2026-12-21', '2026-12-23']);
    s.goals = [makeGoal({ id: 'g', label: 'x', target: 4, habitId: 'a' })];
    expect(weekScore(s, T, T).goals[0].count).toBe(2);
  });
  it('treats a long silence as time away and a short one as missed', () => {
    let s = fill(base(H('a')), 'a', ['2026-03-22', '2026-12-18', '2026-12-21']);
    const k = dayStatuses(s, '2026-03-22', T, T);
    expect(k.get('2026-06-01')).toBe('away');
    expect(k.get('2026-12-19')).toBe('missed');
    expect(k.get(T)).toBe('today');
    // 22 Mar, 18 and 21 Dec logged; 19, 20, 22 and 23 Dec missed; the summer is left out.
    const { avg, n } = averageScore(s, '2026-03-22', T, T);
    expect(n).toBe(7);
    expect(avg).toBeCloseTo(300 / 7);
    // The same day means the same thing whichever window you ask about.
    expect(dayStatuses(s, '2026-06-01', '2026-06-02', T).get('2026-06-01')).toBe('away');
  });
  it('finds the shortest route to the next grade', () => {
    const s = setValue(base(H('a', 3), H('b', 3), H('c', 2), H('d', 2)), T, 'a', 1, 1); // 30%
    expect(pathToNext(s, T)).toEqual({ grade: 'C', at: 50, picks: ['b'] });
    const all = ['a', 'b', 'c', 'd'].reduce((x, id) => setValue(x, T, id, 1, 1), s);
    expect(pathToNext(all, T)).toBeNull();
  });
});

describe('streaks', () => {
  const run = range('2026-12-14', '2026-12-23');
  it('does not break because today is unfinished', () => {
    const s = fill(base(H('a')), 'a', run);
    expect(habitStreak(s, s.habits[0], T)).toBe(10);
    expect(dayStreak(s, T)).toBe(10);
    expect(dayStreak(fill(s, 'a', [T]), T)).toBe(11);
  });
  it('skips rest days and days a habit is not due', () => {
    let s = fill(base(H('a')), 'a', run.filter((d) => d !== '2026-12-20'));
    expect(habitStreak(s, s.habits[0], T)).toBe(3);
    s = setDayField(s, '2026-12-20', { rest: true }, 1);
    expect(habitStreak(s, s.habits[0], T)).toBe(9);
    expect(dayStreak(s, T)).toBe(9);
    const wk = H('a', 1, { days: [1, 2, 3, 4, 5] });
    const t = fill(base(wk), 'a', run.filter((d) => weekday(d) < 6));
    expect(habitStreak(t, wk, T)).toBe(8);
    expect(bestStreak(t, wk, T)).toBe(8);
  });
  it('ends on its own when there is no data at all', () => {
    const s = base(H('a'));
    expect([dayStreak(s, T), habitStreak(s, s.habits[0], T), habitStrength(s, s.habits[0], T)]).toEqual([0, 0, 0]);
  });
  it('one miss dents strength without erasing it', () => {
    const s = fill(base(H('a')), 'a', range('2026-10-01', '2026-12-22'));
    const x = habitStrength(s, s.habits[0], T);
    expect(x).toBeGreaterThan(85); expect(x).toBeLessThan(98);
  });
  it('flags a habit missed yesterday, not one never started', () => {
    const s = fill(base(H('a'), H('b')), 'a', ['2026-12-21', '2026-12-22']);
    expect(slipping(s, s.habits[0], T)).toBe(true);
    expect(slipping(s, s.habits[1], T)).toBe(false);
    expect(slipping(fill(s, 'a', [T]), s.habits[0], T)).toBe(false);
  });
  it('does not count today against the rate until it is done', () => {
    const s = fill(base(H('a')), 'a', ['2026-12-22', '2026-12-23']);
    expect(habitRate(s, s.habits[0], '2026-12-20', T, T)).toMatchObject({ due: 2, done: 2 });
  });
});

describe('progress and insights', () => {
  it('levels climb and never need negative XP', () => {
    expect(levelFor(0)).toMatchObject({ level: 1, into: 0, need: 300 });
    expect(levelFor(300).level).toBe(2);
    expect(levelFor(899).level).toBe(2);
    expect(xpFor(fill(base(H('a', 3)), 'a', [T]))).toBe(80);
  });
  it('recognises coming back after a break', () => {
    const s = fill(base(H('a')), 'a', ['2026-03-22', T]);
    expect(milestones(s, T).find((m) => m.id === 'back').done).toBe(true);
  });
  it('says nothing without enough data', () => {
    expect(insights(fill(base(H('a')), 'a', [addDays(T, -1), addDays(T, -2)]), T)).toEqual([]);
  });
  it('spots a weak weekday and a habit that keeps slipping', () => {
    const s0 = base(H('a', 3), H('b', 1));
    const dates = range(addDays(T, -42), addDays(T, -1));
    let s = dates.reduce((x, d) => setValue(setDayField(x, d, { note: 'x' }, 1), d, 'a', weekday(d) === 7 ? 0 : 1, 1), s0);
    const found = insights(s, T);
    expect(found.find((i) => i.kind === 'pattern').title).toContain('Sunday');
    expect(found.find((i) => i.kind === 'sink').habitId).toBe('b');
    expect(weekdayPattern(s, dates[0], T, T)[6].avg).toBe(0);
  });
  it("does not credit a habit with its own points", () => {
    let s = base(H('a', 3), H('b', 1), H('c', 1));
    range(addDays(T, -40), addDays(T, -1)).forEach((d, i) => { s = setValue(setValue(s, d, 'b', 1, 1), d, 'a', i % 2, 1); });
    expect(insights(s, T).find((i) => i.kind === 'key')).toBeUndefined();
  });
});

describe('quick add', () => {
  const p = parseQuickAdd;
  it.each([
    ['Read 20 min weekday evenings !!!', { label: 'Read', type: 'count', target: 20, unit: 'min', step: 5, days: [1, 2, 3, 4, 5], slot: 'evening', w: 3, cat: 'Mind' }],
    ['8k steps', { label: 'Steps', type: 'count', target: 8000, unit: 'steps', step: 1000, cat: 'Body' }],
    ['drink 3L water every day', { label: 'Drink water', target: 3, unit: 'L', step: 0.5 }],
    ['Gym on mon, wed and fri', { label: 'Gym', type: 'check', days: [1, 3, 5] }],
    ['Study for SAT', { label: 'Study for SAT', type: 'check', days: [1, 2, 3, 4, 5, 6, 7], cat: 'Academic' }],
    ['Vitamin D on saturday', { label: 'Vitamin D', days: [6] }],
    ['Chin tucks', { label: 'Chin tucks', type: 'check', w: 2 }],
  ])('%s', (text, want) => expect(p(text)).toMatchObject(want));
  it('returns an empty name for empty text', () => expect(p('   ').label).toBe(''));
});

describe('damaged data', () => {
  it('survives anything', () => {
    for (const x of [null, 3, 'x', [], { days: 4 }, { habits: [null, { days: 'x', w: 'NaN' }], days: { nope: {}, [T]: { v: { a: 'x', b: -1, c: 1 }, plan: [1, ['a']] } }, weeks: { [T]: {} } }]) {
      const s = normalizeState(x);
      expect(() => { dayScore(s, T); weekScore(s, T, T); insights(s, T); }).not.toThrow();
    }
    expect(normalizeState({ days: { [T]: { v: { a: 'x', b: -1, c: 1 } } } }).days[T].v).toEqual({ c: 1 });
  });
});
