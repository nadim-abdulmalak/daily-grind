import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { BarChart3, CalendarDays, Command, ListChecks, Settings as Cog, Sun, Timer, Users } from 'lucide-react';
import { addDays, fmt, todayISO } from './domain/dates.js';
import { makeHabit, saveGoal, saveHabit, saveProfile, setValue } from './domain/model.js';
import { dayScore } from './domain/score.js';
import { sampleState } from './domain/sample.js';
import { starterState } from './domain/starter.js';
import { memoryStorage } from './lib/memory.js';
import { createStore, KEY } from './lib/store.js';
import { cloudReady, DEMO } from './lib/cloud.js';
import { useCloud } from './lib/useCloud.js';
import { amount, nameOf } from './ui/bits.jsx';
import { Today } from './ui/Today.jsx';
import { Week } from './ui/Week.jsx';
import { Progress } from './ui/Progress.jsx';
import { Buddy } from './ui/Buddy.jsx';
import { GoalSheet, Habits, HabitSheet } from './ui/Habits.jsx';
import { Account, ImportButton, Settings } from './ui/Settings.jsx';
import { Palette } from './ui/Palette.jsx';

// ?demo opens twelve invented weeks in memory and never touches saved habits.
const storage = DEMO ? memoryStorage({ [KEY]: JSON.stringify(sampleState(todayISO())) }) : localStorage;
const store = createStore(storage);
const PAGES = [['today', 'Today', Sun], ['week', 'Week', CalendarDays], ['progress', 'Progress', BarChart3], ['buddy', 'Buddy', Users], ['habits', 'Habits', ListChecks]];
const TIMER = 'dg2:timer';
const pageFromHash = () => { const p = location.hash.slice(1); return p === 'settings' || PAGES.some(([id]) => id === p) ? p : 'today'; };

function useToday() {
  const [t, setT] = useState(todayISO);
  useEffect(() => {
    // A sleeping laptop skips midnight timers, so look again on every wake.
    const look = () => setT(todayISO());
    const i = setInterval(look, 20000);
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', look); };
  }, []);
  return t;
}

export function App() {
  const state = useSyncExternalStore(store.subscribe, store.get);
  const undo = useSyncExternalStore(store.subscribe, store.getUndo);
  const notice = useSyncExternalStore(store.subscribe, store.getNotice);
  const today = useToday();
  const [page, setPage] = useState(pageFromHash), [iso, setIso] = useState(today), [weekIso, setWeekIso] = useState(today);
  const [sheet, setSheet] = useState(null);
  const [timer, setTimerRaw] = useState(() => { try { return JSON.parse(storage.getItem(TIMER)); } catch { return null; } });
  const [install, setInstall] = useState(null), [fresh, setFresh] = useState(null);
  const cloud = useCloud(store, state, today);
  const update = store.update;

  // When midnight passes, follow it, unless an older day is open.
  const lastToday = useRef(today);
  useEffect(() => {
    const was = lastToday.current; lastToday.current = today;
    setIso((d) => (d === was ? today : d)); setWeekIso((d) => (d === was ? today : d));
    store.dailyBackup(today);
  }, [today]);

  const go = useCallback((p) => { history.pushState(null, '', `#${p}`); setPage(p); window.scrollTo(0, 0); }, []);
  useEffect(() => { const f = () => setPage(pageFromHash()); window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f); }, []);
  useEffect(() => { if (DEMO) return undefined; window.addEventListener('storage', store.onStorage); return () => window.removeEventListener('storage', store.onStorage); }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = state.profile.theme;
    document.querySelector('meta[name=theme-color]').content = { grind: '#0e0c0b', glow: '#211324', paper: '#f1e9dd' }[state.profile.theme];
  }, [state.profile.theme]);
  useEffect(() => {
    const f = (e) => { e.preventDefault(); setInstall(() => async () => { e.prompt(); await e.userChoice; setInstall(null); }); };
    window.addEventListener('beforeinstallprompt', f);
    navigator.storage?.persist?.().catch(() => {});
    if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').then((reg) => {
      const ready = (w) => w && navigator.serviceWorker.controller && setFresh(() => () => { navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true }); w.postMessage('update'); });
      ready(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w?.addEventListener('statechange', () => w.state === 'installed' && ready(w)); });
    }).catch(() => {});
    return () => window.removeEventListener('beforeinstallprompt', f);
  }, []);

  const left = useMemo(() => { const { count, done } = dayScore(state, today); return count - done; }, [state, today]);
  useEffect(() => { const p = left ? navigator.setAppBadge?.(left) : navigator.clearAppBadge?.(); p?.catch?.(() => {}); }, [left]);

  const setTimer = (t) => {
    if (t) storage.setItem(TIMER, JSON.stringify(t)); else storage.removeItem(TIMER);
    setTimerRaw(t);
    if (t || !timer) return;
    const mins = Math.round((Date.now() - timer.start) / 60000), h = state.habits.find((x) => x.id === timer.habitId);
    if (h && mins > 0) update((s) => setValue(s, timer.iso, h.id, (s.days[timer.iso]?.v[h.id] || 0) + mins), `${mins} min added to ${nameOf(h, state.profile)}`);
  };

  const hit = useCallback((h, target, value) => {
    const to = value >= target ? 0 : h.type === 'check' ? 1 : Math.min(target, value + h.step), n = nameOf(h, store.get().profile);
    update((s) => setValue(s, today, h.id, to), to === 0 ? `${n} cleared` : to >= target ? `${n} done` : `${n}: ${amount(to, h.unit)}`);
  }, [today, update]);

  const newHabit = useCallback(() => setSheet({ habit: { ...makeHabit({ label: 'x' }), label: '' } }), []);
  const openDay = (d) => { setIso(d); go('today'); };
  const openWeek = (d) => { setWeekIso(d); go('week'); };
  const commands = useMemo(() => [...PAGES.map(([id, label]) => ({ key: id, label: `Go to ${label}`, hint: '', run: () => go(id) })), { key: 'settings', label: 'Go to Settings', hint: '', run: () => go('settings') }, { key: 'new', label: 'New habit', hint: 'N', run: () => setTimeout(newHabit) }], [go, newHabit]);

  useEffect(() => {
    const f = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSheet((s) => (s ? s : { palette: true })); return; }
      if (sheet || e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,[role=radiogroup]')) return;
      if (e.key >= '1' && e.key <= '5') go(PAGES[e.key - 1][0]);
      else if (e.key === 'n') { e.preventDefault(); newHabit(); }
      else if (e.key === 'u') store.undo();
      else if (page === 'today' && e.key === 'ArrowLeft') setIso((d) => addDays(d, -1));
      else if (page === 'today' && e.key === 'ArrowRight') setIso((d) => (d < today ? addDays(d, 1) : d));
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [sheet, page, today, go, newHabit]);

  if (!state.profile.onboarded && !state.habits.length) return <Welcome today={today} cloud={cloud} notice={notice} />;

  const title = page === 'today' ? (iso === today ? 'Today' : fmt(iso, { weekday: 'long' })) : null;
  return (
    <div className="app">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus(); }}>Skip to content</a>
      <header className="top">
        <button className="brand" onClick={() => { setIso(today); go('today'); }} aria-label="Daily Grind, go to today"><svg viewBox="18 8 28 40" width="17" height="24" aria-hidden="true"><path d="M32 10C32 10 20 23 20 33.5 20 39.5 24 44 28.5 45 26.4 41.8 27.4 37.6 30.4 35.4 30.4 39.6 32.2 42.6 32.2 42.6 32.2 42.6 34 39.6 34 35.4 37 37.6 38 41.8 36 45 40 44 44 39.5 44 33.5 44 23 32 10 32 10Z" fill="var(--accent)" /></svg>Daily Grind</button>
        <nav className="nav" aria-label="Pages">{PAGES.map(([id, label, Icon]) => <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => { if (id === 'today') setIso(today); if (id === 'week') setWeekIso(today); go(id); }}><Icon size={20} /><span>{label}</span></button>)}</nav>
        <div className="row tight">{cloud.user && <span className={`sync ${cloud.status}`} role="img" aria-label={{ syncing: 'Syncing', ok: 'Synced', error: 'Saved here, not synced yet' }[cloud.status] || ''} title={{ syncing: 'Syncing', ok: 'Synced', error: 'Saved here, not synced yet' }[cloud.status]} />}
          <button className="icon-btn" aria-label="Tick or find anything" title="Ctrl K" onClick={() => setSheet({ palette: true })}><Command size={19} /></button>
          <button className="icon-btn" aria-label="Settings" aria-current={page === 'settings' ? 'page' : undefined} onClick={() => go('settings')}><Cog size={20} /></button></div>
      </header>

      <main id="main" tabIndex={-1}>
        {notice && <p className="banner" role="alert">{notice}</p>}
        {title && <header className="page-head"><div><h1>{title}</h1><p>{fmt(iso, { weekday: iso === today ? 'long' : undefined, day: 'numeric', month: 'long', year: 'numeric' })}</p></div>{iso !== today && <button className="btn small" onClick={() => setIso(today)}>Back to today</button>}</header>}
        {page === 'today' && <Today state={state} today={today} iso={iso} setIso={setIso} update={update} timer={timer} setTimer={setTimer} onAdd={newHabit} />}
        {page === 'week' && <Week state={state} today={today} iso={weekIso} setIso={(d) => setWeekIso(d > today ? today : d)} update={update} openDay={openDay} onGoals={() => go('habits')} />}
        {page === 'progress' && <Progress state={state} today={today} openDay={openDay} openWeek={openWeek} />}
        {page === 'buddy' && <Buddy state={state} today={today} cloud={cloud} />}
        {page === 'habits' && <Habits state={state} today={today} update={update} onEdit={(habit) => setSheet({ habit })} onEditGoal={(goal) => setSheet({ goal, goalSheet: true })} />}
        {page === 'settings' && <Settings store={store} state={state} today={today} update={update} cloud={cloud} install={install} />}
      </main>

      <div className="float">
        {fresh && <div className="toast"><span>A new version is ready.</span><button onClick={fresh}>Update</button></div>}
        {undo && <Toast key={undo.id} undo={undo} />}
        {timer && <Running timer={timer} habit={state.habits.find((h) => h.id === timer.habitId)} state={state} onStop={() => setTimer(null)} />}
      </div>

      {sheet?.palette && <Palette state={state} today={today} commands={commands} onHabit={hit} onClose={() => setSheet(null)} />}
      {sheet?.habit && <HabitSheet habit={sheet.habit} onClose={() => setSheet(null)} onSave={(h) => { update((s) => saveHabit(s, h, today), h.archived ? 'Habit archived' : 'Habit saved'); setSheet(null); }} />}
      {sheet?.goalSheet && <GoalSheet goal={sheet.goal} state={state} onClose={() => setSheet(null)} onSave={(g) => { update((s) => saveGoal(s, g), g.archived ? 'Goal archived' : 'Goal saved'); setSheet(null); }} />}
    </div>
  );
}

function Toast({ undo }) {
  useEffect(() => { const t = setTimeout(() => store.dropUndo(undo.id), 6000); return () => clearTimeout(t); }, [undo.id]);
  return <div className="toast" role="status"><span>{undo.label}</span><button onClick={store.undo}>Undo</button></div>;
}

function Running({ timer, habit, state, onStop }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((Date.now() - timer.start) / 1000)), p = (n) => String(n).padStart(2, '0');
  return <div className="toast timer" role="timer"><Timer size={18} /><span>{habit ? nameOf(habit, state.profile) : 'Timer'}</span><b className="num">{s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:{p(s % 60)}</b><button onClick={onStop}>Stop</button></div>;
}

function Welcome({ today, cloud, notice }) {
  const [name, setName] = useState('');
  return (
    <main className="welcome">
      {notice && <p className="banner" role="alert">{notice}</p>}
      <h1>Daily<br />Grind</h1>
      <p className="lead">Every habit has a weight. Every day gets a grade.</p>
      <section className="panel form"><h2>Coming back?</h2><p>Load a backup from this app or the old Daily Grind.</p><div><ImportButton store={store} primary>Import my history</ImportButton></div></section>
      <section className="panel"><form className="form" onSubmit={(e) => { e.preventDefault(); store.replace(starterState(today, name.trim())); }}><h2>Starting fresh?</h2><p>You get six example habits to change as you like.</p>
        <label className="field"><span>Your name (optional)</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        <div className="row wrap"><button className="btn">Start with examples</button><button type="button" className="link" onClick={() => startEmpty(name)}>Start empty</button></div></form></section>
      {cloudReady && !cloud.user && <Account cloud={cloud} />}
      {cloud.user && <p role="status">Signed in. Bringing your habits over.</p>}
    </main>
  );
}
const startEmpty = (name) => store.update((s) => saveProfile(s, { name: name.trim(), onboarded: true }));
