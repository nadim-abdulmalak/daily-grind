const URL_ = import.meta.env.VITE_SUPABASE_URL, KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
/** `?demo` shows invented data, so it must never reach a real account. */
export const DEMO = new URLSearchParams(globalThis.location?.search || '').has('demo');
export const cloudReady = !DEMO && !!(URL_ && KEY);

let client;
/** Loaded only when the cloud is set up, so the offline app never downloads it. */
export async function getClient() {
  if (!cloudReady) return null;
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js');
    client ||= createClient(URL_, KEY, { auth: { storageKey: 'dg2:auth' } });
  }
  return client;
}
const ok = ({ data, error }) => { if (error) throw error; return data; };

export const buddyApi = {
  async load(userId) {
    const c = await getClient();
    const [link] = ok(await c.from('dg_buddies').select('buddy_id').eq('user_id', userId));
    if (!link) return { linked: false };
    const [status, cheers] = await Promise.all([
      c.from('dg_status').select('name,score,updated_at').eq('user_id', link.buddy_id).then(ok),
      c.from('dg_cheers').select('id,from_id,body,created_at').order('id', { ascending: false }).limit(30).then(ok),
    ]);
    return { linked: true, buddyId: link.buddy_id, buddy: status[0] || null, cheers };
  },
  post: async (userId, name, score) => ok(await (await getClient()).from('dg_status').upsert({ user_id: userId, name, score, updated_at: new Date().toISOString() })),
  cheer: async (to_id, body) => ok(await (await getClient()).from('dg_cheers').insert({ to_id, body })),
  invite: async () => ok(await (await getClient()).rpc('dg_invite')),
  join: async (invite) => ok(await (await getClient()).rpc('dg_join', { invite })),
  leave: async () => ok(await (await getClient()).rpc('dg_leave')),
};
