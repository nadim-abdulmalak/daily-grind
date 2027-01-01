-- Daily Grind cloud sync + Buddy. Safe to run in a project that hosts other
-- apps: everything is prefixed dg_ and nothing existing is touched.
--
-- Every table has row level security. The public key in the web page can do
-- nothing at all without a signed-in user.

-- One row per thing (habit, day, week…), so two devices rarely collide.
create table public.dg_rows (
  user_id    uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  key        text   not null check (length(key) between 1 and 120),
  value      jsonb  not null check (pg_column_size(value) < 65536),
  rev        bigint not null default 0,
  primary key (user_id, key)
);
create sequence public.dg_rev;
create index dg_rows_rev on public.dg_rows (user_id, rev);

-- What a buddy may see. Scores only: never habit names, notes or mood.
create table public.dg_status (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name       text not null default '' check (length(name) <= 40),
  score      jsonb not null default '{}' check (pg_column_size(score) < 2048),
  updated_at timestamptz not null default now()
);
create table public.dg_buddies (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  buddy_id uuid not null unique references auth.users (id) on delete cascade,
  check (user_id <> buddy_id)
);
create table public.dg_invites (
  code       text primary key,
  user_id    uuid not null unique references auth.users (id) on delete cascade,
  expires_at timestamptz not null
);
create table public.dg_cheers (
  id         bigint generated always as identity primary key,
  from_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_id      uuid not null references auth.users (id) on delete cascade,
  body       text not null check (length(btrim(body)) between 1 and 200),
  created_at timestamptz not null default now()
);
create index dg_cheers_pair on public.dg_cheers (to_id, from_id, id desc);
create index dg_cheers_from on public.dg_cheers (from_id);

create function public.dg_touch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.rev := nextval('public.dg_rev');
  return new;
end $$;
create trigger dg_rows_touch before insert or update on public.dg_rows
  for each row execute function public.dg_touch();

alter table public.dg_rows    enable row level security;
alter table public.dg_status  enable row level security;
alter table public.dg_buddies enable row level security;
alter table public.dg_invites enable row level security;
alter table public.dg_cheers  enable row level security;

create policy dg_rows_own on public.dg_rows for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy dg_buddies_read on public.dg_buddies for select to authenticated
  using ((select auth.uid()) = user_id);

create policy dg_status_read on public.dg_status for select to authenticated
  using ((select auth.uid()) = user_id or user_id in
    (select b.buddy_id from public.dg_buddies b where b.user_id = (select auth.uid())));
create policy dg_status_insert on public.dg_status for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy dg_status_update on public.dg_status for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy dg_cheers_read on public.dg_cheers for select to authenticated
  using ((select auth.uid()) in (from_id, to_id));
create policy dg_cheers_send on public.dg_cheers for insert to authenticated
  with check ((select auth.uid()) = from_id and to_id in
    (select b.buddy_id from public.dg_buddies b where b.user_id = (select auth.uid())));

-- Pairing goes through these three functions only. dg_invites has no policy,
-- so nobody can list or guess-read codes.
create function public.dg_invite() returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); c text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  c := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.dg_invites (code, user_id, expires_at) values (c, me, now() + interval '2 days')
    on conflict (user_id) do update set code = excluded.code, expires_at = excluded.expires_at;
  return c;
end $$;

create function public.dg_join(invite text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); them uuid;
begin
  if me is null then raise exception 'Sign in first'; end if;
  delete from public.dg_invites i
    where i.code = upper(btrim(invite)) and i.expires_at > now() and i.user_id <> me
    returning i.user_id into them;
  if them is null then raise exception 'That code is wrong or has expired'; end if;
  if exists (select 1 from public.dg_buddies b where b.user_id in (me, them)) then
    raise exception 'One of you already has a buddy';
  end if;
  insert into public.dg_buddies (user_id, buddy_id) values (me, them), (them, me);
end $$;

create function public.dg_leave() returns void
language sql security definer set search_path = '' as $$
  delete from public.dg_buddies b where auth.uid() in (b.user_id, b.buddy_id);
$$;

revoke all on public.dg_rows, public.dg_status, public.dg_buddies, public.dg_invites, public.dg_cheers from anon, authenticated;
revoke all on sequence public.dg_rev from public, anon, authenticated;
revoke all on function public.dg_touch(), public.dg_invite(), public.dg_join(text), public.dg_leave() from public, anon, authenticated;
grant select, insert, update, delete on public.dg_rows to authenticated;
grant select, insert, update on public.dg_status to authenticated;
grant select on public.dg_buddies to authenticated;
grant select, insert on public.dg_cheers to authenticated;
grant execute on function public.dg_invite(), public.dg_join(text), public.dg_leave() to authenticated;
