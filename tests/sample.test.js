import { expect, it } from 'vitest';
import { addDays } from '../src/domain/dates.js';
import { normalizeState } from '../src/domain/model.js';
import { sampleState, SAMPLE_DAYS } from '../src/domain/sample.js';
import { averageScore, dayScore } from '../src/domain/score.js';
import { memoryStorage } from '../src/lib/memory.js';
import { createStore, KEY } from '../src/lib/store.js';

const today = '2026-12-30';

it('is a valid saved state that survives loading unchanged', () => {
  const s = sampleState(today);
  expect(Object.keys(s.days)).toHaveLength(SAMPLE_DAYS + 1);
  expect(normalizeState(s)).toEqual(s);
});

it('tells a story: later weeks beat earlier ones, and today is unfinished', () => {
  const s = sampleState(today);
  const early = averageScore(s, addDays(today, -84), addDays(today, -57), today).avg;
  const late = averageScore(s, addDays(today, -28), addDays(today, -1), today).avg;
  expect(late).toBeGreaterThan(early);
  expect(dayScore(s, today).pct).toBeLessThan(100);
});

it('runs in memory, so erasing or editing the demo leaves real storage alone', () => {
  const mem = memoryStorage({ [KEY]: JSON.stringify(sampleState(today)) });
  const store = createStore(mem);
  expect(store.get().habits.length).toBeGreaterThan(0);
  store.erase();
  expect(store.get().habits).toEqual([]);
  expect(mem.length).toBe(0);
});
