-- Throwaway-database test of 087_circle_chat.sql and its down file (K1,
-- Friends round 5: one chat per group, with an album and hearts). NEVER run
-- against the live project: it creates and drops a database named t087. Run
-- with psql from the repo root on a scratch cluster, e.g. port 55487:
--   psql -h 127.0.0.1 -p 55487 -U postgres -d postgres -f supabase/diagnostics/087_circle_chat_test.sql
-- Expect "circle chat self-check passed" (twice), "T087 notes and cards moved",
-- "T087 chat by role passed", "T087 album by role passed", "circle chat
-- removed" (twice: the down pasted twice), "T087 down keeps the chat", then
-- 087 again with "T087 restore passed", and at the very end "T087 all passed".
--
-- Stubs only what Supabase and the older files give (as 086's test does),
-- plus Supabase Storage's two tables and storage.foldername() as Supabase
-- defines them; on top it runs the REAL 055, 058, 077, 078, 082, 083, 080,
-- 081, 084, 085 and 086 in the live project's order, so their policies and
-- triggers are the ones tested next to 087's. The scenario acts as the role
-- the app would use, never as the superuser, except to set the scene.
\set ON_ERROR_STOP 1
drop database if exists t087;
create database t087;
\c t087
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
-- What Supabase does for every new object in public.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;

-- Supabase Storage, the parts 087 touches. The Storage API writes and reads
-- storage.objects as the caller's role, so RLS decides, as here.
create schema storage;
grant usage on schema storage to anon, authenticated;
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
grant select, insert, update, delete on storage.objects to anon, authenticated;
grant select on storage.buckets to anon, authenticated;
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

create schema t87;
grant usage on schema t87 to anon, authenticated;
create function t87.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;

-- The people: Ana (u1) owns the group; Bas (u2) joins; Jo (u4) stays
-- invited; Eve (u5) is outside. Eve owns a group of her own (Ander).
insert into auth.users values
  ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'),
  ('44444444-4444-4444-8444-444444444444'), ('55555555-5555-4555-8555-555555555555');
insert into public.profiles (user_id, handle, display_name)
select id, 'h' || left(id::text, 1), 'P' || left(id::text, 1) from auth.users;

-- A live group from before 087: two notes (086) and two places proposed.
insert into public.circles (id, owner_id, name)
values ('0d0d0d0d-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Oud'),
       ('0e0e0e0e-0000-4000-8000-000000000001', '55555555-5555-4555-8555-555555555555', 'Ander');
insert into public.circle_members (circle_id, user_id, invited_by, status, responded_at)
values ('0d0d0d0d-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'joined', now()),
       ('0d0d0d0d-0000-4000-8000-000000000001', '44444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111111', 'invited', null);
insert into public.circle_proposals (id, circle_id, destination_id, created_by, created_at)
values ('0d0d0d0d-0000-4000-8000-0000000000a1', '0d0d0d0d-0000-4000-8000-000000000001', 'LIS', '11111111-1111-4111-8111-111111111111', '2026-12-01 10:00+00'),
       ('0d0d0d0d-0000-4000-8000-0000000000a2', '0d0d0d0d-0000-4000-8000-000000000001', 'gem:kotor', '22222222-2222-4222-8222-222222222222', '2026-12-02 10:00+00');
insert into public.circle_notes (id, circle_id, step, author, body, created_at)
values ('0d0d0d0d-0000-4000-8000-0000000000b1', '0d0d0d0d-0000-4000-8000-000000000001', 'where', '11111111-1111-4111-8111-111111111111', 'Genua in december, te koud?', '2026-12-03 09:00+00'),
       ('0d0d0d0d-0000-4000-8000-0000000000b2', '0d0d0d0d-0000-4000-8000-000000000001', 'who', '22222222-2222-4222-8222-222222222222', 'Ik ben erbij', '2026-12-03 10:00+00');

\i supabase/migrations/087_circle_chat.sql
-- twice is safe
\i supabase/migrations/087_circle_chat.sql

-- 1. The notes moved with their id, step, author and time; each place has
-- one card at the time it was proposed; a second paste added nothing.
do $$
declare
  c constant uuid := '0d0d0d0d-0000-4000-8000-000000000001';
  r record; n int;
begin
  select * into r from public.circle_messages where id = '0d0d0d0d-0000-4000-8000-0000000000b1';
  if r.kind <> 'text' or r.step <> 'where' or r.author <> '11111111-1111-4111-8111-111111111111'
     or r.created_at <> timestamptz '2026-12-03 09:00+00' or r.body <> 'Genua in december, te koud?' then
    raise exception 'a note did not move as it was: %', r;
  end if;
  select count(*) into n from public.circle_messages where circle_id = c and kind = 'text';
  if n <> 2 then raise exception '% moved notes, not 2', n; end if;
  select count(*) into n from public.circle_messages where circle_id = c and kind = 'proposal';
  if n <> 2 then raise exception '% cards, not 2', n; end if;
  select * into r from public.circle_messages where circle_id = c and kind = 'proposal' and place_id = 'gem:kotor';
  if r.author <> '22222222-2222-4222-8222-222222222222' or r.created_at <> timestamptz '2026-12-02 10:00+00' then
    raise exception 'a card is not by its proposer at its time: %', r;
  end if;
  if (select count(*) from public.circle_notes where circle_id = c) <> 2 then raise exception 'the notes were touched'; end if;
  raise notice 'T087 notes and cards moved';
end $$;

-- 2. The chat by role.
do $$
declare
  c constant uuid := '0d0d0d0d-0000-4000-8000-000000000001';
  other constant uuid := '0e0e0e0e-0000-4000-8000-000000000001';
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u4 constant uuid := '44444444-4444-4444-8444-444444444444';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  m1 uuid; m2 uuid; card uuid; n int; p3 uuid := gen_random_uuid();
begin
  -- A member writes as themselves; the author fills in by itself.
  perform t87.act('authenticated', u2::text);
  insert into public.circle_messages (circle_id, body) values (c, '10 graden, en Kotor is goedkoper.') returning id into m2;
  if (select author from public.circle_messages where id = m2) <> u2 then raise exception 'the author was not filled in'; end if;
  begin
    insert into public.circle_messages (circle_id, body) values (c, repeat('a', 2001));
    raise exception 'a 2001 character message went in';
  exception when check_violation then null; end;
  begin
    insert into public.circle_messages (circle_id, body) values (c, '   ');
    raise exception 'an empty message went in';
  exception when check_violation then null; end;
  begin
    insert into public.circle_messages (circle_id, kind) values (c, 'text');
    raise exception 'a text without a body went in';
  exception when check_violation then null; end;
  begin
    insert into public.circle_messages (circle_id, body, author) values (c, 'x', u1);
    raise exception 'a message went in under someone else''s name';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.circle_messages (circle_id, kind, place_id) values (c, 'proposal', 'NAP');
    raise exception 'a client wrote a card';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.circle_messages (circle_id, body, step) values (c, 'x', 'where');
    raise exception 'a client wrote a step';
  exception when insufficient_privilege then null; end;
  begin
    update public.circle_messages set body = 'changed' where id = m2;
    raise exception 'a message was edited';
  exception when insufficient_privilege then null; end;
  -- A photo must lie in this group's folder.
  begin
    insert into public.circle_messages (circle_id, kind, photo_path) values (c, 'photo', other::text || '/' || gen_random_uuid()::text || '.jpg');
    raise exception 'a photo of another group''s folder went in';
  exception when check_violation then null; end;
  begin
    insert into public.circle_messages (circle_id, kind, photo_path) values (c, 'photo', c::text || '/x.png');
    raise exception 'a photo with a bad name went in';
  exception when check_violation then null; end;
  insert into public.circle_messages (circle_id, kind, photo_path) values (c, 'photo', c::text || '/' || gen_random_uuid()::text || '.jpg');

  -- The owner reads all; Jo (invited) and Eve (outside) read and write nothing.
  perform t87.act('authenticated', u1::text);
  select count(*) into n from public.circle_messages where circle_id = c;
  if n <> 6 then raise exception 'the owner reads % messages, not 6', n; end if;
  insert into public.circle_messages (circle_id, body) values (c, 'Top') returning id into m1;
  perform t87.act('authenticated', u4::text);
  if exists (select 1 from public.circle_messages where circle_id = c) then raise exception 'an invited person read the chat'; end if;
  begin
    insert into public.circle_messages (circle_id, body) values (c, 'hoi');
    raise exception 'an invited person wrote';
  exception when insufficient_privilege then null; end;
  perform t87.act('authenticated', u5::text);
  if exists (select 1 from public.circle_messages where circle_id = c) then raise exception 'an outsider read the chat'; end if;
  perform t87.act('anon', '');
  begin
    perform 1 from public.circle_messages limit 1;
    raise exception 'anon read the chat';
  exception when insufficient_privilege then null; end;

  -- Hearts: a member hearts once, reads them, takes back their own only.
  perform t87.act('authenticated', u2::text);
  insert into public.circle_reactions (message_id) values (m1);
  begin
    insert into public.circle_reactions (message_id) values (m1);
    raise exception 'a second heart from the same person';
  exception when unique_violation then null; end;
  begin
    insert into public.circle_reactions (message_id, user_id) values (m1, u1);
    raise exception 'a heart under someone else''s name';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.circle_reactions (message_id, kind) values (m2, 'laugh');
    raise exception 'a kind other than heart';
  exception when check_violation then null; end;
  perform t87.act('authenticated', u1::text);
  insert into public.circle_reactions (message_id) values (m1);
  select count(*) into n from public.circle_reactions where message_id = m1;
  if n <> 2 then raise exception 'the owner reads % hearts, not 2', n; end if;
  delete from public.circle_reactions where message_id = m1 and user_id = u2;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'the owner took back Bas''s heart'; end if;
  perform t87.act('authenticated', u5::text);
  if exists (select 1 from public.circle_reactions where message_id = m1) then raise exception 'an outsider read the hearts'; end if;
  begin
    insert into public.circle_reactions (message_id) values (m1);
    raise exception 'an outsider gave a heart';
  exception when insufficient_privilege then null; end;
  perform t87.act('authenticated', u4::text);
  begin
    insert into public.circle_reactions (message_id) values (m1);
    raise exception 'an invited person gave a heart';
  exception when insufficient_privilege then null; end;

  -- Deleting: never someone else's, never a card; a moved note takes its note.
  perform t87.act('authenticated', u1::text);
  delete from public.circle_messages where id = m2;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'the owner deleted Bas''s message'; end if;
  select id into card from public.circle_messages where circle_id = c and kind = 'proposal' and place_id = 'LIS';
  delete from public.circle_messages where id = card;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'the proposer deleted a card'; end if;
  delete from public.circle_messages where id = '0d0d0d0d-0000-4000-8000-0000000000b1';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'the author could not delete a moved note'; end if;
  if exists (select 1 from public.circle_notes where id = '0d0d0d0d-0000-4000-8000-0000000000b1') then
    raise exception 'a deleted moved note left its note behind';
  end if;
  delete from public.circle_messages where id = m1;
  if exists (select 1 from public.circle_reactions where message_id = m1) then raise exception 'hearts outlived their message'; end if;

  -- Cards follow Waar: a new place posts one, a removed place takes it.
  perform t87.act('authenticated', u2::text);
  insert into public.circle_proposals (id, circle_id, destination_id) values (p3, c, 'NAP');
  if (select count(*) from public.circle_messages where circle_id = c and kind = 'proposal' and place_id = 'NAP' and author = u2) <> 1 then
    raise exception 'a new place posted no card';
  end if;
  delete from public.circle_proposals where id = p3;
  if exists (select 1 from public.circle_messages where circle_id = c and kind = 'proposal' and place_id = 'NAP') then
    raise exception 'a removed place left its card';
  end if;
  perform t87.act('none', '');
  raise notice 'T087 chat by role passed';
end $$;

-- 3. The album by role: the bucket, upload into your group's folder, read
-- as a member, delete your own.
do $$
declare
  c constant uuid := '0d0d0d0d-0000-4000-8000-000000000001';
  other constant uuid := '0e0e0e0e-0000-4000-8000-000000000001';
  u1 constant uuid := '11111111-1111-4111-8111-111111111111';
  u2 constant uuid := '22222222-2222-4222-8222-222222222222';
  u4 constant uuid := '44444444-4444-4444-8444-444444444444';
  u5 constant uuid := '55555555-5555-4555-8555-555555555555';
  pth text := c::text || '/' || gen_random_uuid()::text || '.jpg';
  b record; n int;
begin
  select * into b from storage.buckets where id = 'circle-album';
  if b.public or b.file_size_limit <> 3145728 or b.allowed_mime_types <> array['image/jpeg'] then
    raise exception 'the bucket is not private, capped and JPEG only: %', b;
  end if;
  perform t87.act('authenticated', u2::text);
  insert into storage.objects (bucket_id, name, owner, owner_id) values ('circle-album', pth, u2, u2::text);
  begin
    insert into storage.objects (bucket_id, name, owner, owner_id)
    values ('circle-album', other::text || '/' || gen_random_uuid()::text || '.jpg', u2, u2::text);
    raise exception 'an upload went into another group''s folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name, owner, owner_id) values ('circle-album', c::text || '/a/b.jpg', u2, u2::text);
    raise exception 'an upload with a bad name went in';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name, owner, owner_id) values ('circle-album', 'nogroup/x.jpg', u2, u2::text);
    raise exception 'an upload outside a group folder went in';
  exception when insufficient_privilege then null; end;
  perform t87.act('authenticated', u1::text);
  if not exists (select 1 from storage.objects where name = pth) then raise exception 'the owner cannot see the photo'; end if;
  delete from storage.objects where name = pth;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'the owner deleted Bas''s photo'; end if;
  perform t87.act('authenticated', u4::text);
  if exists (select 1 from storage.objects where name = pth) then raise exception 'an invited person saw the photo'; end if;
  begin
    insert into storage.objects (bucket_id, name, owner, owner_id) values ('circle-album', c::text || '/' || gen_random_uuid()::text || '.jpg', u4, u4::text);
    raise exception 'an invited person uploaded';
  exception when insufficient_privilege then null; end;
  perform t87.act('authenticated', u5::text);
  if exists (select 1 from storage.objects where name = pth) then raise exception 'an outsider saw the photo'; end if;
  perform t87.act('anon', '');
  if exists (select 1 from storage.objects where name = pth) then raise exception 'anon saw the photo'; end if;
  perform t87.act('authenticated', u2::text);
  delete from storage.objects where name = pth;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'the uploader could not delete their photo'; end if;
  -- One stays for the down to keep.
  insert into storage.objects (bucket_id, name, owner, owner_id) values ('circle-album', c::text || '/0d0d0d0d-0000-4000-8000-0000000000f1.jpg', u2, u2::text);
  perform t87.act('none', '');
  raise notice 'T087 album by role passed';
end $$;

-- 4. Down twice: the chat goes to the private archive, the photos stay.
do $$
declare c constant uuid := '0d0d0d0d-0000-4000-8000-000000000001';
begin
  insert into public.circle_messages (id, circle_id, author, kind, photo_path)
  values ('0d0d0d0d-0000-4000-8000-0000000000c1', c, '22222222-2222-4222-8222-222222222222', 'photo', c::text || '/0d0d0d0d-0000-4000-8000-0000000000f1.jpg');
  insert into public.circle_reactions (message_id, user_id) values ('0d0d0d0d-0000-4000-8000-0000000000c1', '11111111-1111-4111-8111-111111111111');
end $$;
\i supabase/migrations/087_circle_chat_down.sql
\i supabase/migrations/087_circle_chat_down.sql
do $$
declare c constant uuid := '0d0d0d0d-0000-4000-8000-000000000001';
begin
  if (select count(*) from archive.circle_chat_087_messages where circle_id = c) <> 6 then
    raise exception 'the down kept % messages, not 6', (select count(*) from archive.circle_chat_087_messages where circle_id = c);
  end if;
  if (select count(*) from archive.circle_chat_087_reactions) <> 1 then raise exception 'the down did not keep the heart'; end if;
  if has_schema_privilege('authenticated', 'archive', 'usage') or has_schema_privilege('anon', 'archive', 'usage')
     or has_table_privilege('authenticated', 'archive.circle_chat_087_messages', 'select') then
    raise exception 'the archive is readable by an app role';
  end if;
  if to_regclass('public.circle_messages') is not null or to_regclass('public.circle_reactions') is not null then raise exception '087 tables left'; end if;
  if exists (select 1 from pg_proc where proname in ('circle_messages_note_gone', 'circle_proposals_card', 'circle_album_member')) then
    raise exception '087 functions left';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and policyname like 'circle_album_%') then raise exception '087 storage policies left'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'circle-album') or not exists (select 1 from storage.buckets where id = 'circle-album') then
    raise exception 'the down dropped the photos';
  end if;
  if (select count(*) from public.circle_notes where circle_id = c) <> 1 then raise exception 'the down touched the notes'; end if;
  if (select count(*) from public.circle_proposals where circle_id = c) <> 2 then raise exception 'the down touched the places'; end if;
  -- No card is written while 087 is gone.
  insert into public.circle_proposals (circle_id, destination_id, created_by) values (c, 'SPU', '11111111-1111-4111-8111-111111111111');
  -- While rolled back the app writes notes: one new, and Bas deletes his old one.
  insert into public.circle_notes (id, circle_id, step, author, body)
  values ('0d0d0d0d-0000-4000-8000-0000000000b3', c, 'who', '11111111-1111-4111-8111-111111111111', 'Nieuw tijdens de terugdraai');
  delete from public.circle_notes where id = '0d0d0d0d-0000-4000-8000-0000000000b2';
  raise notice 'T087 down keeps the chat';
end $$;

-- 5. Up again: the chat comes back, the archive goes.
\i supabase/migrations/087_circle_chat.sql
do $$
declare c constant uuid := '0d0d0d0d-0000-4000-8000-000000000001';
begin
  if not exists (select 1 from public.circle_messages where id = '0d0d0d0d-0000-4000-8000-0000000000c1' and kind = 'photo') then
    raise exception 'the photo message did not come back';
  end if;
  if (select count(*) from public.circle_reactions where message_id = '0d0d0d0d-0000-4000-8000-0000000000c1') <> 1 then
    raise exception 'the heart did not come back';
  end if;
  if not exists (select 1 from public.circle_messages where id = '0d0d0d0d-0000-4000-8000-0000000000b3' and step = 'who') then
    raise exception 'a note written during the roll back did not move';
  end if;
  if exists (select 1 from public.circle_messages where id = '0d0d0d0d-0000-4000-8000-0000000000b2') then
    raise exception 'a note deleted during the roll back came back';
  end if;
  if exists (select 1 from public.circle_messages where id = '0d0d0d0d-0000-4000-8000-0000000000b1') then
    raise exception 'a moved note deleted in the chat came back';
  end if;
  if (select count(*) from public.circle_messages where circle_id = c and kind = 'proposal') <> 3 then
    raise exception 'the cards are not LIS, gem:kotor and SPU';
  end if;
  if (select count(*) from public.circle_messages where circle_id = c and kind = 'text' and step is null) <> 1 then
    raise exception 'Bas''s message did not come back';
  end if;
  if to_regclass('archive.circle_chat_087_messages') is not null or to_regclass('archive.circle_chat_087_reactions') is not null then
    raise exception 'the archive was not dropped after the restore';
  end if;
  -- The restored policies work again for a member.
  perform t87.act('authenticated', '22222222-2222-4222-8222-222222222222');
  if not exists (select 1 from storage.objects where bucket_id = 'circle-album') then raise exception 'a member cannot read the album after the restore'; end if;
  -- b3, c1, Bas's text and first photo, and the cards for LIS, gem:kotor and SPU.
  if (select count(*) from public.circle_messages where circle_id = c) <> 7 then raise exception 'a member does not read the restored chat'; end if;
  perform t87.act('none', '');
  raise notice 'T087 restore passed';
end $$;
select 'T087 all passed' as result;
