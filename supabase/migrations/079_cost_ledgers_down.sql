-- 079_cost_ledgers_down.sql
--
-- *** DOWN MIGRATION FOR 079, APPLIED BY THE OWNER ONLY TO ROLL BACK
-- LINK-SHARED COSTS (K1, G15 phase 2). ***
-- Paste in the Supabase SQL editor. Pasting twice is safe.
--
-- ONE-WAY FOR THE DATA. Every link-shared ledger is deleted: its people,
-- its costs, its "paid" marks and its links. Costs that guests added exist
-- nowhere else, so export first if anyone has written to a link ledger
-- (docs/owner/supabase-migrations.md). The owner's phone keeps the copy it
-- made the ledger from. The `about` value on group costs is dropped too;
-- those rows keep everything 058 and 077 gave them.
--
-- Revert the app's link sharing first (`git revert`), so no screen offers a
-- link while the functions are gone. An app that still calls them gets
-- "function not found" and hides link sharing; nothing else moves.
--
-- ORDER. The functions that take a row of these tables go first, then the
-- tables, then the three checks the tables' constraints use.

begin;

-- group_trip_expenses goes back to what 077 left: the check and the column
-- go, and the column's UPDATE grant goes with the column.
do $$
begin
  if to_regclass('public.group_trip_expenses') is not null then
    alter table public.group_trip_expenses drop constraint if exists group_trip_expenses_about_check;
    alter table public.group_trip_expenses drop column if exists about;
  end if;
end $$;

-- Every costs_* function, whatever its arguments, so an edit to a
-- signature in 079 cannot leave one behind.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'costs\_%'
  loop
    execute format('drop function if exists %s', f);
  end loop;
end $$;

drop table if exists public.cost_ledger_attempts;
drop table if exists public.cost_ledger_salt;
drop table if exists public.cost_ledger_links;
drop table if exists public.cost_ledger_settlements;
drop table if exists public.cost_ledger_entries;
drop table if exists public.cost_ledger_people;
drop table if exists public.cost_ledgers;

drop function if exists public.cost_shares_ok(jsonb, integer);
drop function if exists public.cost_about_ok(text);
drop function if exists public.cost_name_ok(text);

do $$
begin
  if exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname like 'cost\_ledger%'
  ) or exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and (p.proname like 'cost\_%' or p.proname like 'costs\_%')
  ) then
    raise exception 'something of 079 is still there';
  end if;
  raise notice 'cost ledgers removed';
end $$;

notify pgrst, 'reload schema';

commit;
