-- 081_circle_decided_down.sql
--
-- *** DOWN MIGRATION FOR 081, APPLIED BY THE OWNER ONLY TO ROLL BACK
-- "DECIDED REMEMBERED" (K1, Friends). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- ONE-WAY FOR THIS DATA. Deleted for good: which trip each kring made and
-- when (circles.trip_plan_id, decided_at). KEPT: every kring, member,
-- proposal, vote and date range, and every trip plan a kring made (the plan
-- stays in its owner's trips; only its tie to the kring goes).
--
-- Revert the app's use of 081 first (`git revert`); an app that probes first
-- (a select of circles.trip_plan_id, 42703) hides Decided-after-reload by itself.

begin;

drop trigger if exists circles_decided_guard on public.circles;
drop function if exists public.circles_decided_guard();
alter table public.circles
  drop column if exists trip_plan_id,
  drop column if exists decided_at;

commit;
