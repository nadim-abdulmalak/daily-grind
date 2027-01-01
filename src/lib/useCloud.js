import { useCallback, useEffect, useRef, useState } from 'react';
import { claimDevice, createSync, supabaseRemote } from './sync.js';
import { buddyApi, cloudReady, getClient } from './cloud.js';
import { myScore } from '../ui/Buddy.jsx';

export function useCloud(store, state, today) {
  const [user, setUser] = useState(null), [status, setStatus] = useState('off'), [blocked, setBlocked] = useState(null);
  const sync = useRef(null);

  useEffect(() => {
    if (!cloudReady) return;
    let sub, dead = false;
    getClient().then((c) => {
      if (dead) return;
      sub = c.auth.onAuthStateChange((_, session) => {
        const u = session?.user;
        if (u && !claimDevice(localStorage, u.id, store.get().habits.length > 0)) {
          setBlocked("This browser already holds someone else's habits. Save a backup, erase this browser's data, then sign in.");
          setTimeout(() => c.auth.signOut({ scope: 'local' }), 0);
          return;
        }
        sync.current = u ? createSync({ store, storage: localStorage, remote: supabaseRemote(c), userId: u.id }) : null;
        setUser((old) => (old?.id === u?.id ? old : u ? { id: u.id, email: u.email } : null));
        if (!u) setStatus('off');
      }).data.subscription;
    }).catch(() => setStatus('error'));
    return () => { dead = true; sub?.unsubscribe(); };
  }, [store]);

  const syncNow = useCallback(async () => {
    if (!sync.current) return;
    setStatus('syncing');
    try { await sync.current.run(); setStatus('ok'); } catch { setStatus('error'); }
  }, []);

  useEffect(() => {
    if (!user) return;
    syncNow();
    const wake = () => document.visibilityState === 'visible' && syncNow();
    const t = setInterval(wake, 60000);
    document.addEventListener('visibilitychange', wake); window.addEventListener('online', wake);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', wake); window.removeEventListener('online', wake); };
  }, [user, syncNow]);
  // A moment after the last change, send it.
  useEffect(() => { if (!user) return; const t = setTimeout(syncNow, 1500); return () => clearTimeout(t); }, [state, user, syncNow]);

  const score = user ? JSON.stringify(myScore(state, today)) : null;
  useEffect(() => { if (!user) return; const t = setTimeout(() => buddyApi.post(user.id, state.profile.name, JSON.parse(score)).catch(() => {}), 2500); return () => clearTimeout(t); }, [user, score, state.profile.name]);

  return {
    user, status, blocked, syncNow,
    signIn: async (email, password) => {
      setBlocked(null);
      const { error } = await (await getClient()).auth.signInWithPassword({ email, password });
      return error ? (/invalid/i.test(error.message) ? 'That email and password don\'t match.' : error.message) : null;
    },
    signOut: user ? async () => { await sync.current?.run().catch(() => {}); await (await getClient()).auth.signOut({ scope: 'local' }); } : null,
  };
}
