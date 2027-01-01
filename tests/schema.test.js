import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

// A real Postgres, with the few pieces of Supabase the migration leans on.
const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b', C = '00000000-0000-0000-0000-00000000000c';
let db;
const as = async (user, sql, params) => {
  await db.exec(`reset role; select set_config('test.uid', '${user || ''}', false); set role ${user ? 'authenticated' : 'anon'};`);
  try { return (await db.query(sql, params)).rows; } finally { await db.exec('reset role'); }
};
beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}');`);
  await db.exec(readFileSync('supabase/migrations/001_daily_grind.sql', 'utf8'));
}, 60000);

describe('cloud rules', () => {
  it('gives a signed-out visitor nothing', async () => {
    for (const t of ['dg_rows', 'dg_status', 'dg_buddies', 'dg_invites', 'dg_cheers']) await expect(as(null, `select * from ${t}`)).rejects.toThrow(/permission denied/);
    await expect(as(null, 'select dg_invite()')).rejects.toThrow(/permission denied/);
  });
  it('keeps each person to their own rows and numbers every write', async () => {
    const put = `insert into dg_rows (key, value) values ('profile', $1) on conflict (user_id, key) do update set value = excluded.value returning rev`;
    const [r1] = await as(A, put, [JSON.stringify({ n: 1 })]);
    const [r2] = await as(A, put, [JSON.stringify({ n: 2 })]);
    expect(Number(r2.rev)).toBeGreaterThan(Number(r1.rev));
    expect(await as(B, 'select * from dg_rows')).toEqual([]);
    expect(await as(B, `update dg_rows set value = '{}' returning key`)).toEqual([]);
    await expect(as(B, `insert into dg_rows (user_id, key, value) values ('${A}', 'x', '{}')`)).rejects.toThrow(/row-level security/);
  });
  it('pairs two people with a one-time code, and only shares the score', async () => {
    await as(A, `insert into dg_status (name, score) values ('Ana', '{"score":80}')`);
    expect(await as(B, 'select * from dg_status')).toEqual([]);
    await expect(as(B, `insert into dg_cheers (to_id, body) values ('${A}', 'hi')`)).rejects.toThrow(/row-level security/);
    await expect(as(B, `insert into dg_buddies values ('${B}', '${A}')`)).rejects.toThrow(/permission denied/);
    const [{ dg_invite: code }] = await as(A, 'select dg_invite()');
    await expect(as(B, 'select * from dg_invites')).rejects.toThrow(/permission denied/);
    await expect(as(A, 'select dg_join($1)', [code])).rejects.toThrow(/wrong or has expired/);
    await as(B, 'select dg_join($1)', [` ${code.toLowerCase()} `]);
    await expect(as(C, 'select dg_join($1)', [code])).rejects.toThrow(/wrong or has expired/);
    expect(await as(B, 'select name from dg_status')).toEqual([{ name: 'Ana' }]);
    expect(await as(B, 'select * from dg_rows')).toEqual([]);
    await as(B, `insert into dg_cheers (to_id, body) values ('${A}', 'Keep going')`);
    expect(await as(A, 'select body from dg_cheers')).toHaveLength(1);
    expect(await as(C, 'select body from dg_cheers')).toEqual([]);
    await expect(as(B, `insert into dg_cheers (from_id, to_id, body) values ('${A}', '${B}', 'fake')`)).rejects.toThrow(/row-level security/);
  });
  it('refuses a second buddy and expired codes, and either side can leave', async () => {
    const [{ dg_invite: code }] = await as(C, 'select dg_invite()');
    await expect(as(A, 'select dg_join($1)', [code])).rejects.toThrow(/already has a buddy/);
    await db.exec(`update dg_invites set expires_at = now() - interval '1 minute'`);
    await as(A, 'select dg_leave()');
    expect(await as(B, 'select * from dg_buddies')).toEqual([]);
    expect(await as(B, 'select * from dg_status')).toEqual([]);
    await expect(as(A, 'select dg_join($1)', [code])).rejects.toThrow(/expired/);
  });
});
