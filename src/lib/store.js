import { mergeStates, revert, same } from '../domain/merge.js';
import { emptyState, normalizeState } from '../domain/model.js';

export const KEY = 'dg2', BACKUP = 'dg2:backup', DAMAGED = 'dg2:damaged';

const read = (storage, key) => {
  const text = storage.getItem(key);
  if (!text) return null;
  const x = JSON.parse(text);
  if (!x || typeof x !== 'object' || !Array.isArray(x.habits)) throw new Error('not a saved state');
  return normalizeState(x);
};

/** All app data, kept in this browser. Works with no network and no account. */
export function createStore(storage) {
  let state = null, notice = null, undo = null;
  const subs = new Set();
  const emit = () => subs.forEach((f) => f());

  try { state = read(storage, KEY); } catch {
    // Never overwrite something unreadable: set it aside, then use yesterday's copy.
    try { storage.setItem(DAMAGED, storage.getItem(KEY)); } catch { /* storage full */ }
    try { state = read(storage, BACKUP); } catch { state = null; }
    notice = state ? 'Your saved data was damaged, so the last daily backup was loaded.' : 'Your saved data could not be read. A copy was kept.';
  }
  state ||= emptyState();

  const save = () => {
    try {
      storage.setItem(KEY, JSON.stringify(state));
      if (notice === FULL) notice = null;
    } catch { notice = FULL; }
  };
  const set = (next) => { if (next === state) return; state = next; save(); emit(); };

  return {
    get: () => state,
    getNotice: () => notice,
    subscribe: (f) => { subs.add(f); return () => subs.delete(f); },
    /** `label` makes the change undoable; quick successive edits each replace the last. */
    update(fn, label) {
      const prev = state, next = fn(state);
      if (next === prev) return;
      if (label) undo = { prev, label, id: (undo?.id || 0) + 1 };
      set(next);
    },
    getUndo: () => undo,
    undo() { if (!undo) return; const { prev } = undo; undo = null; set(revert(state, prev, Date.now())); },
    dropUndo(id) { if (undo?.id === id) { undo = null; emit(); } },
    /** Fold in another copy of the data without losing local edits. */
    merge(other) { const next = mergeStates(state, other); if (!same(next, state)) set(next); },
    replace(next) { undo = null; set(normalizeState(next)); },
    /** Another tab saved. */
    onStorage(e) {
      if (e.key !== KEY || !e.newValue) return;
      try { const next = mergeStates(state, JSON.parse(e.newValue)); if (!same(next, state)) { state = next; emit(); } } catch { /* ignore */ }
    },
    dailyBackup(today) {
      try {
        const mark = `${BACKUP}:day`;
        if (storage.getItem(mark) === today || !state.habits.length) return;
        storage.setItem(BACKUP, JSON.stringify(state)); storage.setItem(mark, today);
      } catch { /* the main copy matters more */ }
    },
    erase() { [...Array(storage.length)].map((_, i) => storage.key(i)).filter((k) => k?.startsWith('dg2')).forEach((k) => storage.removeItem(k)); undo = null; notice = null; state = emptyState(); emit(); },
  };
}
const FULL = "This browser's storage is full, so new changes aren't being saved. Export a backup from Settings.";
