-- 085_circle_cover_down.sql
--
-- *** DOWN MIGRATION FOR 085, APPLIED BY THE OWNER ONLY TO ROLL BACK
-- "EACH GROUP CHOOSES ITS PHOTO" (K1, Friends round 3). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- ONE-WAY FOR THIS DATA. Deleted for good: the photo or place each kring chose
-- for its page and who chose it (circles.cover_place, cover_photo, cover_by).
-- KEPT: every kring, member, proposal, vote and date range.
--
-- Revert the app's use of 085 first (`git revert`); an app that probes first
-- (a select of circles.cover_place, 42703) hides the "Foto" button by itself
-- and draws the first place's photo again.

begin;

drop function if exists public.circle_set_cover(uuid, text, text);
alter table public.circles drop constraint if exists circles_cover_check;
alter table public.circles
  drop column if exists cover_place,
  drop column if exists cover_photo,
  drop column if exists cover_by;

do $$ begin raise notice 'circle cover removed'; end $$;

commit;
