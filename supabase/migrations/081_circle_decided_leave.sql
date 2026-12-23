-- 081_circle_decided.sql
--
-- *** WRITTEN, NOT APPLIED. THE OWNER APPLIES IT (docs/owner/supabase-migrations.md). ***
-- K1, reel tabs v2, owner's answer 11 (2026-12-04): "Decided remembered after
-- a reload". Make the trip (src/auth/circles.js makeCircleTrip) makes a trip
-- plan for the kring, but nothing stored that the kring was decided, so a
-- reload showed step 5 again. This adds the made trip and when it was made
-- to the kring:
--
--   circles.trip_plan_id   the trip the kring made (002's trip_plans), or null
--   circles.decided_at     when the owner made it
--
-- Who writes: only the owner (078's "circles_update" policy is the owner's;
-- the column grant joins it). The guard below lets trip_plan_id point only at
-- a trip plan the kring's owner owns, and fills decided_at itself. Members
-- read both through 078's "circles_select". A trip plan deleted later leaves
-- the kring undecided again (on delete set null), never a broken link.
--
-- Leaving a kring needs nothing new: 078's "circle_members_delete" already
-- lets a member delete their own row, and 080's circle_budgets cascade with it.
--
-- Pasting twice is safe. Down: 081_circle_decided_down.sql.

begin;

alter table public.circles
  add column if not exists trip_plan_id uuid references public.trip_plans(id) on delete set null,
  add column if not exists decided_at   timestamptz;

grant update (trip_plan_id, decided_at) on public.circles to authenticated;

-- The made trip is the owner's own plan; decided_at follows trip_plan_id.
create or replace function public.circles_decided_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.trip_plan_id is distinct from old.trip_plan_id then
    if new.trip_plan_id is not null
       and not exists (select 1 from public.trip_plans p where p.id = new.trip_plan_id and p.user_id = new.owner_id) then
      raise exception 'circle trip must be the owner''s own plan' using errcode = '42501';
    end if;
    new.decided_at := case when new.trip_plan_id is null then null else now() end;
  else
    new.decided_at := old.decided_at;
  end if;
  return new;
end $$;
revoke all on function public.circles_decided_guard() from public, anon, authenticated;

drop trigger if exists circles_decided_guard on public.circles;
create trigger circles_decided_guard
  before update on public.circles
  for each row execute function public.circles_decided_guard();

commit;
