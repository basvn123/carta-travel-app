-- 086_circle_plan_down.sql
--
-- *** DOWN MIGRATION FOR 086, APPLIED BY THE OWNER ONLY TO ROLL BACK
-- "A GROUP'S PLAN FROM START TO FINISH" (K1, Friends round 4). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- ONE-WAY FOR THIS DATA. Deleted for good: each group's voting deadline time
-- (circles.vote_ends_at; 080's vote_by date stays), the owner's "Stemmen
-- sluiten" and tie pick, the group's travel style and its approvals, and
-- every note on a step (circle_notes).
-- KEPT: every group, member, proposal, vote, date range, budget and cover.
--
-- Revert the app's use of 086 first (`git revert`); an app that probes first
-- (a select of circles.travel_style_rev, 42703) hides the clock, "Stemmen
-- sluiten", the style approval and the notes by itself.

begin;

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

do $$ begin raise notice 'circle plan removed'; end $$;

commit;
