import { fromRows, toRows } from '../domain/merge.js';

const PAGE = 500;
const OVERLAP = 50; // re-read a few recent rows, in case two writes landed out of order

const hash = (x) => {
  const text = JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
  let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};

/** The two calls sync needs, over Supabase. Tests swap in a fake. */
export const supabaseRemote = (client) => ({
  async pull(after) {
    const { data, error } = await client.from('dg_rows').select('key,value,rev').gt('rev', after).order('rev').limit(PAGE);
    if (error) throw error;
    return data;
  },
  async push(rows) {
    const { error } = await client.from('dg_rows').upsert(rows, { onConflict: 'user_id,key' });
    if (error) throw error;
  },
});

export function createSync({ store, storage, remote, userId }) {
  const memoKey = 'dg2:sync';
  let running = null;
  const load = () => { try { const m = JSON.parse(storage.getItem(memoKey)); if (m?.userId === userId) return m; } catch { /* start over */ } return { userId, rev: 0, seen: {} }; };

  async function once() {
    const memo = load();
    const pulled = new Map();
    let after = Math.max(0, memo.rev - OVERLAP), top = memo.rev;
    for (;;) {
      const page = await remote.pull(after);
      for (const r of page) { pulled.set(r.key, r); after = Math.max(after, Number(r.rev)); }
      top = Math.max(top, after);
      if (page.length < PAGE) break;
    }
    if (pulled.size) {
      for (const r of pulled.values()) memo.seen[r.key] = hash(r.value);
      store.merge(fromRows([...pulled.values()]));
    }
    // Only send what the server doesn't already have.
    const dirty = [...toRows(store.get())].filter(([k, v]) => memo.seen[k] !== hash(v) && !(k === 'profile' && !v.u));
    for (let i = 0; i < dirty.length; i += 200) {
      const chunk = dirty.slice(i, i + 200);
      await remote.push(chunk.map(([key, value]) => ({ key, value })));
      for (const [k, v] of chunk) memo.seen[k] = hash(v);
    }
    memo.rev = top;
    storage.setItem(memoKey, JSON.stringify(memo));
    return { pulled: pulled.size, pushed: dirty.length };
  }
  return { run: () => (running ||= once().finally(() => { running = null; })) };
}

const OWNER = 'dg2:owner';
/** Two people's habits must never mix because they shared a browser. */
export function claimDevice(storage, userId, hasData) {
  const owner = storage.getItem(OWNER);
  if (owner && owner !== userId && hasData) return false;
  storage.setItem(OWNER, userId);
  return true;
}
