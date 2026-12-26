-- 095_repair_reverted_functions_down.sql
--
-- *** DOWN FILE FOR 095. IT PUTS NOTHING BACK, ON PURPOSE. ***
--
-- 095 gave four functions the body this repo already said they had (051). What was there before is
-- of no use to anybody: an export that stops with an error for every traveller, two admin functions
-- with fewer checks, and an override that writes a column that is gone. Putting those back would
-- break "Download my data" again, which is a right (GDPR Art. 15 and 20), so this file does not.
--
-- If one of the four misbehaves: repair it in a new migration. To undo 094 or 069, use their own
-- down files, 094 first; both work with 095 in place, and 095 has no order of its own with them.
-- Running this changes nothing. It only looks whether the export is there.

do $$
begin
  if to_regprocedure('public.export_user_data()') is null then
    raise exception 'export_user_data is not there: apply 069_privacy_gdpr.sql';
  end if;
  raise notice '095 has nothing to put back: the repaired functions stay';
end $$;
