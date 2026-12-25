-- Throwaway-database test of 093_circle_photos.sql and its down file (C9, K1:
-- a chat photo goes with its message, its account or its circle). NEVER run
-- against the live project: it creates and drops a database named t093. Run
-- with psql from the repo root on a scratch cluster, e.g. port 55493:
--   psql -h 127.0.0.1 -p 55493 -U postgres -d postgres -f supabase/diagnostics/093_circle_photos_test.sql
-- Expect "circle photos self-check passed" (twice), then "T093 apply queued
-- nothing", "T093 author, leaver and shared file passed", "T093 account
-- passed", "T093 circle passed", "T093 left behind passed", "T093 app roles
-- passed", "circle photo queue removed" (twice), "T093 down passed", 093 again
-- with "T093 restore passed", "T093 without 087 passed", and at the very end
-- "T093 all passed".
--
-- Stubs only what Supabase and the older files give, as 087's test does, and
-- runs the REAL 055, 058, 077, 078, 082, 083, 080, 081, 084, 085, 086 and 087
-- under 093. What a person does is done as the role the app uses, never as the
-- superuser. Deleting a file for real is the Storage API's work and is not
-- tested here: this proves which files are listed, and which are not.
\set ON_ERROR_STOP 1
drop database if exists t093;
create database t093;
\c t093
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
-- Another test on this cluster may have made the role without it; Supabase has it.
alter role service_role bypassrls;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- What Supabase does for every new object in public.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;

create schema storage;
grant usage on schema storage to anon, authenticated, service_role;
create table storage.buckets (
  id text primary key, name text not null, owner uuid, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[],
  created_at timestamptz default now(), updated_at timestamptz default now());
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text, owner uuid, owner_id text, metadata jsonb,
  created_at timestamptz default now(), updated_at timestamptz default now(),
  unique (bucket_id, name));
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
create function storage.foldername(name text) returns text[] language plpgsql as $$
declare _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end $$;

create table public.trip_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text);
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text, display_name text, avatar_emoji text);
create table public.friendships (
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null);
-- 012's function, word for word.
create or replace function public.link_status_with_me(other uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select f.status
    from public.friendships f
   where auth.uid() is not null
     and least(f.requester_id, f.addressee_id) = least(auth.uid(), other)
     and greatest(f.requester_id, f.addressee_id) = greatest(auth.uid(), other)
   limit 1;
$$;
create table public.trip_plan_stops (
  id uuid primary key default gen_random_uuid(),
  trip_plan_id uuid not null references public.trip_plans(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position int not null,
  destination_id text not null,
  city text not null,
  arrive_date date,
  depart_date date);

\i supabase/migrations/055_group_trips.sql
\i supabase/migrations/058_group_expenses.sql
\i supabase/migrations/077_group_expenses_split.sql
\i supabase/migrations/078_circles.sql
\i supabase/migrations/082_group_links.sql
\i supabase/migrations/083_group_seats.sql
\i supabase/migrations/080_circle_plans.sql
\i supabase/migrations/081_circle_decided_leave.sql
\i supabase/migrations/084_circle_purse.sql
\i supabase/migrations/085_circle_cover.sql
\i supabase/migrations/086_circle_plan.sql
\i supabase/migrations/087_circle_chat.sql

create schema t93;
grant usage on schema t93 to anon, authenticated, service_role;
create function t93.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;
-- The people and the circles, by letter, so a scenario reads as a story.
create function t93.u(p text) returns uuid language sql immutable as $$
  select (repeat(p, 8) || '-0000-4000-8000-000000000000')::uuid $$;
create function t93.c(p int) returns uuid language sql immutable as $$
  select ('0c0c0c0c-0000-4000-8000-' || lpad(p::text, 12, '0'))::uuid $$;
create function t93.f(p_circle int, p_file int) returns text language sql immutable as $$
  select t93.c(p_circle)::text || '/0f0f0f0f-0000-4000-8000-' || lpad(p_file::text, 12, '0') || '.jpg' $$;
-- A file in the bucket, uploaded by p_who, p_age ago.
create function t93.put(p_who text, p_name text, p_age interval default '0', p_size int default 1000) returns void language sql as $$
  insert into storage.objects (bucket_id, name, owner, owner_id, metadata, created_at)
  values ('circle-album', p_name, t93.u(p_who), t93.u(p_who)::text,
          case when p_size is null then null else jsonb_build_object('size', p_size) end, now() - p_age) $$;
create function t93.say(p_who text, p_circle int, p_name text) returns void language sql as $$
  insert into public.circle_messages (circle_id, author, kind, photo_path) values (t93.c(p_circle), t93.u(p_who), 'photo', p_name) $$;
-- What is queued now, as "circle:file,..." without the noise of the ids.
-- plpgsql, because the table is not there yet at this point.
create function t93.queue() returns text language plpgsql as $$
begin return (select coalesce(string_agg(ltrim(split_part(split_part(path, '/', 1), '-', 5), '0') || ':'
         || ltrim(split_part(split_part(split_part(path, '/', 2), '-', 5), '.', 1), '0'), ',' order by path), '')
    from public.circle_photo_purge_queue);
end $$;
create function t93.want(p_step text, p_queue text) returns void language plpgsql as $$
begin
  if t93.queue() <> p_queue then raise exception '%: the queue holds [%], not [%]', p_step, t93.queue(), p_queue; end if;
end $$;

-- Ana (a) owns circles 1 and 2, Bas (b) and Cis (c) are in both; Dan (d) owns
-- circle 3 and Bas is in it.
insert into auth.users select t93.u(x) from unnest(array['a', 'b', 'c', 'd']) x;
insert into public.circles (id, owner_id, name) values
  (t93.c(1), t93.u('a'), 'Een'), (t93.c(2), t93.u('a'), 'Twee'), (t93.c(3), t93.u('d'), 'Drie');
insert into public.circle_members (circle_id, user_id, invited_by, status, responded_at)
select t93.c(k), t93.u(x), t93.u('a'), 'joined', now()
  from (values (1, 'b'), (1, 'c'), (2, 'b'), (2, 'c'), (3, 'b')) v(k, x);

-- From before 093: 91 and 92 were left behind (91's size is known, 92's not),
-- 93 has its message, 94 was uploaded an hour ago and has none yet, and there
-- is a file that is not a chat photo.
select t93.put('b', t93.f(3, 91), '40 days', 5000), t93.put('b', t93.f(3, 92), '2 days', null),
       t93.put('b', t93.f(3, 93), '40 days'), t93.put('b', t93.f(3, 94), '1 hour');
-- The Dashboard makes this one, for nobody.
insert into storage.objects (bucket_id, name, created_at)
values ('circle-album', t93.c(3)::text || '/.emptyFolderPlaceholder', now() - interval '40 days');
select t93.say('b', 3, t93.f(3, 93));

\i supabase/migrations/093_circle_photos.sql
-- twice is safe
\i supabase/migrations/093_circle_photos.sql

-- 1. Applying it lists nothing and removes nothing.
do $$
begin
  perform t93.want('after applying', '');
  if (select count(*) from storage.objects) <> 5 then raise exception 'applying 093 touched a file'; end if;
  raise notice 'T093 apply queued nothing';
end $$;

-- 2. One photo removed by its author; a member who leaves; a file two messages use.
do $$
declare n int;
begin
  perform t93.put('a', t93.f(1, 1)), t93.put('b', t93.f(1, 2)), t93.put('b', t93.f(1, 3)), t93.put('c', t93.f(1, 4));
  perform t93.act('authenticated', t93.u('a')::text);
  perform t93.say('a', 1, t93.f(1, 1));
  perform t93.act('authenticated', t93.u('b')::text);
  perform t93.say('b', 1, t93.f(1, 2)), t93.say('b', 1, t93.f(1, 3));
  delete from public.circle_messages where photo_path = t93.f(1, 2);
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'the author could not delete their photo'; end if;
  perform t93.act('none', '');
  perform t93.want('the author deletes one photo', '1:2');
  if (select reason from public.circle_photo_purge_queue) <> 'message_gone' then raise exception 'the reason is wrong'; end if;

  -- A text message goes: nothing to list.
  insert into public.circle_messages (circle_id, author, body) values (t93.c(1), t93.u('b'), 'hoi');
  delete from public.circle_messages where body = 'hoi';
  perform t93.want('a text goes', '1:2');

  -- Cis posts a photo and leaves. The message stays in the chat, so the photo stays.
  perform t93.act('authenticated', t93.u('c')::text);
  perform t93.say('c', 1, t93.f(1, 4));
  delete from public.circle_members where circle_id = t93.c(1) and user_id = t93.u('c');
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Cis could not leave'; end if;
  perform t93.act('none', '');
  if not exists (select 1 from public.circle_messages where photo_path = t93.f(1, 4)) then
    raise exception 'leaving took the message away: 093 says it stays';
  end if;
  perform t93.want('a member leaves', '1:2');

  -- Bas posts Ana's photo again. Ana takes hers out: Bas still uses the file.
  perform t93.act('authenticated', t93.u('b')::text);
  perform t93.say('b', 1, t93.f(1, 1));
  perform t93.act('authenticated', t93.u('a')::text);
  delete from public.circle_messages where photo_path = t93.f(1, 1) and author = t93.u('a');
  perform t93.act('none', '');
  perform t93.want('another message uses the file', '1:2');
  -- The last one goes, then a message uses the file again: off the list.
  delete from public.circle_messages where photo_path = t93.f(1, 1);
  perform t93.want('the last message goes', '1:1,1:2');
  perform t93.act('authenticated', t93.u('a')::text);
  perform t93.say('a', 1, t93.f(1, 1));
  perform t93.act('none', '');
  perform t93.want('a photo in the chat is never listed', '1:2');
  -- Two messages with one file, gone in one statement: listed once.
  perform t93.say('b', 1, t93.f(1, 1));
  delete from public.circle_messages where photo_path = t93.f(1, 1);
  perform t93.want('both go at once', '1:1,1:2');
  perform t93.say('a', 1, t93.f(1, 1));
  raise notice 'T093 author, leaver and shared file passed';
end $$;

-- 3. Bas deletes his account. His photos go, in every circle; Ana's and Cis's
-- stay, also the file of Bas's that Cis posted again.
do $$
begin
  delete from public.circle_photo_purge_queue;
  perform t93.put('b', t93.f(1, 5)), t93.put('b', t93.f(1, 6)), t93.put('a', t93.f(1, 7)), t93.put('b', t93.f(2, 1)), t93.put('c', t93.f(2, 2));
  perform t93.say('b', 1, t93.f(1, 6)), t93.say('c', 1, t93.f(1, 6)), t93.say('b', 2, t93.f(2, 1)), t93.say('c', 2, t93.f(2, 2));
  -- 1:5 is Bas's file without a message, 1:7 is Ana's.
  delete from auth.users where id = t93.u('b');
  -- 1:1, 1:4 and 2:2 have a message of somebody else; 1:2 is his from step 2.
  perform t93.want('Bas deletes his account', '1:2,1:3,1:5,2:1,3:91,3:92,3:93,3:94');
  if (select count(*) from public.circle_messages where author in (t93.u('a'), t93.u('c'))) <> 4 then
    raise exception 'somebody else''s message went with Bas''s account';
  end if;
  if exists (select 1 from public.circle_photo_purge_queue q join public.circle_messages m on m.photo_path = q.path) then
    raise exception 'a photo that is still in a chat is listed';
  end if;
  -- An account that never uploaded, in a circle or not, lists nothing.
  delete from public.circle_photo_purge_queue;
  insert into auth.users values (t93.u('e'));
  delete from auth.users where id = t93.u('e');
  perform t93.want('an account without photos', '');
  raise notice 'T093 account passed';
end $$;

-- 4. A circle is deleted: everything in its folder, nothing of another circle.
-- Then the owner's account goes, and its last circle with it.
do $$
begin
  perform t93.act('authenticated', t93.u('a')::text);
  delete from public.circles where id = t93.c(2);
  perform t93.act('none', '');
  perform t93.want('circle 2 is deleted', '2:1,2:2');
  delete from public.circle_photo_purge_queue;
  delete from auth.users where id = t93.u('a');
  -- 1:4 and 1:6 are Cis's photos: they go because the circle goes.
  perform t93.want('the owner''s account goes', '1:1,1:2,1:3,1:4,1:5,1:6,1:7');
  raise notice 'T093 circle passed';
end $$;

-- 5. The count changes nothing. Queueing asks for the number just read.
do $$
declare r jsonb; k text;
begin
  delete from public.circle_photo_purge_queue;
  delete from storage.objects where name like t93.c(1)::text || '/%' or name like t93.c(2)::text || '/%';
  insert into auth.users values (t93.u('b'));
  perform t93.say('d', 3, t93.f(3, 93));
  perform t93.act('service_role', '');
  r := public.circle_photos_left_behind();
  perform t93.act('none', '');
  if (r ->> 'files')::int <> 2 or (r ->> 'bytes')::int <> 5000 or (r ->> 'filesWithoutSize')::int <> 1
     or (r ->> 'oldest')::timestamptz not between now() - interval '41 days' and now() - interval '39 days' then
    raise exception 'the count is wrong: %', r;
  end if;
  select string_agg(x, ',' order by x) into k from jsonb_object_keys(r) x;
  if k <> 'bytes,files,filesWithoutSize,oldest' then raise exception 'the count gives more than numbers: %', k; end if;
  perform t93.want('counting', '');

  perform t93.act('service_role', '');
  r := public.circle_photos_queue_left_behind();
  if (r ->> 'queued')::int <> 0 or (r ->> 'matched')::boolean or (r ->> 'found')::int <> 2 then raise exception 'without a number: %', r; end if;
  r := public.circle_photos_queue_left_behind(null);
  if (r ->> 'queued')::int <> 0 then raise exception 'with null: %', r; end if;
  r := public.circle_photos_queue_left_behind(3);
  if (r ->> 'queued')::int <> 0 or (r ->> 'matched')::boolean then raise exception 'with another number: %', r; end if;
  r := public.circle_photos_queue_left_behind(0);
  if (r ->> 'queued')::int <> 0 then raise exception 'with 0: %', r; end if;
  perform t93.act('none', '');
  perform t93.want('without the right number', '');

  perform t93.act('service_role', '');
  r := public.circle_photos_queue_left_behind(2);
  perform t93.act('none', '');
  if (r ->> 'queued')::int <> 2 or not (r ->> 'matched')::boolean then raise exception 'with the right number: %', r; end if;
  -- Not 93 (in the chat), not 94 (an hour old), not the placeholder.
  perform t93.want('with the right number', '3:91,3:92');
  r := public.circle_photos_left_behind();
  if (r ->> 'files')::int <> 0 or r -> 'bytes' <> 'null'::jsonb then raise exception 'what is queued is still counted: %', r; end if;
  if (select count(*) from storage.objects) <> 5 then raise exception 'a file is gone: 093 must never delete one'; end if;
  raise notice 'T093 left behind passed';
end $$;

-- 6. An app role reads and calls none of it; upload-scan's role does its part.
do $$
declare r text; s text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    perform t93.act(r, t93.u('d')::text);
    foreach s in array array[
      'select 1 from public.circle_photo_purge_queue',
      'insert into public.circle_photo_purge_queue (path, reason) values (repeat(''x'', 40), ''left_behind'')',
      'delete from public.circle_photo_purge_queue',
      'select public.circle_photos_left_behind()',
      'select public.circle_photos_queue_left_behind(2)',
      'select public.circle_photos_queue_left_behind()',
      'select * from public.circle_photos_unused()',
      'select public.circle_photo_message_gone()',
      'select public.circle_photo_account_gone()'] loop
      begin
        execute s;
        raise exception 'app role % could run: %', r, s using errcode = 'P0099';
      exception when insufficient_privilege then null; end;
    end loop;
    perform t93.act('none', '');
  end loop;
  perform t93.act('service_role', '');
  if (select count(*) from public.circle_photo_purge_queue) <> 2 then raise exception 'upload-scan cannot read the queue'; end if;
  begin
    perform * from public.circle_photos_unused();
    raise exception 'the service role read the paths left behind' using errcode = 'P0099';
  exception when insufficient_privilege then null; end;
  update public.circle_photo_purge_queue set turn_at = now() + interval '1 hour' where path = t93.f(3, 92);
  if (select path from public.circle_photo_purge_queue order by turn_at, id limit 1) <> t93.f(3, 91) then raise exception 'upload-scan cannot move a row to the back'; end if;
  delete from public.circle_photo_purge_queue where path = t93.f(3, 92);
  perform t93.act('none', '');
  perform t93.want('upload-scan drops a row', '3:91');
  raise notice 'T093 app roles passed';
end $$;

-- 7. Down, twice: nothing of 093 left, the waiting row kept, accounts still go.
\i supabase/migrations/093_circle_photos_down.sql
\i supabase/migrations/093_circle_photos_down.sql
do $$
begin
  if to_regclass('public.circle_photo_purge_queue') is not null or to_regclass('public.circle_messages_photo_path_idx') is not null
     or exists (select 1 from pg_proc where proname like 'circle\_photo%')
     or exists (select 1 from pg_trigger where tgname like '%circle\_photo%') then
    raise exception 'the down left something of 093';
  end if;
  if (select string_agg(path, ',') from archive.circle_photo_093_queue) <> t93.f(3, 91) then raise exception 'the waiting row was not kept'; end if;
  if has_schema_privilege('authenticated', 'archive', 'usage') or has_schema_privilege('anon', 'archive', 'usage')
     or has_table_privilege('authenticated', 'archive.circle_photo_093_queue', 'select') then
    raise exception 'the archive is readable by an app role';
  end if;
  if (select count(*) from storage.objects) <> 5 or (select count(*) from public.circle_messages where kind = 'photo') <> 1 then
    raise exception 'the down touched a photo or a message';
  end if;
  insert into auth.users values (t93.u('f'));
  delete from auth.users where id = t93.u('f');
  raise notice 'T093 down passed';
end $$;

-- 8. Up again: the waiting row is back, the copy is gone, the rules work.
\i supabase/migrations/093_circle_photos.sql
\i supabase/migrations/093_circle_photos.sql
do $$
begin
  perform t93.want('093 again', '3:91');
  if to_regclass('archive.circle_photo_093_queue') is not null then raise exception 'the copy was not dropped'; end if;
  delete from public.circle_messages where photo_path = t93.f(3, 93);
  perform t93.want('the rules work again', '3:91,3:93');
  raise notice 'T093 restore passed';
end $$;

-- 9. 087 rolled back under it (the wrong order): an account and a circle can
-- still be deleted, and the count refuses instead of calling every photo loose.
\i supabase/migrations/087_circle_chat_down.sql
do $$
begin
  delete from public.circle_photo_purge_queue;
  insert into public.circles (id, owner_id, name) values (t93.c(4), t93.u('b'), 'Vier');
  perform t93.put('b', t93.f(3, 95)), t93.put('b', t93.f(4, 1));
  delete from public.circles where id = t93.c(4);
  delete from auth.users where id = t93.u('b');
  perform t93.want('without 087: the circle''s folder only', '4:1');
  begin
    perform public.circle_photos_left_behind();
    raise exception 'the count answered without the chat' using errcode = 'P0099';
  exception when undefined_table then null; end;
  raise notice 'T093 without 087 passed';
end $$;
\i supabase/migrations/093_circle_photos_down.sql
\i supabase/migrations/087_circle_chat.sql
\i supabase/migrations/093_circle_photos.sql
select 'T093 all passed' as result;
