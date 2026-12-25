-- 093_circle_photos.sql
--
-- *** WRITTEN, NOT APPLIED. THE OWNER APPLIES IT (docs/owner/supabase-migrations.md). ***
-- A photo of a circle's chat goes with its message, its account or its circle
-- (ROADMAP C9 and K1).
--
-- 087 keeps a photo as a file in the private bucket `circle-album`, at
-- <circle id>/<uuid>.jpg. Only the author's own Delete removes that file, and
-- it does so from the phone. When the account or the circle is deleted, the
-- message row cascades and the file stays for good. SQL cannot delete the file
-- itself: a row delete in storage.objects leaves the bytes behind. So this
-- file lists it, and the upload-scan function deletes it through the Storage
-- API, as 061 does for uploads.
--
-- WHAT IT ADDS
--   circle_photo_purge_queue       the files to remove, one row a file. A queue
--                                  of its own, NOT 061's upload_purge_queue:
--                                  the upload-scan that is deployed today would
--                                  look for these paths in the bucket
--                                  `user-uploads`, get no error and throw the
--                                  rows away, with the files still there.
--   on circle_messages             a photo message goes, by whatever way: its
--                                  file is queued, unless another message still
--                                  uses it. A photo message arrives: its file
--                                  leaves the queue. (Listed and in a chat at
--                                  once is possible only in the races below.)
--   on auth.users                  files the account uploaded that no message
--                                  of somebody else uses are queued.
--   on circles                     every file in the circle's folder is queued.
--   circle_photos_left_behind()    counts the files left behind before this
--                                  file was applied. Changes nothing.
--   circle_photos_queue_left_behind(n)
--                                  queues those, and only when n is the count
--                                  just read. Nothing calls it: no trigger, no
--                                  schedule, not this file.
--
-- APPLYING THIS FILE deletes no file and queues no old one. Only what is
-- deleted from then on is queued.
--
-- LEAVING A CIRCLE IS NOT DELETING AN ACCOUNT. Leaving deletes the row in
-- circle_members (078, 081) and nothing else: circle_messages (087) points at
-- the circle and at the account, not at the membership. So the messages of
-- somebody who left stay in the chat, and so do their photos, until their
-- account or the circle is deleted. Nothing is queued when they leave.
--
-- THE FILES GO ONLY ONCE upload-scan IS DEPLOYED WITH ITS CIRCLE HALF and runs.
-- Until then a queued file is listed and still there.
--
-- THREE KNOWN GAPS. The first two lose no photo that is in a chat. Two messages that use one file, deleted in two transactions at
-- the same moment, each still see the other, so neither queues the file. The
-- app never makes two messages with one file; circle_photos_left_behind()
-- counts such a file a day later. And when the last message with a file is
-- deleted while another member posts that same file, the file is queued though
-- it is in the chat: upload-scan asks the chat again and keeps it. The third can
-- lose one: a message on a listed file, posted in the moment between that question
-- and the delete, points at a file that is gone. The app gives every photo a new
-- name, so this takes a call made by hand within that moment.
--
-- ORDER. Needs 061's Storage set-up and 087 (both live). Independent of 079,
-- 088, 089, 092 and 094. Rolling 087 back takes these triggers off with its
-- table: paste 093's down file first, and paste 093 again after 087.
-- Pasting twice is safe. Look for "circle photos self-check passed".
-- Never `db push` against the live project.
-- Test: supabase/diagnostics/093_circle_photos_test.sql.
-- Down: 093_circle_photos_down.sql.

begin;

do $$
begin
  if to_regclass('public.circle_messages') is null then
    raise exception 'Apply 087_circle_chat.sql before 093_circle_photos.sql';
  end if;
  if to_regclass('storage.objects') is null then
    raise exception 'Supabase Storage (schema storage) is missing; 093 needs it';
  end if;
end $$;

-- ---------------------------------------------------------------- the queue

create table if not exists public.circle_photo_purge_queue (
  id        bigint generated always as identity primary key,
  -- One row a file, however many ways lead to it.
  path      text not null unique check (char_length(path) between 38 and 1100),
  reason    text not null check (reason in ('message_gone', 'account_deleted', 'circle_deleted', 'left_behind')),
  queued_at timestamptz not null default now(),
  -- Whose turn it is: upload-scan takes the oldest first and moves a row it
  -- could not finish to the back, so rows that keep failing never block the rest.
  turn_at   timestamptz not null default now()
);

alter table public.circle_photo_purge_queue enable row level security;
-- No policy on purpose: only upload-scan, as the service role, reads it.
revoke all on table public.circle_photo_purge_queue from public, anon, authenticated;
grant select, delete, update (turn_at) on table public.circle_photo_purge_queue to service_role;

do $$
declare
  seq text := pg_get_serial_sequence('public.circle_photo_purge_queue', 'id');
begin
  execute format('revoke all on sequence %s from public, anon, authenticated', seq);
end $$;

-- "Does a message still use this file?" is asked for every photo that goes and
-- for every file that is about to be removed.
create index if not exists circle_messages_photo_path_idx
  on public.circle_messages (photo_path) where photo_path is not null;

-- ---------------------------------------------------------------- the triggers

-- A photo message is gone: by its author, with its author's account or with
-- its circle. When several messages with one file go together, the last one to
-- go finds no other and queues it.
create or replace function public.circle_photo_message_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.circle_photo_purge_queue (path, reason)
  select old.photo_path, 'message_gone'
   where not exists (select 1 from public.circle_messages m where m.photo_path = old.photo_path)
  on conflict (path) do nothing;
  return old;
end;
$$;
revoke all on function public.circle_photo_message_gone() from public, anon, authenticated;

drop trigger if exists circle_photo_message_gone on public.circle_messages;
create trigger circle_photo_message_gone
  after delete on public.circle_messages
  for each row when (old.photo_path is not null)
  execute function public.circle_photo_message_gone();

-- A message uses the file (again): it is not to be removed.
create or replace function public.circle_photo_message_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.circle_photo_purge_queue q where q.path = new.photo_path;
  return new;
end;
$$;
revoke all on function public.circle_photo_message_added() from public, anon, authenticated;

drop trigger if exists circle_photo_message_added on public.circle_messages;
create trigger circle_photo_message_added
  after insert on public.circle_messages
  for each row when (new.photo_path is not null)
  execute function public.circle_photo_message_added();

-- An account is gone: the files it uploaded that never got a message. The
-- account's own messages may or may not be gone at this point (the cascades
-- run in the same statement), so they do not count as use. A message of
-- somebody else does. Without 087's table there is no telling which file is in
-- use: then nothing is queued, and deleting an account must still work.
create or replace function public.circle_photo_account_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if to_regclass('public.circle_messages') is null then
    return old;
  end if;
  insert into public.circle_photo_purge_queue (path, reason)
  select o.name, 'account_deleted'
    from storage.objects o
   where o.bucket_id = 'circle-album'
     and o.owner_id = old.id::text
     and char_length(o.name) between 38 and 1100
     and not exists (select 1 from public.circle_messages m
                      where m.photo_path = o.name and m.author <> old.id)
  on conflict (path) do nothing;
  return old;
end;
$$;
revoke all on function public.circle_photo_account_gone() from public, anon, authenticated;

drop trigger if exists on_auth_user_deleted_circle_photos on auth.users;
create trigger on_auth_user_deleted_circle_photos
  after delete on auth.users
  for each row execute function public.circle_photo_account_gone();

-- A circle is gone: everything in its folder. 087 lets a message use only a
-- file of its own circle's folder, so no other circle can need one of these.
create or replace function public.circle_photo_circle_gone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.circle_photo_purge_queue (path, reason)
  select o.name, 'circle_deleted'
    from storage.objects o
   where o.bucket_id = 'circle-album'
     and o.name like old.id::text || '/_%'
     and char_length(o.name) <= 1100
  on conflict (path) do nothing;
  return old;
end;
$$;
revoke all on function public.circle_photo_circle_gone() from public, anon, authenticated;

drop trigger if exists circle_photo_circle_gone on public.circles;
create trigger circle_photo_circle_gone
  after delete on public.circles
  for each row execute function public.circle_photo_circle_gone();

-- ---------------------------------------------------------------- left behind

-- The one rule for "left behind", shared by the count and by the function that
-- queues, so the two can never disagree: a photo of 087's own shape, that no
-- message uses, that is not queued yet, and that is older than a day. The app
-- uploads the file before it writes the message, so a younger one may still be
-- on its way into a chat. Nobody may call this: it returns paths.
create or replace function public.circle_photos_unused()
returns table (path text, bytes bigint, stored_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name,
         case when o.metadata ->> 'size' ~ '^[0-9]{1,15}$' then (o.metadata ->> 'size')::bigint end,
         o.created_at
    from storage.objects o
   where o.bucket_id = 'circle-album'
     and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
     and o.created_at < now() - interval '1 day'
     and not exists (select 1 from public.circle_messages m where m.photo_path = o.name)
     and not exists (select 1 from public.circle_photo_purge_queue q where q.path = o.name);
$$;
revoke all on function public.circle_photos_unused() from public, anon, authenticated, service_role;

-- Numbers only, and it changes nothing: { files, bytes, filesWithoutSize,
-- oldest }. bytes adds up the files whose size Storage knows, and is null when
-- it knows none.
create or replace function public.circle_photos_left_behind()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
           'files', count(*),
           'bytes', sum(u.bytes),
           'filesWithoutSize', count(*) filter (where u.bytes is null),
           'oldest', min(u.stored_at))
    from public.circle_photos_unused() u;
$$;
revoke all on function public.circle_photos_left_behind() from public, anon, authenticated;
grant execute on function public.circle_photos_left_behind() to service_role;

-- Queues the files left behind, for upload-scan to delete. It cannot be undone
-- once that has run, so it asks for the number the count just gave: without it,
-- or with another number, it queues nothing and says what it found. Count and
-- insert are one statement, so they see the same files.
create or replace function public.circle_photos_queue_left_behind(p_files bigint default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_found  bigint;
  v_queued bigint;
begin
  with unused as materialized (
    select u.path from public.circle_photos_unused() u
  ), found as (
    select count(*) as n from unused
  ), added as (
    insert into public.circle_photo_purge_queue (path, reason)
    select unused.path, 'left_behind' from unused, found where found.n = p_files
    on conflict (path) do nothing
    returning 1
  )
  select (select n from found), (select count(*) from added) into v_found, v_queued;
  return jsonb_build_object('found', v_found, 'queued', v_queued,
                            'matched', coalesce(p_files = v_found, false));
end;
$$;
revoke all on function public.circle_photos_queue_left_behind(bigint) from public, anon, authenticated;
grant execute on function public.circle_photos_queue_left_behind(bigint) to service_role;

-- ---------------------------------------------------------------- restore
-- After a roll back the rows that waited are in the private schema `archive`
-- (093_circle_photos_down.sql). They come back, except where a message uses
-- the file now, and the copy goes. Without the archive this does nothing.
do $$
begin
  if to_regclass('archive.circle_photo_093_queue') is not null then
    insert into public.circle_photo_purge_queue (path, reason, queued_at)
    select a.path, a.reason, a.queued_at from archive.circle_photo_093_queue a
    on conflict (path) do nothing;
    drop table archive.circle_photo_093_queue;
  end if;
  -- Also for a second paste after 087 was rolled back and put back: its new
  -- table had no trigger while the chat came back.
  delete from public.circle_photo_purge_queue q
   where exists (select 1 from public.circle_messages m where m.photo_path = q.path);
end $$;

-- ---------------------------------------------------------------- self-check
do $$
declare
  f text;
  r text;
begin
  if not exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'circle_photo_purge_queue' and rowsecurity)
     or exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'circle_photo_purge_queue') then
    raise exception 'circle_photo_purge_queue must have row level security on and no policy';
  end if;
  foreach r in array array['anon', 'authenticated'] loop
    if has_table_privilege(r, 'public.circle_photo_purge_queue', 'select, insert, update, delete, truncate') then
      raise exception '% has a grant on circle_photo_purge_queue', r;
    end if;
  end loop;
  -- What upload-scan needs. Without the read of the chat it could not check a file before deleting it.
  if not has_table_privilege('service_role', 'public.circle_photo_purge_queue', 'select')
     or not has_table_privilege('service_role', 'public.circle_photo_purge_queue', 'delete')
     or not has_column_privilege('service_role', 'public.circle_photo_purge_queue', 'turn_at', 'update')
     or not has_table_privilege('service_role', 'public.circle_messages', 'select') then
    raise exception 'the service role cannot work the queue or read the chat';
  end if;
  foreach f in array array['circle_photo_message_gone()', 'circle_photo_message_added()', 'circle_photo_account_gone()',
                           'circle_photo_circle_gone()', 'circle_photos_unused()', 'circle_photos_left_behind()',
                           'circle_photos_queue_left_behind(bigint)'] loop
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then
      raise exception 'an app role can call %', f;
    end if;
    -- A definer that does not look past row level security would see no file
    -- and leave everything behind, without an error.
    if not exists (select 1 from pg_proc p join pg_roles o on o.oid = p.proowner
                    where p.oid = ('public.' || f)::regprocedure and p.prosecdef
                      and (o.rolsuper or o.rolbypassrls)
                      and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) s where s like 'search_path=%')) then
      raise exception '% cannot see every stored file, or does not pin its search_path', f;
    end if;
  end loop;
  if has_function_privilege('service_role', 'public.circle_photos_unused()', 'execute') then
    raise exception 'circle_photos_unused returns paths and must not be callable';
  end if;
  if (select count(*) from pg_trigger where not tgisinternal and tgenabled = 'O'
        and ((tgrelid = 'public.circle_messages'::regclass and tgname in ('circle_photo_message_gone', 'circle_photo_message_added'))
          or (tgrelid = 'public.circles'::regclass and tgname = 'circle_photo_circle_gone')
          or (tgrelid = 'auth.users'::regclass and tgname = 'on_auth_user_deleted_circle_photos'))) <> 4 then
    raise exception 'a circle photo trigger is missing';
  end if;
  raise notice 'circle photos self-check passed';
end $$;

-- upload-scan asks through the API, which has to learn of the table first.
notify pgrst, 'reload schema';

commit;
