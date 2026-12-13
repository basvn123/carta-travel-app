-- Throwaway-database test of 086_circle_plan.sql and its down file (K1,
-- Friends round 4: a group's plan from start to finish). NEVER run against
-- the live project: it creates and drops a database named t086. Run with psql
-- from the repo root on a scratch cluster, e.g. port 55486:
--   psql -h 127.0.0.1 -p 55486 -U postgres -d postgres -f supabase/diagnostics/086_circle_plan_test.sql
-- Expect "circle plan self-check passed" (twice), "T086 old group kept open",
-- "T086 deadline closes and opens", "T086 scenario passed", "circle plan removed" (twice: the down
-- pasted twice), "T086 down keeps the data", "down ok, group kept", then 086 again with
-- "T086 restore passed", its down once more, and at the very end "T086 all passed".
--
-- Stubs only what Supabase and the older files give (as 085's test does); on
-- top it runs the REAL 055, 058, 077, 078, 082, 083, 080, 081, 084 and 085 in
-- the live project's order (082 and 083 went live before 080), so their
-- policies and triggers are the ones tested next to 086's. The scenario acts
-- as the role the app would use, never as the superuser, except to set the
-- scene.
\set ON_ERROR_STOP 1
drop database if exists t086;
create database t086;
\c t086
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- What Supabase does for every new object in public.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

create table public.trip_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text, display_name text, avatar_emoji text);
create table public.friendships (
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null);
-- 012's function, word for word.
create or replace function public.link_status_with_me(other uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select f.status
    from public.friendships f
   where auth.uid() is not null
     and least(f.requester_id, f.addressee_id) = least(auth.uid(), other)
     and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), other)
   limit 1;
$$;

create table public.trip_plan_stops (
  id uuid primary key default gen_random_uuid(),
  trip_plan_id uuid not null references public.trip_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position int not null,
  destination_id text not null,
  city text not null,
  arrive_date date,
  depart_date date);

\i supabase/migrations/055_group_trips.sql
\i supabase/migrations/058_group_expenses.sql
\i supabase/migrations/077_group_expenses_split.sql
\i supabase/migrations/078_circles.sql
\i supabase/migrations/082_group_links.sql
\i supabase/migrations/083_group_seats.sql
\i supabase/migrations/080_circle_plans.sql
\i supabase/migrations/081_circle_decided_leave.sql
\i supabase/migrations/084_circle_purse.sql
\i supabase/migrations/085_circle_cover.sql

create schema t86;
grant usage on schema t86 to anon, authenticated;
create function t86.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;

-- The people: Ana (u1) owns the groups; Bas (u2) joins; Jo (u4) stays
-- invited; Eve (u5) is outside.
insert into auth.users values
  ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'),
  ('44444444-4444-4444-8444-444444444444'), ('55555555-5555-4555-8555-555555555555');
insert into public.profiles (user_id, handle, display_name)
select id, 'h' || left(id::text, 1), 'P' || left(id::text, 1) from auth.users;
insert into public.friendships (requester_id, addressee_id, status) values
  ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222', 'accepted'),
  ('11111111-1111-4111-8111-111111111111', '44444444-4444-4444-8444-444444444444', 'accepted');

-- A live group from before 086, with an old vote_by long past: 086 must not
-- close it (no backfill).
insert into public.circles (id, owner_id, name, vote_by)
values ('0d0d0d0d-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Oud', '2020-01-05');
insert into public.circle_members (circle_id, user_id, invited_by, status, responded_at)
values ('0d0d0d0d-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'joined', now());
insert into public.circle_proposals (id, circle_id, destination_id, created_by)
values ('0d0d0d0d-0000-4000-8000-0000000000a1', '0d0d0d0d-0000-4000-8000-000000000001', 'LIS', '11111111-1111-4111-8111-111111111111');

\i supabase/migrations/086_circle_plan.sql
-- twice is safe
\i supabase/migrations/086_circle_plan.sql

do $$
declare
  old_c constant uuid := '0d0d0d0d-0000-4000-8000-000000000001';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
begin
  if (select vote_ends_at from public.circles where id = old_c) is not null then
    raise exception 'an old vote_by was backfilled into vote_ends_at';
  end if;
  perform t86.act('authenticated', u2::text);
  insert into public.circle_votes (circle_id, proposal_id, user_id, value)
  values (old_c, '0d0d0d0d-0000-4000-8000-0000000000a1', u2, 1);
  perform t86.act('none', '');
  raise notice 'T086 old group kept open';
end $$;

do $$
declare
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u4 constant uuid := '44444444-4444-4444-8444-444444444444';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  old_p constant uuid := '0d0d0d0d-0000-4000-8000-0000000000a1';
  c uuid := gen_random_uuid();
  p1 uuid := gen_random_uuid();
  p2 uuid := gen_random_uuid();
  j jsonb; r record; n int;
begin
  perform t86.act('authenticated', u1::text);
  insert into public.circles (id, owner_id, name) values (c, u1, 'Familie');
  insert into public.circle_members (circle_id, user_id, invited_by, status)
  values (c, u2, u1, 'invited'), (c, u4, u1, 'invited');
  insert into public.circle_proposals (id, circle_id, destination_id) values (p1, c, 'LIS');
  perform t86.act('authenticated', u2::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u2;
  insert into public.circle_proposals (id, circle_id, destination_id) values (p2, c, 'SPU');

  -- 1. vote_by and vote_ends_at in step, both ways, in Brussels time.
  perform t86.act('authenticated', u1::text);
  update public.circles set vote_by = '2027-06-20' where id = c;
  select vote_by, vote_ends_at into r from public.circles where id = c;
  if r.vote_ends_at <> timestamptz '2027-06-20 21:59:00+00' then raise exception 'a date did not become 23:59 Brussels: %', r; end if;
  update public.circles set vote_ends_at = '2027-07-01 22:30:00+00' where id = c;
  select vote_by, vote_ends_at into r from public.circles where id = c;
  if r.vote_by <> date '2027-07-02' then raise exception 'a time did not become its Brussels date: %', r; end if;
  update public.circles set vote_by = null where id = c;
  if (select vote_ends_at from public.circles where id = c) is not null then raise exception 'clearing vote_by left a time'; end if;
  update public.circles set vote_ends_at = '2027-08-01 18:00:00+00' where id = c;
  if (select vote_by from public.circles where id = c) <> date '2027-08-01' then raise exception 'vote_by not set from the time'; end if;
  -- Bas (a member) cannot move the deadline: the update matches no row.
  perform t86.act('authenticated', u2::text);
  update public.circles set vote_ends_at = now() where id = c;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'a member moved the deadline'; end if;

  -- 2. Open: Bas votes and changes his vote.
  insert into public.circle_votes (circle_id, proposal_id, user_id, value) values (c, p1, u2, 1);
  update public.circle_votes set value = -1, updated_at = now() where proposal_id = p1 and user_id = u2;

  -- 3. The owner closes: no new vote and no change; a take-back (delete) still works.
  j := public.circle_close_votes(c, true);
  if (j ->> 'error') is distinct from 'not_owner' then raise exception 'a member closed the votes: %', j; end if;
  perform t86.act('authenticated', u1::text);
  j := public.circle_close_votes(c, true);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'owner close: %', j; end if;
  perform t86.act('authenticated', u2::text);
  begin
    insert into public.circle_votes (circle_id, proposal_id, user_id, value) values (c, p2, u2, 1);
    raise exception 'a vote went in after close';
  exception when raise_exception then if sqlerrm <> 'votes_closed' then raise; end if; end;
  begin
    update public.circle_votes set value = 1 where proposal_id = p1 and user_id = u2;
    raise exception 'a vote changed after close';
  exception when raise_exception then if sqlerrm <> 'votes_closed' then raise; end if; end;
  delete from public.circle_votes where proposal_id = p1 and user_id = u2;
  if exists (select 1 from public.circle_votes where proposal_id = p1 and user_id = u2) then raise exception 'take-back refused after close'; end if;

  -- 4. Reopen, then a deadline that has passed closes it again.
  perform t86.act('authenticated', u1::text);
  j := public.circle_close_votes(c, false);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'owner reopen: %', j; end if;
  perform t86.act('authenticated', u2::text);
  insert into public.circle_votes (circle_id, proposal_id, user_id, value) values (c, p2, u2, 1);
  perform t86.act('authenticated', u1::text);
  update public.circles set vote_ends_at = now() - interval '1 minute' where id = c;
  begin
    insert into public.circle_votes (circle_id, proposal_id, user_id, value) values (c, p1, u1, 1);
    raise exception 'a vote went in after the deadline';
  exception when raise_exception then if sqlerrm <> 'votes_closed' then raise; end if; end;
  -- A new deadline in the future opens it again.
  update public.circles set vote_ends_at = now() + interval '1 day' where id = c;
  insert into public.circle_votes (circle_id, proposal_id, user_id, value) values (c, p1, u1, 1);

  perform t86.act('none', '');
  raise notice 'T086 deadline closes and opens';
end $$;

do $$
declare
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u4 constant uuid := '44444444-4444-4444-8444-444444444444';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  old_p constant uuid := '0d0d0d0d-0000-4000-8000-0000000000a1';
  c uuid := gen_random_uuid();
  p1 uuid := gen_random_uuid();
  p2 uuid := gen_random_uuid();
  style constant jsonb := '{"name":"Comfort","stay":"hotel","lifestyle":{"preset":"mid"},"way":"plane","who":{"kind":"friends","adults":3},"extras":{"souvenirs":25,"buffer_pct":5}}';
  j jsonb; r record; n int;
begin
  perform t86.act('authenticated', u1::text);
  insert into public.circles (id, owner_id, name) values (c, u1, 'Familie');
  insert into public.circle_members (circle_id, user_id, invited_by, status)
  values (c, u2, u1, 'invited'), (c, u4, u1, 'invited');
  insert into public.circle_proposals (id, circle_id, destination_id) values (p1, c, 'LIS'), (p2, c, 'SPU');
  perform t86.act('authenticated', u2::text);
  update public.circle_members set status = 'joined', responded_at = now() where circle_id = c and user_id = u2;
  insert into public.circle_votes (circle_id, proposal_id, user_id, value) values (c, p2, u2, 1);

  -- 5. The tie pick: the owner's only, and only a place of this group.
  j := public.circle_choose(c, p1);
  if (j ->> 'error') is distinct from 'not_owner' then raise exception 'a member picked: %', j; end if;
  perform t86.act('authenticated', u1::text);
  j := public.circle_choose(c, old_p);
  if (j ->> 'error') is distinct from 'not_in_group' then raise exception 'another group''s place was picked: %', j; end if;
  j := public.circle_choose(c, p2);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'owner pick: %', j; end if;
  begin
    update public.circles set chosen_proposal_id = p1 where id = c;
    raise exception 'the owner wrote chosen_proposal_id directly';
  exception when insufficient_privilege then null; end;

  -- 6. With votes closed, a place with votes can still be removed (DELETE
  -- open), and the pick on it clears.
  j := public.circle_close_votes(c, true);
  delete from public.circle_proposals where id = p2;
  if exists (select 1 from public.circle_votes where proposal_id = p2) then raise exception 'votes of a removed place left'; end if;
  if (select chosen_proposal_id from public.circles where id = c) is not null then raise exception 'the pick did not clear'; end if;

  -- 7. The group's style: the owner sets it, a member agrees, a new pick clears.
  j := public.circle_set_style(c, style);
  if (j ->> 'ok') is distinct from 'true' or (j ->> 'rev')::int <> 1 then raise exception 'owner style: %', j; end if;
  perform t86.act('authenticated', u2::text);
  j := public.circle_set_style(c, style);
  if (j ->> 'error') is distinct from 'not_owner' then raise exception 'a member set the style: %', j; end if;
  j := public.circle_style_ok(c, 0);
  if (j ->> 'error') is distinct from 'stale' then raise exception 'an old rev was agreed: %', j; end if;
  j := public.circle_style_ok(c, 1);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'member ok: %', j; end if;
  j := public.circle_style_ok(c, 1);
  if (j ->> 'ok') is distinct from 'true' then raise exception 'second ok: %', j; end if;
  select count(*) into n from public.circle_style_ok where circle_id = c;
  if n <> 1 then raise exception 'a member reads % approvals, not 1', n; end if;
  begin
    insert into public.circle_style_ok (circle_id, user_id, style_rev) values (c, u1, 1);
    raise exception 'a member agreed for the owner';
  exception when insufficient_privilege then null; end;
  perform t86.act('authenticated', u4::text);
  j := public.circle_style_ok(c, 1);
  if (j ->> 'error') is distinct from 'not_member' then raise exception 'an invited person agreed: %', j; end if;
  perform t86.act('authenticated', u5::text);
  if exists (select 1 from public.circle_style_ok where circle_id = c) then raise exception 'an outsider read the approvals'; end if;
  perform t86.act('authenticated', u1::text);
  j := public.circle_set_style(c, style || '{"stay":"hostel"}');
  if (j ->> 'rev')::int <> 2 then raise exception 'the rev did not rise: %', j; end if;
  if exists (select 1 from public.circle_style_ok where circle_id = c) then raise exception 'a new pick kept the approvals'; end if;
  -- Unknown keys (the taste), too big, or not an object: refused, nothing changes.
  j := public.circle_set_style(c, style || '{"explore":{"likes":["beach"]}}');
  if (j ->> 'error') is distinct from 'bad_style' then raise exception 'taste got in: %', j; end if;
  j := public.circle_set_style(c, jsonb_build_object('name', repeat('x', 2100)));
  if (j ->> 'error') is distinct from 'bad_style' then raise exception 'too big: %', j; end if;
  j := public.circle_set_style(c, '[1,2]');
  if (j ->> 'error') is distinct from 'bad_style' then raise exception 'an array: %', j; end if;
  select travel_style ->> 'stay' as stay, travel_style_rev as rev into r from public.circles where id = c;
  if r.stay <> 'hostel' or r.rev <> 2 then raise exception 'a refused style changed the row: %', r; end if;
  begin
    update public.circles set travel_style = '{}' where id = c;
    raise exception 'the owner wrote travel_style directly';
  exception when insufficient_privilege then null; end;
  begin
    update public.circles set votes_closed_at = null where id = c;
    raise exception 'the owner wrote votes_closed_at directly';
  exception when insufficient_privilege then null; end;
  perform t86.act('anon', '');
  begin
    j := public.circle_set_style(c, style);
    raise exception 'anon set a style';
  exception when insufficient_privilege then null; end;
  begin
    j := public.circle_close_votes(c, false);
    raise exception 'anon reopened';
  exception when insufficient_privilege then null; end;

  -- 8. Notes: members read every note, an author adds and deletes their own.
  perform t86.act('authenticated', u2::text);
  insert into public.circle_notes (circle_id, step, body) values (c, 'where', 'Lissabon in juli is heet');
  begin
    insert into public.circle_notes (circle_id, step, body) values (c, 'where', repeat('a', 1001));
    raise exception 'a 1001 character note went in';
  exception when check_violation then null; end;
  begin
    insert into public.circle_notes (circle_id, step, body) values (c, 'cost', 'x');
    raise exception 'an unknown step went in';
  exception when check_violation then null; end;
  begin
    insert into public.circle_notes (circle_id, step, body, author) values (c, 'who', 'x', u1);
    raise exception 'a note went in under someone else''s name';
  exception when insufficient_privilege then null; end;
  begin
    update public.circle_notes set body = 'changed' where circle_id = c;
    raise exception 'a note was edited';
  exception when insufficient_privilege then null; end;
  perform t86.act('authenticated', u4::text);
  begin
    insert into public.circle_notes (circle_id, step, body) values (c, 'who', 'hoi');
    raise exception 'an invited person wrote a note';
  exception when insufficient_privilege then null; end;
  if exists (select 1 from public.circle_notes where circle_id = c) then raise exception 'an invited person read the notes'; end if;
  perform t86.act('authenticated', u5::text);
  if exists (select 1 from public.circle_notes where circle_id = c) then raise exception 'an outsider read the notes'; end if;
  perform t86.act('authenticated', u1::text);
  select count(*) into n from public.circle_notes where circle_id = c and step = 'where';
  if n <> 1 then raise exception 'the owner reads % notes, not 1', n; end if;
  delete from public.circle_notes where circle_id = c;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'the owner deleted a member''s note'; end if;
  perform t86.act('anon', '');
  begin
    perform 1 from public.circle_notes limit 1;
    raise exception 'anon read the notes';
  exception when insufficient_privilege then null; end;
  perform t86.act('authenticated', u2::text);
  delete from public.circle_notes where circle_id = c;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'the author could not delete their note'; end if;

  -- 9. With votes closed, Bas still leaves (votes, days, member row), as
  -- auth/circles.js leaveCircle does; then the owner deletes the group.
  insert into public.circle_notes (circle_id, step, body) values (c, 'who', 'tot later');
  delete from public.circle_votes where circle_id = c and user_id = u2;
  delete from public.circle_availability where circle_id = c and user_id = u2;
  delete from public.circle_members where circle_id = c and user_id = u2;
  perform t86.act('authenticated', u1::text);
  delete from public.circles where id = c;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'the owner could not delete a closed group'; end if;

  perform t86.act('none', '');
  if exists (select 1 from public.circle_notes where circle_id = c) then raise exception 'notes outlived their group'; end if;
  raise notice 'T086 scenario passed';
end $$;

-- 2026-12-13 (K1 round 4 follow-up): the down keeps 086's data in the
-- private archive and pasting 086 again puts it back. The old group gets a
-- style, an approval, a closed vote and a note to keep.
do $$
declare k record;
begin
  select id, owner_id into k from public.circles where name = 'Oud';
  update public.circles set travel_style = '{"stay": "dorm", "name": "Samen"}', travel_style_rev = 2, votes_closed_at = now() where id = k.id;
  insert into public.circle_style_ok (circle_id, user_id, style_rev) values (k.id, k.owner_id, 2);
  insert into public.circle_notes (circle_id, step, body, author) values (k.id, 'where', 'Neem een jas mee', k.owner_id);
end $$;

\i supabase/migrations/086_circle_plan_down.sql
\i supabase/migrations/086_circle_plan_down.sql
do $$
declare k uuid;
begin
  select id into k from public.circles where name = 'Oud';
  if (select travel_style ->> 'stay' from archive.circle_plan_086_circles where circle_id = k) is distinct from 'dorm' then
    raise exception 'the down file did not keep the style';
  end if;
  if (select count(*) from archive.circle_plan_086_style_ok where circle_id = k) <> 1 then raise exception 'the down file did not keep the approval'; end if;
  if (select count(*) from archive.circle_plan_086_notes where circle_id = k) <> 1 then raise exception 'the down file did not keep the note'; end if;
  if has_schema_privilege('authenticated', 'archive', 'usage') or has_schema_privilege('anon', 'archive', 'usage')
     or has_table_privilege('authenticated', 'archive.circle_plan_086_notes', 'select') then
    raise exception 'the archive is readable by an app role';
  end if;
  raise notice 'T086 down keeps the data';
end $$;
do $$
begin
  if (select count(*) from public.circles where name = 'Oud') <> 1 then raise exception 'the down file lost a group'; end if;
  if not exists (select 1 from public.circle_votes where proposal_id = '0d0d0d0d-0000-4000-8000-0000000000a1') then raise exception 'the down file lost a vote'; end if;
  if (select vote_by from public.circles where name = 'Oud') <> date '2020-01-05' then raise exception 'the down file lost vote_by'; end if;
  if exists (select 1 from information_schema.columns where table_name = 'circles'
              and column_name in ('vote_ends_at', 'votes_closed_at', 'chosen_proposal_id', 'travel_style', 'travel_style_rev')) then
    raise exception '086 columns left';
  end if;
  if to_regclass('public.circle_notes') is not null or to_regclass('public.circle_style_ok') is not null then raise exception '086 tables left'; end if;
  if exists (select 1 from pg_proc where proname in ('circle_close_votes', 'circle_choose', 'circle_set_style', 'circle_style_ok',
                                                      'circles_vote_end_sync', 'circle_votes_closed_guard')) then
    raise exception '086 functions left';
  end if;
  raise notice 'down ok, group kept';
end $$;
\i supabase/migrations/086_circle_plan.sql
do $$
declare k record;
begin
  select * into k from public.circles where name = 'Oud';
  if k.travel_style ->> 'stay' is distinct from 'dorm' or k.travel_style_rev <> 2 or k.votes_closed_at is null then
    raise exception 'pasting 086 again did not restore the group''s style and close';
  end if;
  -- 'Oud' never had a deadline time (no backfill): it stays empty, vote_by stays.
  if k.vote_ends_at is not null or k.vote_by <> date '2020-01-05' then raise exception 'the restore moved the deadline'; end if;
  if (select count(*) from public.circle_style_ok where circle_id = k.id and style_rev = 2) <> 1 then raise exception 'the approval did not come back'; end if;
  if (select count(*) from public.circle_notes where circle_id = k.id) <> 1 then raise exception 'the note did not come back'; end if;
  if to_regclass('archive.circle_plan_086_circles') is not null or to_regclass('archive.circle_plan_086_notes') is not null
     or to_regclass('archive.circle_plan_086_style_ok') is not null then
    raise exception 'the archive was not dropped after the restore';
  end if;
  raise notice 'T086 restore passed';
end $$;
\i supabase/migrations/086_circle_plan_down.sql
select 'T086 all passed' as result;
