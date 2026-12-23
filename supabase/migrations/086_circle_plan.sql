-- 086_circle_plan.sql
--
-- Applied live on 2026-12-12 at the owner's request (docs/owner/supabase-migrations.md, K1-086-a).
-- K1, Friends round 4 (owner, 2026-12-12 night, "je mag bouwen", reels.md
-- note 64; .work/2026-12-12-friends-round4/decision.md "Data" and
-- decision-b.md sections 4 and 7.3). A group's plan from start to finish:
--
--   circles.vote_ends_at        when voting on a place ends (null: open). Kept
--                               in step with 080's vote_by both ways: a date
--                               becomes 23:59 that day in Europe/Brussels, a
--                               time becomes its Brussels date. No backfill,
--                               so a live group is not closed by an old date.
--   circles.votes_closed_at     the owner's "Stemmen sluiten" (circle_close_votes)
--   circles.chosen_proposal_id  the owner's pick at a tie only (circle_choose);
--                               otherwise the app derives the leader on read
--   circles.travel_style        the group's one travel style: only the priced
--                               fields (who, stay, lifestyle, way, extras, a
--                               name), never anyone's taste or limit. At most
--                               2 KB, known keys only (circle_set_style)
--   circles.travel_style_rev    rises on each owner pick, so an approval is
--                               for one pick only
--   circle_style_ok             a member's "Akkoord" on one rev (circle_style_ok());
--                               a new pick clears them all
--   circle_votes guard          once voting is closed (closed by the owner,
--                               or vote_ends_at has passed) a vote can no
--                               longer be cast or changed. INSERT and UPDATE
--                               only: DELETE stays open, so Leave, Remove a
--                               place and deleting the group keep working
--   circle_notes                a few shared lines per step (who, when,
--                               where, trip, done); members read, each author
--                               adds and deletes their own. Documents stay on
--                               the device (product principle): no bucket
--
-- Who writes: the owner, through SECURITY DEFINER functions that ask 078's
-- circle_role() first; vote_ends_at also by the owner directly (078's
-- "circles_update" policy is the owner's alone; the column grant joins it).
-- No client writes votes_closed_at, chosen_proposal_id, travel_style or
-- travel_style_rev directly, not even the owner.
--
-- IT IS ADDITIVE. Five columns on circles, two checks, two tables, two
-- triggers, four functions. No policy, grant or function of 078 to 085
-- changes meaning; 080's column grant on circles only grows by vote_ends_at.
--
-- THE APP WITHOUT THIS FILE. Once a session the app selects
-- circles.travel_style_rev with limit 1; 42703 (no such column) means 086 is
-- not there, and the step pages draw no clock, no "Stemmen sluiten", no style
-- approval and an empty notes sheet. Nothing is faked; under ?friendsmock a
-- fixture in memory stands in (src/together/circle/circlePlans.js).
--
-- Needs 078 and 080 live (they are). Pasting twice is safe.
-- Down: 086_circle_plan_down.sql.

begin;

do $$
begin
  if to_regclass('public.circles') is null or to_regprocedure('public.circle_role(uuid)') is null then
    raise exception 'Paste 078_circles.sql before 086_circle_plan.sql';
  end if;
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'circles' and column_name = 'vote_by') then
    raise exception 'Paste 080_circle_plans.sql before 086_circle_plan.sql';
  end if;
end $$;

-- ---------------------------------------------------------------- circles

alter table public.circles
  add column if not exists vote_ends_at       timestamptz,
  add column if not exists votes_closed_at    timestamptz,
  add column if not exists chosen_proposal_id uuid references public.circle_proposals(id) on delete set null,
  add column if not exists travel_style       jsonb,
  add column if not exists travel_style_rev   integer not null default 0;

-- The style is an object of known keys, at most 2 KB. The key list is the
-- priced part of src/lib/travelStyles.js normalizeStyle plus extras
-- (decision-b.md section 3); explore and days (the taste) are left out on
-- purpose, so no one's taste reaches the group.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'circles_travel_style_check') then
    alter table public.circles add constraint circles_travel_style_check check (
      travel_style_rev >= 0
      and (travel_style is null or (
        jsonb_typeof(travel_style) = 'object'
        and octet_length(travel_style::text) <= 2048
        and (travel_style - array['id', 'name', 'nameKey', 'template', 'tone', 'who', 'stay', 'lifestyle',
                                  'way', 'ways', 'priority', 'tradeoffs', 'extras']) = '{}'::jsonb
      ))
    );
  end if;
end $$;

-- The owner sets the deadline (date and time) straight on the row, as 080's
-- vote_by. 078's update policy is the owner's alone.
grant update (vote_ends_at) on public.circles to authenticated;

-- vote_by and vote_ends_at say the same thing: whichever changed wins. A
-- date alone means "through that day", 23:59 in Brussels (the app's home
-- time zone for group deadlines).
create or replace function public.circles_vote_end_sync()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  ends_changed boolean;
  by_changed   boolean;
begin
  -- OLD is only read on an update (on an insert it is not assigned).
  if tg_op = 'INSERT' then
    ends_changed := new.vote_ends_at is not null;
    by_changed := new.vote_by is not null;
  else
    ends_changed := new.vote_ends_at is distinct from old.vote_ends_at;
    by_changed := new.vote_by is distinct from old.vote_by;
  end if;
  if ends_changed then
    new.vote_by := case when new.vote_ends_at is null then null
                        else (new.vote_ends_at at time zone 'Europe/Brussels')::date end;
  elsif by_changed then
    new.vote_ends_at := case when new.vote_by is null then null
                             else (new.vote_by + time '23:59') at time zone 'Europe/Brussels' end;
  end if;
  return new;
end $$;
revoke all on function public.circles_vote_end_sync() from public, anon, authenticated;

drop trigger if exists circles_vote_end_sync on public.circles;
create trigger circles_vote_end_sync
  before insert or update on public.circles
  for each row execute function public.circles_vote_end_sync();

-- ---------------------------------------------------------------- the vote guard

-- INSERT and UPDATE only. A DELETE is never refused: leaving a group
-- (auth/circles.js leaveCircle), removing a place and deleting the group all
-- delete votes, and they must keep working after voting closed.
create or replace function public.circle_votes_closed_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  closed_at timestamptz;
  ends_at   timestamptz;
begin
  select k.votes_closed_at, k.vote_ends_at into closed_at, ends_at
    from public.circles k where k.id = new.circle_id;
  if closed_at is not null or (ends_at is not null and ends_at <= now()) then
    raise exception 'votes_closed' using errcode = 'P0001', hint = 'Voting on this group is closed.';
  end if;
  return new;
end $$;
revoke all on function public.circle_votes_closed_guard() from public, anon, authenticated;

drop trigger if exists circle_votes_closed_guard on public.circle_votes;
create trigger circle_votes_closed_guard
  before insert or update on public.circle_votes
  for each row execute function public.circle_votes_closed_guard();

-- ---------------------------------------------------------------- tables

create table if not exists public.circle_style_ok (
  circle_id uuid not null references public.circles(id) on delete cascade,
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  style_rev integer not null check (style_rev >= 1),
  at        timestamptz not null default now(),
  primary key (circle_id, user_id)
);

create table if not exists public.circle_notes (
  id         uuid primary key default gen_random_uuid(),
  circle_id  uuid not null references public.circles(id) on delete cascade,
  step       text not null check (step in ('who', 'when', 'where', 'trip', 'done')),
  author     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists circle_notes_circle_idx on public.circle_notes(circle_id, step, created_at);

alter table public.circle_style_ok enable row level security;
alter table public.circle_notes    enable row level security;

-- circle_style_ok: the group's members see who agreed; each writes and takes
-- back only their own (the function below is the usual way in, as it checks
-- the rev).
drop policy if exists "circle_style_ok_select" on public.circle_style_ok;
create policy "circle_style_ok_select" on public.circle_style_ok
  for select using ((select public.circle_role(circle_id)) in ('owner', 'joined'));
drop policy if exists "circle_style_ok_insert" on public.circle_style_ok;
create policy "circle_style_ok_insert" on public.circle_style_ok
  for insert with check (
    user_id = auth.uid()
    and (select public.circle_role(circle_id)) in ('owner', 'joined')
  );
drop policy if exists "circle_style_ok_delete" on public.circle_style_ok;
create policy "circle_style_ok_delete" on public.circle_style_ok
  for delete using (user_id = auth.uid());

-- circle_notes: members read every note of their group; an author adds and
-- deletes their own. No update: a note is said, not edited.
drop policy if exists "circle_notes_select" on public.circle_notes;
create policy "circle_notes_select" on public.circle_notes
  for select using ((select public.circle_role(circle_id)) in ('owner', 'joined'));
drop policy if exists "circle_notes_insert" on public.circle_notes;
create policy "circle_notes_insert" on public.circle_notes
  for insert with check (
    author = auth.uid()
    and (select public.circle_role(circle_id)) in ('owner', 'joined')
  );
drop policy if exists "circle_notes_delete" on public.circle_notes;
create policy "circle_notes_delete" on public.circle_notes
  for delete using (author = auth.uid());

-- Supabase grants every new table to anon and authenticated. Take it all
-- back, then grant by name: no anon, no update.
revoke all on public.circle_style_ok, public.circle_notes from public, anon, authenticated;
grant select, insert, delete on public.circle_style_ok, public.circle_notes to authenticated;

-- ---------------------------------------------------------------- functions
-- Each answers jsonb { ok, ... } or { error }.

-- The owner's "Stemmen sluiten" (p_closed true) and its undo (false). A
-- second close keeps the first time.
create or replace function public.circle_close_votes(c uuid, p_closed boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or public.circle_role(c) is distinct from 'owner' then
    return jsonb_build_object('error', 'not_owner');
  end if;
  update public.circles
     set votes_closed_at = case when coalesce(p_closed, true) then coalesce(votes_closed_at, now()) else null end,
         updated_at = now()
   where id = c;
  return jsonb_build_object('ok', true);
end $$;

-- The owner's pick at a tie: a place of this group, or null to clear it.
create or replace function public.circle_choose(c uuid, p_proposal uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null or public.circle_role(c) is distinct from 'owner' then
    return jsonb_build_object('error', 'not_owner');
  end if;
  if p_proposal is not null
     and not exists (select 1 from public.circle_proposals p where p.id = p_proposal and p.circle_id = c) then
    return jsonb_build_object('error', 'not_in_group');
  end if;
  update public.circles set chosen_proposal_id = p_proposal, updated_at = now() where id = c;
  return jsonb_build_object('ok', true);
end $$;

-- The owner sets (or, with null, clears) the group's travel style. The rev
-- rises and every approval goes, since they were for the old pick.
create or replace function public.circle_set_style(c uuid, p_style jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  style jsonb := case when p_style is null or jsonb_typeof(p_style) = 'null' then null else p_style end;
  rev integer;
begin
  if auth.uid() is null or public.circle_role(c) is distinct from 'owner' then
    return jsonb_build_object('error', 'not_owner');
  end if;
  if style is not null and jsonb_typeof(style) <> 'object' then
    return jsonb_build_object('error', 'bad_style');
  end if;
  update public.circles
     set travel_style = style, travel_style_rev = travel_style_rev + 1, updated_at = now()
   where id = c
  returning travel_style_rev into rev;
  delete from public.circle_style_ok where circle_id = c;
  return jsonb_build_object('ok', true, 'rev', rev);
exception when check_violation then
  return jsonb_build_object('error', 'bad_style');
end $$;

-- A joined member's "Akkoord" on the style as it is now. An approval for an
-- older rev answers 'stale', so a tap on a sheet left open does not agree
-- to a pick the member has not seen.
create or replace function public.circle_style_ok(c uuid, p_rev integer)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  cur integer;
  has_style boolean;
begin
  if auth.uid() is null or public.circle_role(c) is null or public.circle_role(c) not in ('owner', 'joined') then
    return jsonb_build_object('error', 'not_member');
  end if;
  select k.travel_style_rev, k.travel_style is not null into cur, has_style from public.circles k where k.id = c;
  if not coalesce(has_style, false) then
    return jsonb_build_object('error', 'no_style');
  end if;
  if p_rev is distinct from cur then
    return jsonb_build_object('error', 'stale', 'rev', cur);
  end if;
  insert into public.circle_style_ok (circle_id, user_id, style_rev, at)
  values (c, auth.uid(), cur, now())
  on conflict (circle_id, user_id) do update set style_rev = excluded.style_rev, at = excluded.at;
  return jsonb_build_object('ok', true, 'rev', cur);
end $$;

-- ------------------------------------------------------- execute grants
-- Postgres gives EXECUTE on a new function to PUBLIC, and Supabase's
-- defaults add anon and authenticated: take it back, grant the app's four.
revoke all on function public.circle_close_votes(uuid, boolean) from public, anon, authenticated;
revoke all on function public.circle_choose(uuid, uuid) from public, anon, authenticated;
revoke all on function public.circle_set_style(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.circle_style_ok(uuid, integer) from public, anon, authenticated;
grant execute on function public.circle_close_votes(uuid, boolean) to authenticated;
grant execute on function public.circle_choose(uuid, uuid) to authenticated;
grant execute on function public.circle_set_style(uuid, jsonb) to authenticated;
grant execute on function public.circle_style_ok(uuid, integer) to authenticated;

-- ---------------------------------------------------------------- restore
-- After a roll back (086_circle_plan_down.sql copies 086's data to the
-- private schema `archive`), pasting this file again puts it back and drops
-- the copy. Only rows whose group, member and proposal still exist come
-- back; a deadline comes back only when 080's vote_by has not changed since,
-- so a date set during the roll back wins. Without the archive (the usual
-- case) this block does nothing. Added 2026-12-13 (K1 round 4 follow-up),
-- after this file was applied live; a nothing-to-do paste is unchanged.
do $$
begin
  if to_regclass('archive.circle_plan_086_circles') is not null then
    update public.circles k set
      travel_style       = a.travel_style,
      travel_style_rev   = greatest(k.travel_style_rev, a.travel_style_rev),
      votes_closed_at    = a.votes_closed_at,
      chosen_proposal_id = case when exists (select 1 from public.circle_proposals p where p.id = a.chosen_proposal_id)
                                then a.chosen_proposal_id end,
      vote_ends_at       = case when k.vote_by is not distinct from a.vote_by then a.vote_ends_at else k.vote_ends_at end
      from archive.circle_plan_086_circles a
     where a.circle_id = k.id;
    drop table archive.circle_plan_086_circles;
  end if;
  if to_regclass('archive.circle_plan_086_style_ok') is not null then
    insert into public.circle_style_ok (circle_id, user_id, style_rev, at)
    select a.circle_id, a.user_id, a.style_rev, a.at
      from archive.circle_plan_086_style_ok a
     where exists (select 1 from public.circles k where k.id = a.circle_id)
       and exists (select 1 from auth.users u where u.id = a.user_id)
    on conflict (circle_id, user_id) do nothing;
    drop table archive.circle_plan_086_style_ok;
  end if;
  if to_regclass('archive.circle_plan_086_notes') is not null then
    insert into public.circle_notes (id, circle_id, step, author, body, created_at)
    select a.id, a.circle_id, a.step, a.author, a.body, a.created_at
      from archive.circle_plan_086_notes a
     where exists (select 1 from public.circles k where k.id = a.circle_id)
       and exists (select 1 from auth.users u where u.id = a.author)
    on conflict (id) do nothing;
    drop table archive.circle_plan_086_notes;
  end if;
end $$;

-- ---------------------------------------------------------------- self-check
do $$
declare
  t text;
  f text;
begin
  foreach t in array array['circle_style_ok', 'circle_notes'] loop
    if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = t and rowsecurity) then
      raise exception 'RLS is off on %', t;
    end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('anon', 'public.' || t, 'insert')
       or has_table_privilege('authenticated', 'public.' || t, 'update') then
      raise exception 'a grant on % is wrong', t;
    end if;
  end loop;
  foreach t in array array['votes_closed_at', 'chosen_proposal_id', 'travel_style', 'travel_style_rev'] loop
    if has_column_privilege('authenticated', 'public.circles', t, 'UPDATE') then
      raise exception 'circles.% must not be granted for update', t;
    end if;
  end loop;
  if not has_column_privilege('authenticated', 'public.circles', 'vote_ends_at', 'UPDATE') then
    raise exception 'circles.vote_ends_at lacks its update grant';
  end if;
  foreach f in array array['circle_close_votes(uuid, boolean)', 'circle_choose(uuid, uuid)',
                           'circle_set_style(uuid, jsonb)', 'circle_style_ok(uuid, integer)'] loop
    if has_function_privilege('anon', 'public.' || f, 'execute')
       or not has_function_privilege('authenticated', 'public.' || f, 'execute') then
      raise exception 'execute grant on % is wrong', f;
    end if;
  end loop;
  foreach f in array array['circles_vote_end_sync()', 'circle_votes_closed_guard()'] loop
    if has_function_privilege('authenticated', 'public.' || f, 'execute') then
      raise exception 'trigger function % must not be callable', f;
    end if;
  end loop;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('circles_vote_end_sync', 'circle_votes_closed_guard', 'circle_close_votes',
                         'circle_choose', 'circle_set_style', 'circle_style_ok')
       and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) s where s like 'search_path=%')
  ) then
    raise exception 'a 086 function does not pin its search_path';
  end if;
  raise notice 'circle plan self-check passed';
end $$;

commit;
