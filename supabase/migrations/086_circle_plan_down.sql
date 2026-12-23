-- 086_circle_plan_down.sql
--
-- *** DOWN MIGRATION FOR 086, APPLIED BY THE OWNER ONLY TO ROLL BACK
-- "A GROUP'S PLAN FROM START TO FINISH" (K1, Friends round 4). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- NOTHING IS LOST (K1 round 4 follow-up, 2026-12-13; before this the down
-- deleted it for good). Before anything is dropped, 086's data is copied to
-- the private schema `archive`, which the API does not serve and no app role
-- can read:
--   archive.circle_plan_086_circles   each group's voting deadline time,
--                                     "Stemmen sluiten", the tie pick, the
--                                     travel style and its rev (and 080's
--                                     vote_by at that moment)
--   archive.circle_plan_086_style_ok  every "Akkoord"
--   archive.circle_plan_086_notes     every note on a step
-- Pasting 086_circle_plan.sql again puts them back (its last block) and then
-- drops the archive tables. To throw the copy away instead, drop the three
-- tables by hand.
-- KEPT IN PLACE: every group, member, proposal, vote, date range, budget and
-- cover.
--
-- Revert the app's use of 086 first (`git revert`); an app that probes first
-- (a select of circles.travel_style_rev, 42703) hides the clock, "Stemmen
-- sluiten", the style approval and the notes by itself.

begin;

create schema if not exists archive;
revoke all on schema archive from public, anon, authenticated;

create table if not exists archive.circle_plan_086_circles (
  circle_id          uuid primary key,
  vote_by            date,
  vote_ends_at       timestamptz,
  votes_closed_at    timestamptz,
  chosen_proposal_id uuid,
  travel_style       jsonb,
  travel_style_rev   integer not null default 0,
  saved_at           timestamptz not null default now()
);
create table if not exists archive.circle_plan_086_style_ok (
  circle_id uuid not null,
  user_id   uuid not null,
  style_rev integer not null,
  at        timestamptz not null,
  primary key (circle_id, user_id)
);
create table if not exists archive.circle_plan_086_notes (
  id         uuid primary key,
  circle_id  uuid not null,
  step       text not null,
  author     uuid not null,
  body       text not null,
  created_at timestamptz not null
);
revoke all on archive.circle_plan_086_circles, archive.circle_plan_086_style_ok, archive.circle_plan_086_notes
  from public, anon, authenticated;

-- The copy. Guarded, so a second paste (086 already gone) copies nothing and
-- keeps the first copy.
do $$
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'circles' and column_name = 'travel_style_rev') then
    insert into archive.circle_plan_086_circles
      (circle_id, vote_by, vote_ends_at, votes_closed_at, chosen_proposal_id, travel_style, travel_style_rev)
    select id, vote_by, vote_ends_at, votes_closed_at, chosen_proposal_id, travel_style, travel_style_rev
      from public.circles
     where vote_ends_at is not null or votes_closed_at is not null or chosen_proposal_id is not null
        or travel_style is not null or travel_style_rev > 0
    on conflict (circle_id) do update set
      vote_by = excluded.vote_by, vote_ends_at = excluded.vote_ends_at,
      votes_closed_at = excluded.votes_closed_at, chosen_proposal_id = excluded.chosen_proposal_id,
      travel_style = excluded.travel_style, travel_style_rev = excluded.travel_style_rev, saved_at = now();
  end if;
  if to_regclass('public.circle_style_ok') is not null then
    insert into archive.circle_plan_086_style_ok (circle_id, user_id, style_rev, at)
    select circle_id, user_id, style_rev, at from public.circle_style_ok
    on conflict (circle_id, user_id) do update set style_rev = excluded.style_rev, at = excluded.at;
  end if;
  if to_regclass('public.circle_notes') is not null then
    insert into archive.circle_plan_086_notes (id, circle_id, step, author, body, created_at)
    select id, circle_id, step, author, body, created_at from public.circle_notes
    on conflict (id) do nothing;
  end if;
end $$;

drop trigger if exists circle_votes_closed_guard on public.circle_votes;
drop trigger if exists circles_vote_end_sync on public.circles;
drop function if exists public.circle_votes_closed_guard();
drop function if exists public.circles_vote_end_sync();
drop function if exists public.circle_close_votes(uuid, boolean);
drop function if exists public.circle_choose(uuid, uuid);
drop function if exists public.circle_set_style(uuid, jsonb);
drop function if exists public.circle_style_ok(uuid, integer);
drop table if exists public.circle_notes;
drop table if exists public.circle_style_ok;
alter table public.circles drop constraint if exists circles_travel_style_check;
alter table public.circles
  drop column if exists vote_ends_at,
  drop column if exists votes_closed_at,
  drop column if exists chosen_proposal_id,
  drop column if exists travel_style,
  drop column if exists travel_style_rev;

do $$
declare n int;
begin
  select count(*) into n from archive.circle_plan_086_circles;
  raise notice 'circle plan removed; % groups kept in archive.circle_plan_086_circles', n;
end $$;

commit;
