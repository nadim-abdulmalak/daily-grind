import { describe, expect, it } from 'vitest';
import { createStore, BACKUP, DAMAGED, KEY } from '../src/lib/store.js';
import { claimDevice, createSync } from '../src/lib/sync.js';
import { mergeStates } from '../src/domain/merge.js';
import { saveHabit, setDayField, setValue } from '../src/domain/model.js';
import { starterState } from '../src/domain/starter.js';

const T = '2026-12-24';
export const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i], get length() { return m.size; }, m };
};
const started = (storage = memory()) => { const s = createStore(storage); s.replace(starterState(T)); return s; };

describe('storage', () => {
  it('comes back after a reload', () => {
    const disk = memory(), a = started(disk);
    a.update((s) => setValue(s, T, 'start_0', 1));
    expect(createStore(disk).get()).toEqual(a.get());
  });
  it('sets damaged data aside and falls back to the daily backup', () => {
    const disk = memory(), a = started(disk);
    a.dailyBackup(T);
    disk.setItem(KEY, '{"habits": [');
    const b = createStore(disk);
    expect(b.get().habits).toHaveLength(6);
    expect(b.getNotice()).toMatch(/damaged/);
    expect(disk.getItem(DAMAGED)).toBe('{"habits": [');
    expect(disk.getItem(BACKUP)).toBeTruthy();
  });
  it('says so when the browser is out of space', () => {
    const disk = memory(), a = started(disk);
    disk.setItem = () => { throw new Error('quota'); };
    a.update((s) => setValue(s, T, 'start_0', 1));
    expect(a.getNotice()).toMatch(/full/);
    expect(a.get().days[T].v.start_0).toBe(1);
  });
  it('folds in edits from another tab', () => {
    const disk = memory(), a = started(disk), b = createStore(disk);
    a.update((s) => setValue(s, T, 'start_0', 1, 5));
    b.update((s) => setValue(s, T, 'start_5', 1, 6));
    a.onStorage({ key: KEY, newValue: disk.getItem(KEY) });
    expect(a.get().days[T].v).toEqual({ start_0: 1, start_5: 1 });
  });
  it('undo beats a copy that already reached another device', () => {
    const a = started();
    a.update((s) => setDayField(s, T, { note: 'keep' }, 1));
    a.update((s) => setValue(s, T, 'start_0', 1, 2), 'x');
    const elsewhere = a.get();
    a.undo();
    expect(mergeStates(elsewhere, a.get()).days[T]).toMatchObject({ v: { start_0: 0 }, note: 'keep' });
    a.update((s) => saveHabit(s, { label: 'New' }, T, 3), 'y');
    a.undo();
    expect(a.get().habits.find((h) => h.label === 'New').archived).toBe(true);
  });
});

describe('sync', () => {
  const server = () => {
    const rows = new Map(); let rev = 0, down = false;
    return { rows, stop: (x) => { down = x; },
      pull: async (after) => { if (down) throw new Error('offline'); return structuredClone([...rows.values()].filter((r) => r.rev > after).sort((a, b) => a.rev - b.rev).slice(0, 500)); },
      // Like jsonb: hands keys back in its own order.
      push: async (list) => { if (down) throw new Error('offline'); for (const r of structuredClone(list)) rows.set(r.key, { key: r.key, value: Object.fromEntries(Object.entries(r.value).reverse()), rev: ++rev }); } };
  };
  const device = (remote, store = started()) => ({ store, sync: createSync({ store, storage: memory(), remote, userId: 'me' }) });

  it('brings two devices to the same state, whoever goes first', async () => {
    const s = server(), a = device(s), b = device(s, createStore(memory()));
    a.store.update((x) => setValue(x, T, 'start_0', 1, 10));
    await a.sync.run(); await b.sync.run();
    b.store.update((x) => setValue(x, T, 'start_5', 1, 20));
    a.store.update((x) => setValue(x, T, 'start_4', 5, 21));
    await b.sync.run(); await a.sync.run(); await b.sync.run();
    expect(a.store.get().days[T].v).toEqual({ start_0: 1, start_5: 1, start_4: 5 });
    expect(b.store.get()).toEqual(a.store.get());
  });
  it('sends nothing when nothing changed', async () => {
    const s = server(), a = device(s);
    expect((await a.sync.run()).pushed).toBeGreaterThan(0);
    expect((await a.sync.run()).pushed).toBe(0);
    a.store.update((x) => setValue(x, T, 'start_0', 1, 10));
    expect((await a.sync.run()).pushed).toBe(1);
  });
  it('repairs itself when two devices write at the same moment', async () => {
    const s = server(), a = device(s), b = device(s);
    await a.sync.run(); await b.sync.run();
    a.store.update((x) => setValue(x, T, 'start_0', 1, 10));
    b.store.update((x) => setValue(x, T, 'start_5', 1, 11));
    await Promise.all([a.sync.run(), b.sync.run()]); // the second write replaces the first on the server
    for (let i = 0; i < 2; i++) { await a.sync.run(); await b.sync.run(); }
    expect(a.store.get().days[T].v).toEqual({ start_0: 1, start_5: 1 });
    expect(b.store.get().days[T].v).toEqual(a.store.get().days[T].v);
  });
  it('keeps offline edits and sends them later', async () => {
    const s = server(), a = device(s);
    await a.sync.run(); s.stop(true);
    a.store.update((x) => setValue(x, T, 'start_0', 1, 10));
    await expect(a.sync.run()).rejects.toThrow('offline');
    s.stop(false); await a.sync.run();
    expect(s.rows.get(`day:${T}`).value.v).toEqual({ start_0: 1 });
  });
  it('pages through more rows than fit in one request', async () => {
    const s = server(), a = device(s), b = device(s, createStore(memory()));
    a.store.update((x) => { for (let i = 0; i < 1200; i++) x = saveHabit(x, { id: `h${i}`, label: `h${i}` }, T, 5); return x; });
    await a.sync.run(); await b.sync.run();
    expect(b.store.get().habits).toHaveLength(1206);
  });
  it("refuses to mix two people's data in one browser", () => {
    const d = memory();
    expect(claimDevice(d, 'a', true)).toBe(true);
    expect(claimDevice(d, 'b', true)).toBe(false);
    expect(claimDevice(d, 'b', false)).toBe(true);
  });
});
