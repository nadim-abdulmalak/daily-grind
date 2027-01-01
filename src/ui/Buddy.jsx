import { useCallback, useEffect, useState } from 'react';
import { Copy, Flame, Send } from 'lucide-react';
import { addDays, DAY_SHORT, mondayOf, weekDates } from '../domain/dates.js';
import { firstDay } from '../domain/model.js';
import { dayScore, dayStreak, grade } from '../domain/score.js';
import { buddyApi, cloudReady } from '../lib/cloud.js';
import { pct } from './bits.jsx';
import { Account } from './Settings.jsx';

/** The only thing a buddy ever receives. No habit names, notes or mood. */
export const myScore = (s, today) => ({
  date: today, score: Math.round(dayScore(s, today).pct), streak: dayStreak(s, today),
  // Blank, not zero, for days still to come and days before you started.
  week: weekDates(today).map((d) => (d <= today && d >= (firstDay(s) || today) ? Math.round(dayScore(s, d).pct) : null)),
});
export const shareText = (s, today) => {
  const m = myScore(s, today), box = (p) => (p === null ? '·' : p >= 80 ? '🟩' : p >= 50 ? '🟧' : p > 0 ? '🟥' : '⬛');
  return `Daily Grind: ${m.score}% (${grade(m.score)}) today\n${m.week.map(box).join('')}  ${m.streak}-day streak`;
};
const PRESETS = ["You're killing it!", 'Keep going!', 'So proud of you!', 'Miss you, stay on track'];
const ago = (t) => { const m = Math.floor((Date.now() - new Date(t)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };

export function Buddy({ state, today, cloud }) {
  const [copied, setCopied] = useState(false);
  const share = <section className="panel form"><h2>Share today</h2><pre className="share-text">{shareText(state, today)}</pre><div><button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(shareText(state, today)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); } }}><Copy size={16} />{copied ? 'Copied' : 'Copy'}</button></div><p className="muted small">Scores only. Habit names are never included.</p></section>;
  return (
    <div className="buddy"><header className="page-head"><div><h1>Buddy</h1><p>Keep each other honest. A buddy sees your scores, never your habits or notes.</p></div></header>
      {!cloudReady ? <section className="panel form"><h2>Live buddy isn't connected yet</h2><p>Seeing each other's day needs the cloud, which hasn't been set up for this copy of the app. Until then, send your day as a message.</p></section>
        : !cloud.user ? <Account cloud={cloud} /> : <Live state={state} today={today} cloud={cloud} />}
      {share}</div>
  );
}

function Live({ state, today, cloud }) {
  const [x, setX] = useState(null), [err, setErr] = useState(null), [code, setCode] = useState(null), [join, setJoin] = useState(''), [text, setText] = useState(''), [leaving, setLeaving] = useState(false);
  const me = cloud.user.id;
  const load = useCallback(async () => { try { setX(await buddyApi.load(me)); setErr(null); } catch { setErr("Can't reach your buddy right now. This will keep trying."); } }, [me]);
  useEffect(() => { load(); const t = setInterval(() => document.visibilityState === 'visible' && load(), 30000); return () => clearInterval(t); }, [load]);
  const act = async (fn) => { try { setErr(null); await fn(); } catch (e) { setErr(e.message || 'That did not work. Try again.'); } };
  if (!x) return <section className="panel"><p className="muted" role="status">{err || 'Loading'}</p></section>;
  if (!x.linked) return (
    <section className="panel form"><h2>Pair up</h2>
      <p>One of you creates a code, the other enters it. Codes work once and last two days.</p>
      {code ? <p className="code">{code}</p> : <div><button className="btn primary" onClick={() => act(async () => setCode(await buddyApi.invite()))}>Create a code</button></div>}
      <form className="quick-in" onSubmit={(e) => { e.preventDefault(); act(async () => { await buddyApi.join(join); await load(); }); }}><input aria-label="Buddy's code" placeholder="Enter their code" value={join} onChange={(e) => setJoin(e.target.value)} /><button className="btn" disabled={!join.trim()}>Join</button></form>
      {err && <p className="error" role="alert">{err}</p>}</section>);
  const mine = myScore(state, today), b = x.buddy, bs = b?.score || {}, name = b?.name || 'Your buddy';
  const theirs = weekDates(today).map((d, i) => (bs.date && mondayOf(bs.date) === mondayOf(today) ? bs.week?.[i] ?? null : null));
  const fresh = bs.date === today;
  const send = (body) => act(async () => { await buddyApi.cheer(x.buddyId, body); setText(''); await load(); });
  return (<>
    <section className="panel versus">
      <div><span>{state.profile.name || 'You'}</span><b className="grade" data-g={grade(mine.score)}>{grade(mine.score)}</b><span>{pct(mine.score)}</span><span className="streak"><Flame size={14} />{mine.streak}</span></div>
      <div><span>{name}</span><b className="grade" data-g={fresh ? grade(bs.score) : ''}>{fresh ? grade(bs.score) : '–'}</b><span>{fresh ? pct(bs.score) : 'Nothing yet today'}</span><span className="streak"><Flame size={14} />{bs.date && bs.date >= addDays(today, -1) ? bs.streak || 0 : 0}</span></div>
      <table className="vs"><caption className="sr">This week's scores</caption><thead><tr><td />{DAY_SHORT.map((d) => <th key={d} scope="col">{d}</th>)}</tr></thead><tbody>
        <tr><th scope="row">{state.profile.name || 'You'}</th>{mine.week.map((p, i) => <td key={i}>{p ?? ''}</td>)}</tr><tr><th scope="row">{name}</th>{theirs.map((p, i) => <td key={i}>{p ?? ''}</td>)}</tr></tbody></table>
      {b && <p className="muted small">{name} last updated {ago(b.updated_at)}.</p>}
    </section>
    <section className="panel form"><h2>Cheers</h2><div className="row wrap">{PRESETS.map((p) => <button key={p} className="btn small" onClick={() => send(p)}>{p}</button>)}</div>
      <form className="quick-in" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text.trim()); }}><input aria-label="Message" maxLength={200} placeholder="Say something" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn primary" disabled={!text.trim()}><Send size={16} />Send</button></form>
      {err && <p className="error" role="alert">{err}</p>}
      <ul className="cheers">{x.cheers.map((c) => <li key={c.id} className={c.from_id === me ? 'mine' : ''}><p>{c.body}</p><span>{c.from_id === me ? 'You' : name}, {ago(c.created_at)}</span></li>)}</ul>
      {leaving ? <div className="row wrap"><span>Stop sharing scores with {name}?</span><button className="btn danger" onClick={() => act(async () => { await buddyApi.leave(); setLeaving(false); await load(); })}>Unpair</button><button className="btn" onClick={() => setLeaving(false)}>Stay paired</button></div> : <div><button className="link" onClick={() => setLeaving(true)}>Unpair</button></div>}
    </section></>);
}
