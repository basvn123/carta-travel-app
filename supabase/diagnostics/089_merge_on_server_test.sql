-- Throwaway-database test of 089_merge_on_server.sql and its down file (logic
-- program rows l14 E9B-mig and J-10). NEVER run against the live project: it
-- creates and drops a database named t089. Run with psql from the repo root on
-- a scratch cluster, e.g. port 55489:
--   psql -h 127.0.0.1 -p 55489 -U postgres -d postgres -f supabase/diagnostics/089_merge_on_server_test.sql
-- Expect "merge on server self-check passed" (twice), "T089 things passed",
-- "T089 settings passed", "T089 parts passed", "T089 roles passed", "merge on server removed"
-- (twice), "T089 down keeps the data", the self-check again, "T089 up again
-- passed", and at the very end "T089 all passed".
--
-- Stubs only what Supabase gives (auth.users, auth.uid(), the roles and their
-- default grants); on top it runs the REAL schema.sql, 065 and 076. The
-- scenario acts as the role the app uses, never as the superuser, except to
-- set the scene.
\set ON_ERROR_STOP 1
drop database if exists t089;
create database t089;
\c t089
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

\i supabase/schema.sql
\i supabase/migrations/065_account_things.sql
\i supabase/migrations/076_account_things_watch.sql

\i supabase/migrations/089_merge_on_server.sql
-- twice is safe
\i supabase/migrations/089_merge_on_server.sql

create schema t89;
grant usage on schema t89 to anon, authenticated;
create function t89.act(p_role text, p_uid text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
end $$;
-- One change to one thing, and its answer.
create function t89.thing(p_id text, p_body jsonb, p_age numeric, p_seen timestamptz default null, p_del boolean default false)
returns jsonb language sql as $$
  select public.merge_account_things(jsonb_build_array(jsonb_build_object(
    'kind', 'kept', 'item_id', p_id, 'body', p_body, 'deleted', p_del, 'age_ms', p_age, 'seen_at', p_seen)))->0 $$;
create function t89.setting(p_key text, p_value jsonb, p_age numeric, p_del boolean default false, p_seen text default null)
returns jsonb language sql as $$
  select public.merge_user_settings(jsonb_build_array(jsonb_build_object(
    'key', p_key, 'value', p_value, 'deleted', p_del, 'age_ms', p_age, 'seen_at', p_seen)))->'settings' $$;
-- An account whose only settings are these choices, nine hours old. A traveller cannot delete the row, so it is set here.
create function t89.fresh(p_uid text, p_choices jsonb) returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  delete from public.user_settings where user_id = p_uid::uuid;
  perform t89.act('authenticated', p_uid);
  perform t89.setting('choices', p_choices, 9 * 3600000);
end $$;
-- The other device picks one part of choices, in sync with the account.
create function t89.phone(p_part text, p_value jsonb, p_age numeric) returns jsonb language sql as $$
  select t89.setting('choices', (public.merge_user_settings('[]')->'settings'->'choices') || jsonb_build_object(p_part, p_value), p_age, false,
    public.merge_user_settings('[]')->'key_times'->>'choices')->'choices' $$;
-- What settingsPush.js does with one part changed here p_age ago: read, decide by the time of that part, write. A null
-- value takes the part out; p_base is what both sides last had. p_between runs after the read, as another device can.
create function t89.laptop(p_part text, p_value jsonb, p_age numeric, p_base jsonb, p_between text default null)
returns jsonb language plpgsql as $$
declare
  a jsonb := public.merge_user_settings('[]');
  theirs jsonb := a->'settings'->'choices';
  last timestamptz := coalesce(a->'part_times'->'choices'->>p_part, a->'key_times'->>'choices');
begin
  if theirs->p_part is distinct from p_base and (a->>'now')::timestamptz - p_age * interval '1 millisecond' <= last then
    return theirs;
  end if;
  if p_between is not null then execute p_between; end if;
  return t89.setting('choices', case when p_value is null then theirs - p_part else theirs || jsonb_build_object(p_part, p_value) end,
    p_age, false, a->'key_times'->>'choices')->'choices';
end $$;
-- How long ago the account says a part last changed, in whole minutes.
create function t89.ago(p_part text) returns int language sql as $$
  select round(extract(epoch from (a->>'now')::timestamptz - (a->'part_times'->'choices'->>p_part)::timestamptz) / 60)::int
  from public.merge_user_settings('[]') as a $$;
create function t89.fails(p_sql text, p_code text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    if sqlstate <> p_code then raise exception 'expected %, got % (%) from: %', p_code, sqlstate, sqlerrm, p_sql; end if;
    return;
  end;
  raise exception 'should have failed with %: %', p_code, p_sql;
end $$;

insert into auth.users values
  ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'),
  ('33333333-3333-4333-8333-333333333333'), ('44444444-4444-4444-8444-444444444444');

-- 1. Kept things.
do $$
declare
  u1 constant text := '11111111-1111-4111-8111-111111111111';
  hour constant numeric := 3600000;
  a jsonb; b jsonb; r public.account_things%rowtype; n int;
begin
  perform t89.act('authenticated', u1);

  -- Only the device has it: kept, dated by its age.
  a := t89.thing('k1', '{"n":1}', 2 * hour);
  select * into r from public.account_things where item_id = 'k1';
  if a->>'result' <> 'applied' or r.user_id::text <> u1
     or abs(extract(epoch from (clock_timestamp() - r.updated_at)) - 7200) > 30 then
    raise exception 'a new thing is not dated two hours back: % %', a, r;
  end if;

  -- The same call again writes nothing.
  a := t89.thing('k1', '{"n":1}', 2 * hour);
  if a->>'result' <> 'same' or (select updated_at from public.account_things where item_id = 'k1') <> r.updated_at then
    raise exception 'the same call twice moved the row: %', a;
  end if;

  -- Offline device: changed 3 h ago, comes online now; the 2 h old change stays.
  a := t89.thing('k1', '{"n":"late"}', 3 * hour);
  if a->>'result' <> 'kept' or a->'body' <> '{"n":1}' then raise exception 'an older change won: %', a; end if;
  -- Changed 1 h ago: newer, wins, and is dated one hour back, not now.
  a := t89.thing('k1', '{"n":2}', hour);
  if a->>'result' <> 'applied'
     or abs(extract(epoch from (clock_timestamp() - (a->>'updated_at')::timestamptz)) - 3600) > 30 then
    raise exception 'a newer offline change: %', a;
  end if;

  -- A negative age (the clock was set back after the change) is now, never later.
  a := t89.thing('k2', '{"n":1}', -400 * 24 * hour);
  if (a->>'updated_at')::timestamptz > clock_timestamp() then raise exception 'a thing landed in the future: %', a; end if;
  -- An absurd age is capped, not an error.
  a := t89.thing('k3', '{"n":1}', 1e30);
  if a->>'result' <> 'applied' then raise exception 'a huge age: %', a; end if;

  -- The device changed the copy the account still holds: it wins whatever the
  -- age says, and updated_at moves so other devices notice.
  select * into r from public.account_things where item_id = 'k1';
  a := t89.thing('k1', '{"n":3}', 9 * hour, r.updated_at);
  if a->>'result' <> 'applied' or (a->>'updated_at')::timestamptz <= r.updated_at then
    raise exception 'a change on the seen copy: %', a;
  end if;
  -- With yesterday's mark it is an ordinary old change again.
  b := t89.thing('k1', '{"n":4}', 9 * hour, r.updated_at);
  if b->>'result' <> 'kept' then raise exception 'an outdated mark won: %', b; end if;

  -- A removal without a time only counts for the copy the device had seen.
  a := t89.thing('k1', null, null, r.updated_at, true);
  if a->>'result' <> 'kept' then raise exception 'a removal of an older copy won: %', a; end if;
  a := t89.thing('k1', null, null, (b->>'updated_at')::timestamptz, true);
  select * into r from public.account_things where item_id = 'k1';
  if a->>'result' <> 'applied' or r.deleted_at is null or r.body <> '{}' then raise exception 'the removal: % %', a, r; end if;
  a := t89.thing('k1', null, null, r.updated_at, true);
  if a->>'result' <> 'same' then raise exception 'the removal twice: %', a; end if;
  -- An older copy does not bring it back; a later change does.
  a := t89.thing('k1', '{"n":3}', hour);
  if a->>'result' <> 'kept' or a->>'deleted_at' is null then raise exception 'an older copy undid a removal: %', a; end if;
  perform pg_sleep(0.01);
  a := t89.thing('k1', '{"n":5}', 0);
  if a->>'result' <> 'applied' or a->>'deleted_at' is not null then raise exception 'a later change after a removal: %', a; end if;
  -- Removing what the account never had writes nothing.
  a := t89.thing('nope', null, null, null, true);
  if a->>'result' <> 'gone' then raise exception 'removing nothing: %', a; end if;

  -- A row a fast clock wrote before 089 lies a year ahead. A device that has
  -- it can change it, and the row comes back to the present.
  insert into public.account_things (user_id, kind, item_id, body, updated_at)
    values (u1::uuid, 'kept', 'future', '{"n":1}', date_trunc('milliseconds', now()) + interval '1 year') returning * into r;
  a := t89.thing('future', '{"n":2}', 0, r.updated_at);
  if a->>'result' <> 'applied' or (a->>'updated_at')::timestamptz > clock_timestamp() then
    raise exception 'a row from the future: %', a;
  end if;

  -- Too big: that one is refused, the rest of the call goes through.
  a := public.merge_account_things(jsonb_build_array(
    jsonb_build_object('kind', 'trip', 'item_id', 'big', 'body', jsonb_build_object('t', repeat('x', 262145)), 'age_ms', 0),
    jsonb_build_object('kind', 'trip', 'item_id', 'small', 'body', '{}'::jsonb, 'age_ms', 0)));
  if a->0->>'result' <> 'refused' or a->1->>'result' <> 'applied' then raise exception 'an oversized thing: %', a; end if;
  if public.merge_account_things('[]') <> '[]' then raise exception 'an empty call'; end if;

  -- Bad input fails as a whole.
  perform t89.fails('select public.merge_account_things(null)', '22023');
  perform t89.fails('select public.merge_account_things(''{}'')', '22023');
  perform t89.fails('select public.merge_account_things(''[{"kind":"kept"}]'')', '22023');
  perform t89.fails('select public.merge_account_things(''[{"kind":"other","item_id":"x","body":{}}]'')', '23514');
  perform t89.fails('select public.merge_account_things((select jsonb_agg(jsonb_build_object(''kind'', ''kept'')) from generate_series(1, 201)))', '54000');

  -- A full account: refused, not an error, and what is there can still change.
  select count(*) into n from public.account_things;
  insert into public.account_things (user_id, kind, item_id) select u1::uuid, 'journey', 'j' || g from generate_series(1, 1000 - n) g;
  a := t89.thing('one-too-many', '{}', 0);
  if a->>'result' <> 'refused' then raise exception 'the 1001st thing: %', a; end if;
  perform pg_sleep(0.01);
  if t89.thing('k2', '{"n":9}', 0)->>'result' <> 'applied' then raise exception 'a full account cannot change a thing'; end if;
  raise notice 'T089 things passed';
end $$;

-- 2. Settings.
do $$
declare
  u1 constant text := '11111111-1111-4111-8111-111111111111';
  u2 constant text := '22222222-2222-4222-8222-222222222222';
  hour constant numeric := 3600000;
  s jsonb; r public.user_settings%rowtype; seen text;
begin
  perform t89.act('authenticated', u1);
  if public.merge_user_settings('[]')->'settings' <> '{}' or exists (select 1 from public.user_settings) then
    raise exception 'an empty call wrote a row';
  end if;
  -- Two devices, two keys: both stay.
  perform t89.setting('sortKey', '"price"', 2 * hour);
  s := t89.setting('lang', '"nl"', 5 * hour);
  if s <> '{"sortKey":"price","lang":"nl"}' then raise exception 'two keys: %', s; end if;
  -- One key: the newer change, whichever comes in last.
  if t89.setting('sortKey', '"name"', 3 * hour)->>'sortKey' <> 'price' then raise exception 'an older setting won'; end if;
  if t89.setting('sortKey', '"rating"', hour)->>'sortKey' <> 'rating' then raise exception 'a newer setting lost'; end if;
  -- Twice the same: the row does not move.
  select * into r from public.user_settings;
  perform t89.setting('sortKey', '"rating"', hour);
  if (select row(u.*)::text from public.user_settings u) <> row(r.*)::text then raise exception 'the same call twice moved the settings'; end if;
  if (r.key_times->>'sortKey')::timestamptz > clock_timestamp() then raise exception 'a setting landed in the future'; end if;
  -- A removal holds against an older copy and yields to a later change.
  s := t89.setting('sortKey', null, 0, true);
  if s ? 'sortKey' then raise exception 'a removal: %', s; end if;
  if t89.setting('sortKey', '"rating"', hour) ? 'sortKey' then raise exception 'an older copy undid a removal'; end if;
  perform pg_sleep(0.01);
  if t89.setting('sortKey', '"price"', 0)->>'sortKey' <> 'price' then raise exception 'a later change after a removal'; end if;
  -- null is a value, not a removal.
  s := t89.setting('passport', 'null', 0);
  if not s ? 'passport' then raise exception 'a null value: %', s; end if;

  perform t89.fails('select public.merge_user_settings(''[{"key":"a b","value":1}]'')', '22023');
  perform t89.fails('select public.merge_user_settings(''[{"key":"a"}]'')', '22023');
  perform t89.fails('select public.merge_user_settings(jsonb_build_array(jsonb_build_object(''key'', ''a'', ''value'', repeat(''x'', 262145))))', '54000');
  perform t89.fails('select public.merge_user_settings((select jsonb_agg(jsonb_build_object(''key'', ''k'' || g, ''value'', g)) from generate_series(1, 65) g))', '54000');

  -- The app from before 089 replaces the whole blob (saveUserSettings): that
  -- counts as a change of every key at that time, and a clock that ran a year
  -- ahead does not lock the settings.
  perform t89.act('authenticated', u2);
  insert into public.user_settings (user_id, settings, updated_at)
    values (u2::uuid, '{"sortKey":"price","lang":"nl"}', now() - interval '2 hours');
  if t89.setting('sortKey', '"name"', 3 * hour)->>'sortKey' <> 'price' then raise exception 'older than the old blob, and won'; end if;
  if t89.setting('sortKey', '"name"', hour) <> '{"sortKey":"name","lang":"nl"}' then raise exception 'newer than the old blob, and lost'; end if;
  update public.user_settings set settings = '{"sortKey":"old","lang":"nl"}', updated_at = now() + interval '1 year';
  if t89.setting('sortKey', '"name"', hour)->>'sortKey' <> 'old' then raise exception 'the direct write was not seen as newer'; end if;
  perform pg_sleep(0.01);
  if t89.setting('sortKey', '"name"', 0)->>'sortKey' <> 'name' then raise exception 'a blob from the future locked the settings'; end if;
  if exists (select 1 from public.user_settings where updated_at > clock_timestamp()) then raise exception 'the future blob kept its time'; end if;

  -- A change made on the copy that still stands wins whatever its age says;
  -- with an outdated mark it is an ordinary old change.
  seen := public.merge_user_settings('[]')->'key_times'->>'sortKey';
  if t89.setting('sortKey', '"joined"', 9 * hour, false, seen)->>'sortKey' <> 'joined' then raise exception 'a change on the seen copy lost'; end if;
  if t89.setting('sortKey', '"stale"', 9 * hour, false, seen)->>'sortKey' <> 'joined' then raise exception 'an outdated mark won'; end if;
  raise notice 'T089 settings passed';
end $$;

-- 3. A time per part (R7 and R9 of tests/settingsPush.test.mjs, here on the SQL itself).
do $$
declare
  u4 constant text := '44444444-4444-4444-8444-444444444444';
  hour constant numeric := 3600000;
  start constant jsonb := '{"group_size":2,"stay_tier":"home","trip_days":7}';
  s jsonb; a jsonb; b jsonb; r public.user_settings%rowtype;
begin
  perform t89.act('authenticated', u4);
  a := public.merge_user_settings('[]');
  if a->'part_times' <> '{}' or (a->>'now')::timestamptz is distinct from date_trunc('milliseconds', (a->>'now')::timestamptz)
     or abs(extract(epoch from clock_timestamp() - (a->>'now')::timestamptz)) > 30 then
    raise exception 'an account without settings: %', a;
  end if;

  -- R9. The phone's party 3 h ago and its bed 1 h ago; the party picked offline in between is the newest.
  perform t89.fresh(u4, start);
  if public.merge_user_settings('[]')->'part_times' <> '{}' then raise exception 'a first value has the time of its key'; end if;
  perform t89.phone('group_size', '4', 3 * hour);
  perform t89.phone('stay_tier', '"hotel4"', hour);
  if array[t89.ago('group_size'), t89.ago('stay_tier'), t89.ago('trip_days')] <> array[180, 60, 540] then
    raise exception 'the times of the parts: %', public.merge_user_settings('[]')->'part_times';
  end if;
  s := t89.laptop('group_size', '5', 2 * hour, '2');
  s := t89.laptop('trip_days', '5', 0, '7');
  if s <> '{"group_size":5,"stay_tier":"hotel4","trip_days":5}' then raise exception 'R9: %', s; end if;
  -- Dated when it was made, and not after the bed: a third device's party from 90 minutes ago is newer.
  if t89.ago('group_size') <> 120 then raise exception 'the offline party is dated % minutes back', t89.ago('group_size'); end if;
  if t89.laptop('group_size', '3', 1.5 * hour, '2')->>'group_size' <> '3' then raise exception 'a newer party lost to its key'; end if;

  -- The mirror: the phone's party is the newer one, so it stays.
  perform t89.fresh(u4, start);
  perform t89.phone('group_size', '4', 1.5 * hour);
  perform t89.phone('stay_tier', '"hotel4"', hour);
  s := t89.laptop('group_size', '5', 2 * hour, '2');
  if s <> '{"group_size":4,"stay_tier":"hotel4","trip_days":7}' then raise exception 'the mirror of R9: %', s; end if;

  -- R7: the offline party is older than the phone's; the days picked now go up beside it.
  perform t89.fresh(u4, start);
  perform t89.phone('group_size', '4', hour);
  perform t89.laptop('group_size', '3', 2 * hour, '2');
  s := t89.laptop('trip_days', '5', 0, '7');
  if s <> '{"group_size":4,"stay_tier":"home","trip_days":5}' then raise exception 'R7: %', s; end if;

  -- A part taken out keeps its time: an older pick does not bring it back, a later one does.
  s := t89.laptop('trip_days', null, 0, '5');
  if s ? 'trip_days' or t89.ago('trip_days') <> 0 then raise exception 'a part taken out: %', s; end if;
  if t89.laptop('trip_days', '9', hour, '7') ? 'trip_days' then raise exception 'an older pick undid a removal'; end if;
  perform pg_sleep(0.01);
  if t89.laptop('trip_days', '9', 0, '7')->>'trip_days' <> '9' then raise exception 'a later pick after a removal lost'; end if;

  -- Another device writes between the read and the write. Its own change is an hour old, so by age the merge would win
  -- and put its older party back; the mark says it was made with another copy, so nothing is written.
  perform t89.fresh(u4, start);
  s := t89.laptop('trip_days', '5', 0, '7', format('select t89.phone(''group_size'', ''4'', %s)', hour));
  if s <> '{"group_size":4,"stay_tier":"home","trip_days":7}' then raise exception 'written over what came in between: %', s; end if;
  s := t89.laptop('trip_days', '5', 0, '7');
  if s <> '{"group_size":4,"stay_tier":"home","trip_days":5}' then raise exception 'the second round: %', s; end if;
  -- The same for a list, which is merged on the device too.
  perform t89.setting('favorites', '["a"]', 9 * hour);
  if t89.setting('favorites', '["b"]', 0) <> public.merge_user_settings('[]')->'settings'
     or public.merge_user_settings('[]')->'settings'->'favorites' <> '["a"]' then
    raise exception 'a list merged with no copy was written';
  end if;

  -- The app from before 089 replaces the blob, 90 minutes ago: which part it changed is not known, so every part has
  -- that time and none keeps an older one. The times of before stay gone when the phone picks a bed after it.
  update public.user_settings set settings = jsonb_build_object('choices', start || '{"group_size":6}'), updated_at = now() - interval '90 minutes';
  if public.merge_user_settings('[]')->'part_times' <> '{}' then raise exception 'part times outlived the blob'; end if;
  perform t89.phone('stay_tier', '"dorm"', hour);
  if array[t89.ago('group_size'), t89.ago('stay_tier'), t89.ago('trip_days')] <> array[90, 60, 90] then
    raise exception 'the times after the blob: %', public.merge_user_settings('[]')->'part_times';
  end if;
  if t89.laptop('group_size', '3', 2 * hour, '2')->>'group_size' <> '6' then raise exception 'older than the blob, and won'; end if;
  if t89.laptop('group_size', '3', 1.2 * hour, '2')->>'group_size' <> '3' then raise exception 'newer than the blob, and lost'; end if;

  -- The same call twice moves nothing; a value that is no object any more, or a removed key, leaves no part times.
  select * into r from public.user_settings;
  perform t89.setting('choices', r.settings->'choices', 0, false, r.key_times->>'choices');
  if (select row(u.*)::text from public.user_settings u) <> row(r.*)::text then raise exception 'the same choices twice moved the row'; end if;
  perform pg_sleep(0.01);
  perform t89.setting('choices', null, 0, true);
  if public.merge_user_settings('[]')->'part_times' ? 'choices' then raise exception 'a removed key left its parts'; end if;

  -- The times are a help and no reason to refuse: past 64 KB they go, and the setting is written.
  perform t89.setting('big', '{"a":1}', hour);
  a := public.merge_user_settings('[]');
  b := public.merge_user_settings(jsonb_build_array(jsonb_build_object('key', 'big', 'age_ms', 0, 'seen_at', a->'key_times'->'big',
    'value', (select jsonb_object_agg('p' || g, g) from generate_series(1, 5000) g))));
  if (b->'settings'->'big'->>'p5000') is distinct from '5000' or b->'part_times' <> '{}'
     or (select part_times from public.user_settings) <> '{}' then
    raise exception 'too many parts: %', b->'part_times';
  end if;
  raise notice 'T089 parts passed';
end $$;

-- 4. Roles: nobody reaches another account, and no account means no call.
do $$
declare u3 constant text := '33333333-3333-4333-8333-333333333333'; a jsonb; n int;
begin
  perform t89.act('authenticated', u3);
  -- A user id in the input is ignored; the row is the caller's.
  a := public.merge_account_things(jsonb_build_array(jsonb_build_object(
    'user_id', '11111111-1111-4111-8111-111111111111', 'kind', 'kept', 'item_id', 'k2', 'body', '{"mine":true}'::jsonb, 'age_ms', 0)));
  if a->0->>'result' <> 'applied' then raise exception 'k2 of another account was seen: %', a; end if;
  select count(*) into n from public.account_things;
  if n <> 1 then raise exception 'sees % rows, expected its own one', n; end if;
  if public.merge_user_settings('[]')->'settings' <> '{}' then raise exception 'reads settings of another account'; end if;
  -- Changes made for another account are refused; the caller's own id is fine.
  perform t89.fails('select public.merge_account_things(''[]'', ''11111111-1111-4111-8111-111111111111'')', '42501');
  perform t89.fails('select public.merge_user_settings(''[]'', ''11111111-1111-4111-8111-111111111111'')', '42501');
  perform public.merge_account_things('[]', u3::uuid), public.merge_user_settings('[]', u3::uuid);

  perform t89.act('authenticated', null);
  perform t89.fails('select public.merge_account_things(''[]'')', '42501');
  perform t89.fails('select public.merge_user_settings(''[]'')', '42501');
  perform t89.act('anon', null);
  perform t89.fails('select public.merge_account_things(''[]'')', '42501');
  perform t89.fails('select public.merge_user_settings(''[]'')', '42501');
  perform set_config('role', 'none', true);
  if (select body from public.account_things where user_id = '11111111-1111-4111-8111-111111111111' and item_id = 'k2') <> '{"n":9}' then
    raise exception 'another account''s thing changed';
  end if;
  raise notice 'T089 roles passed';
end $$;

-- 5. Down (twice), with every row still there, and up again.
create table t89.things as select * from public.account_things;
create table t89.settings as select user_id, settings, updated_at from public.user_settings;
\i supabase/migrations/089_merge_on_server_down.sql
\i supabase/migrations/089_merge_on_server_down.sql
do $$
begin
  if exists (select * from t89.things except select * from public.account_things)
     or exists (select * from t89.settings except select user_id, settings, updated_at from public.user_settings) then
    raise exception 'the down file changed a row';
  end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'user_settings'
             and column_name in ('key_times', 'part_times', 'merged_at')) then
    raise exception 'the down file left a column';
  end if;
  raise notice 'T089 down keeps the data';
end $$;
\i supabase/migrations/089_merge_on_server.sql
do $$
declare s jsonb;
begin
  perform t89.act('authenticated', '11111111-1111-4111-8111-111111111111');
  perform pg_sleep(0.01);
  s := t89.setting('sortKey', '"after"', 0);
  if public.merge_user_settings('[]')->'part_times' <> '{}' then raise exception 'part times came back'; end if;
  if s->>'sortKey' <> 'after' or s->>'lang' <> 'nl' then raise exception 'settings after down and up: %', s; end if;
  if t89.thing('k2', '{"n":10}', 0)->>'result' <> 'applied' then raise exception 'things after down and up'; end if;
  raise notice 'T089 up again passed';
end $$;

\c postgres
drop database t089;
\echo T089 all passed
