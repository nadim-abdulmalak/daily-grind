import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { parseBackup } from '../domain/legacy.js';
import { isLogged, saveProfile } from '../domain/model.js';
import { cloudReady } from '../lib/cloud.js';
import { download } from './Crash.jsx';
import { Pick, Toggle } from './bits.jsx';

export function ImportButton({ store, children = 'Import a backup', primary, onDone }) {
  const ref = useRef(null);
  const [msg, setMsg] = useState(null);
  const read = async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const { state } = parseBackup(await file.text());
      const days = Object.values(state.days).filter(isLogged).length;
      store.merge(state);
      store.update((s) => (s.profile.onboarded ? s : saveProfile(s, { onboarded: true })));
      setMsg({ ok: true, text: `Added ${state.habits.length} habits and ${days} logged ${days === 1 ? 'day' : 'days'}. Anything you already had was kept.` });
      onDone?.();
    } catch (err) { setMsg({ text: err.message }); }
  };
  return (<><input ref={ref} type="file" accept=".json,.csv,application/json,text/csv" hidden onChange={read} aria-label="Backup file" />
    <button className={`btn${primary ? ' primary' : ''}`} onClick={() => ref.current.click()}><Upload size={17} />{children}</button>
    {msg && <p className={msg.ok ? 'ok' : 'error'} role="status">{msg.text}</p>}</>);
}

export function Settings({ store, state, today, update, cloud, install }) {
  const p = state.profile, set = (patch) => update((s) => saveProfile(s, patch));
  const [name, setName] = useState(p.name);
  const [sure, setSure] = useState(false);
  return (
    <div className="settings">
      <header className="page-head"><h1>Settings</h1></header>
      <section className="panel form"><h2>You</h2>
        <label className="field"><span>Name</span><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={() => name !== p.name && set({ name: name.trim() })} /></label>
        <div className="field"><span>Look</span><Pick label="Look" value={p.theme} onChange={(theme) => set({ theme })} options={[['grind', 'Grind'], ['glow', 'Glow'], ['paper', 'Paper']]} /></div>
        <div className="field"><span>Pass line</span><Pick label="Pass line" value={p.passLine} onChange={(passLine) => set({ passLine })} options={[[50, '50%'], [65, '65%'], [75, '75%'], [80, '80%'], [90, '90%']]} /><p className="muted small">A day needs this score to keep your streak going.</p></div>
        <Toggle checked={p.discreet} onChange={(discreet) => set({ discreet })}>Discreet mode: hide the names of private habits</Toggle>
      </section>

      <section className="panel form"><h2>Your data</h2>
        <p>Everything is saved in this browser{cloud.user ? ' and synced to your account' : ' only'}. {!cloud.user && 'Clearing the browser\'s data would erase it, so save a backup now and then.'}</p>
        <div className="row wrap"><button className="btn" onClick={() => download(`daily-grind-${today}.json`, JSON.stringify({ app: 'daily-grind', exportedAt: new Date().toISOString(), state }))}><Download size={17} />Save a backup</button><ImportButton store={store} /></div>
        <p className="muted small">Import also reads files from the old Daily Grind.</p>
      </section>

      {cloudReady && <Account cloud={cloud} />}

      {install && <section className="panel form"><h2>Install</h2><p>Puts Daily Grind on your home screen or taskbar. It opens offline too.</p><div><button className="btn primary" onClick={install}>Install app</button></div></section>}

      <section className="panel form"><h2>Keyboard</h2><dl className="keys"><div><dt>Ctrl K</dt><dd>Tick or find anything</dd></div><div><dt>1 to 5</dt><dd>Switch page</dd></div><div><dt>← →</dt><dd>Change day</dd></div><div><dt>N</dt><dd>New habit</dd></div><div><dt>U</dt><dd>Undo</dd></div></dl></section>

      <section className="panel form"><h2>Start over</h2>{sure ? <><p>This removes every habit, day and note from this browser{cloud.user ? '. Your account keeps its copy, and you will be signed out' : '. There is no copy anywhere else unless you saved a backup'}.</p><div className="row wrap"><button className="btn danger" onClick={async () => { await cloud.signOut?.(); store.erase(); }}>Erase everything here</button><button className="btn" onClick={() => setSure(false)}>Keep my data</button></div></> : <div><button className="btn" onClick={() => setSure(true)}>Erase this browser's data</button></div>}</section>
    </div>
  );
}

const WORDS = { off: 'Not signed in', syncing: 'Syncing', ok: 'Up to date', error: "Can't reach the cloud. Changes are saved here and will sync later." };
export function Account({ cloud }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState(null), [busy, setBusy] = useState(false);
  if (cloud.user) return <section className="panel form"><h2>Sync</h2><p>Signed in as {cloud.user.email}.</p><p role="status" className={cloud.status === 'error' ? 'error' : 'muted'}>{WORDS[cloud.status]}</p><div className="row"><button className="btn" onClick={cloud.syncNow}>Sync now</button><button className="btn" onClick={cloud.signOut}>Sign out</button></div></section>;
  return (
    <section className="panel"><form className="form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(await cloud.signIn(email, password)); setBusy(false); }}>
      <h2>Sync your devices</h2>
      <label className="field"><span>Email</span><input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="field"><span>Password</span><input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {(err || cloud.blocked) && <p className="error" role="alert">{err || cloud.blocked}</p>}
      <div><button className="btn primary" disabled={busy}>Sign in</button></div>
    </form></section>
  );
}
