-- 092_purge_queue_min.sql
--
-- *** WRITTEN, NOT APPLIED. THE OWNER APPLIES IT (docs/owner/supabase-migrations.md). ***
-- A deleted account leaves no trace in the upload queue when there is nothing
-- to remove (ROADMAP C9; found by test_privacy_gdpr.mjs).
--
-- The files of a deleted account can only be removed through the Storage API,
-- so 061 puts the folder "<account id>/" in upload_purge_queue and the
-- upload-scan function empties it. It did that for every account, also one
-- that never uploaded a thing, and the row stays until the next scan. While
-- the scan is not scheduled (owner step 1) that is for good.
--
-- WHAT IT CHANGES
--   user_uploads_queue_folder()  queues the folder only when Storage holds a
--                                file in it. A file without a row in
--                                user_uploads counts, as in 061. A file with a
--                                row is queued by 061's own row trigger too.
--   upload_purge_queue           the folder rows already waiting for accounts
--                                without a file go now.
--
-- WHAT IT LEAVES. An account that did upload still leaves its folder and its
-- file paths in the queue until the scan has removed the files, because the
-- path is how they are found. docs/legal/ARTICLE30.md 2a says so.
--
-- IT IS SAFE TO PASTE TWICE. No table, policy or grant changes. Needs 061.
-- Independent of 079 and 088 to 091. Look for "purge queue self-check passed".
-- Never `db push` against the live project.
-- Test: continent-app/scripts/admin/test_privacy_gdpr.mjs, part 3.
-- Down: 092_purge_queue_min_down.sql.

begin;

do $$
begin
  if to_regclass('public.upload_purge_queue') is null or to_regclass('storage.objects') is null then
    raise exception 'Apply 061_user_uploads.sql before 092_purge_queue_min.sql';
  end if;
end $$;

create or replace function public.user_uploads_queue_folder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from storage.objects o
              where o.bucket_id = 'user-uploads' and o.name like old.id::text || '/%') then
    insert into public.upload_purge_queue (path, is_prefix, reason)
    values (old.id::text || '/', true, 'account_deleted');
  end if;
  return old;
end;
$$;
revoke all on function public.user_uploads_queue_folder() from public, anon, authenticated;

-- Self-check, before anything is deleted: the function looks past row level
-- security, or it would see no file and leave a deleted account's photos behind.
do $$
begin
  if not (select r.rolsuper or r.rolbypassrls
            from pg_proc p join pg_roles r on r.oid = p.proowner
           where p.oid = 'public.user_uploads_queue_folder()'::regprocedure and p.prosecdef)
     or not (select rolsuper or rolbypassrls from pg_roles where rolname = current_user) then
    raise exception 'user_uploads_queue_folder cannot see every stored file';
  end if;
  if not exists (select 1 from pg_trigger
                  where tgname = 'on_auth_user_deleted_uploads' and tgrelid = 'auth.users'::regclass) then
    raise exception 'the account trigger of 061 is missing';
  end if;
end $$;

delete from public.upload_purge_queue q
 where q.is_prefix and q.reason = 'account_deleted'
   and not exists (select 1 from storage.objects o
                    where o.bucket_id = 'user-uploads' and o.name like q.path || '%');

do $$ begin raise notice 'purge queue self-check passed'; end $$;

commit;
