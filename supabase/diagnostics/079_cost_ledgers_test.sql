-- Throwaway-database test of 079_cost_ledgers.sql and its down file (K1, G15
-- phase 2). NEVER run against the live project: it creates and drops a
-- database named t079. Run with psql from the repo root on a scratch
-- cluster, e.g. port 55433:
--   psql -h 127.0.0.1 -p 55433 -U postgres -d postgres -f supabase/diagnostics/079_cost_ledgers_test.sql
-- Expect, in this order: "cost ledgers self-check passed" (twice), "T079
-- scenario passed", "cost ledgers removed", "down ok, group costs kept: 2",
-- and at the very end "T079 all passed".
--
-- It runs against stubs of auth, 002 (trip_plans) and 058 with 077
-- (group_trip_expenses), and gives anon and authenticated the same default
-- grants Supabase gives, so a forgotten revoke fails here as it would live.
-- The scenario calls every function as the role the app would use
-- (anon, or authenticated with a user id), never as the superuser.
\set ON_ERROR_STOP 1
drop database if exists t079;
create database t079;
\c t079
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

create table public.trip_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text);
create table public.group_trip_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null, paid_by uuid not null,
  amount_cents integer not null check (amount_cents between 1 and 10000000),
  description text not null default '', split_among uuid[] not null,
  created_by uuid, created_at timestamptz not null default now(),
  shares jsonb, currency text not null default 'EUR', amount_orig numeric(12, 2), rate numeric(14, 8),
  category text, client_id text, spent_on date, updated_at timestamptz);
create unique index group_trip_expenses_client_idx on public.group_trip_expenses (group_id, client_id) where client_id is not null;
revoke update on public.group_trip_expenses from authenticated, anon;
grant update (amount_cents, description, split_among, shares, currency, amount_orig, rate, category, spent_on, updated_at)
  on public.group_trip_expenses to authenticated;

-- Test helpers. act() becomes the role and the caller the app would be.
create schema t79;
grant usage on schema t79 to anon, authenticated;
create function t79.act(p_role text, p_uid text, p_ip text) returns void language plpgsql as $$
begin
  perform set_config('role', p_role, true);
  perform set_config('test.uid', coalesce(p_uid, ''), true);
  perform set_config('request.headers', json_build_object('cf-connecting-ip', p_ip)::text, true);
end $$;
create function t79.ok(j jsonb, label text) returns void language plpgsql as $$
begin
  if j is null or (j ->> 'ok') is distinct from 'true' then raise exception '% should pass, got %', label, j; end if;
end $$;
create function t79.err(j jsonb, word text, label text) returns void language plpgsql as $$
begin
  if j is null or (j ->> 'error') is distinct from word then raise exception '% should answer %, got %', label, word, j; end if;
end $$;

\i supabase/migrations/079_cost_ledgers.sql
-- twice is safe
\i supabase/migrations/079_cost_ledgers.sql

insert into auth.users values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222'), ('33333333-3333-4333-8333-333333333333');
insert into public.trip_plans (id, user_id, label) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'Portugal');
insert into public.group_trip_expenses (group_id, paid_by, amount_cents, description, split_among, client_id)
values ('99999999-9999-4999-8999-999999999999', '11111111-1111-4111-8111-111111111111', 1200, 'Lunch',
        array['11111111-1111-4111-8111-111111111111'::uuid], 'g:1');

do $$
declare
  u1 constant text := '11111111-1111-4111-8111-111111111111';
  u2 constant text := '22222222-2222-4222-8222-222222222222';
  u3 constant text := '33333333-3333-4333-8333-333333333333';
  plan_a constant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  gone constant jsonb := '{"error": "gone"}';
  j jsonb; j2 jsonb;
  led_a uuid; led_b uuid; link_a uuid;
  tok_a text; tok_b text; tok_x text; tok_new text;
  key_ana text; key_tom text; key_bo text;
  p_me uuid; p_tom uuid; p_ana uuid; p_b_me uuid; p_b_bo uuid; p_x uuid;
  n int; n_people int; n_entries int; rev bigint; tbl text; fn text;
  taxi jsonb;
begin
  -- 1. The owner makes ledger A from the phone, with its first link.
  perform t79.act('authenticated', u1, '198.51.100.1');
  j := public.costs_create_ledger('trip-a', 'Portugal', plan_a,
    '[{"ref":"me","name":"Bas","me":true},{"ref":"p0","name":"Tom"}]',
    '[{"client_id":"abcd1234:1","paid_by":"me","amount_cents":3000,"description":"Dinner","shares":{"me":1500,"p0":1500},"currency":"EUR","category":"food","spent_on":"2026-06-01","about":"stay:lisbon"}]',
    '[{"client_id":"s:1","from_person":"p0","to_person":"me","amount_cents":500}]',
    '2026-06-01', '2026-06-08', true);
  perform t79.ok(j, 'create A');
  led_a := (j ->> 'ledger')::uuid; tok_a := j -> 'link' ->> 'token'; link_a := (j -> 'link' ->> 'id')::uuid;
  p_me := (j ->> 'me')::uuid; p_tom := (j -> 'people' ->> 'p0')::uuid;
  if tok_a is null or tok_a !~ '^[0-9a-f]{64}$' or (j ->> 'created') <> 'true' or p_tom is null
     or (j -> 'people' ->> 'me')::uuid <> p_me then
    raise exception 'create A answered %', j;
  end if;

  -- The same import again writes nothing and shows no token a second time.
  j2 := public.costs_create_ledger('trip-a', 'Portugal', plan_a,
    '[{"ref":"me","name":"Bas","me":true},{"ref":"p0","name":"Tom"}]',
    '[{"client_id":"abcd1234:1","paid_by":"me","amount_cents":3000,"description":"Dinner","shares":{"me":1500,"p0":1500},"currency":"EUR","category":"food","spent_on":"2026-06-01","about":"stay:lisbon"}]',
    '[{"client_id":"s:1","from_person":"p0","to_person":"me","amount_cents":500}]',
    '2026-06-01', '2026-06-08', true);
  perform t79.ok(j2, 'import twice');
  if (j2 ->> 'ledger')::uuid <> led_a or (j2 ->> 'created') <> 'false' or j2 -> 'link' <> 'null'::jsonb
     or (j2 ->> 'rev') <> (j ->> 'rev') then
    raise exception 'second import answered % after %', j2, j;
  end if;
  -- A bad cost halfway rolls the whole import back (it raises).
  begin
    perform public.costs_create_ledger('trip-bad', 'Bad', null,
      '[{"ref":"me","name":"Bas","me":true}]',
      '[{"client_id":"x:1","paid_by":"me","amount_cents":100,"shares":{"me":99}}]');
    raise exception 'an import with a split that does not add up went through';
  exception when raise_exception then
    if sqlerrm <> 'costs_import:bad_shares' then raise; end if;
  end;
  -- Someone else's trip cannot be tied to a ledger.
  perform t79.act('authenticated', u2, '198.51.100.2');
  perform t79.err(public.costs_create_ledger('trip-steal', 'x', plan_a, '[{"ref":"me","name":"Cas","me":true}]'),
                  'not_your_trip', 'tying a stranger''s trip');

  -- 2. A second owner makes ledger B.
  j := public.costs_create_ledger('trip-b', 'Spain', null,
    '[{"ref":"me","name":"Cas","me":true},{"ref":"p0","name":"Bo"}]',
    '[{"client_id":"b:1","paid_by":"me","amount_cents":1000,"shares":{"me":1000}}]',
    '[]', null, null, true);
  perform t79.ok(j, 'create B');
  led_b := (j ->> 'ledger')::uuid; tok_b := j -> 'link' ->> 'token';
  p_b_me := (j ->> 'me')::uuid; p_b_bo := (j -> 'people' ->> 'p0')::uuid;

  perform t79.act('none', '', '');
  select count(*) into n from public.cost_ledgers;
  if n <> 2 then raise exception '% ledgers after the imports, expected 2', n; end if;
  if (select count(*) from public.cost_ledger_people where ledger_id = led_a) <> 2
     or (select count(*) from public.cost_ledger_entries where ledger_id = led_a) <> 1
     or (select count(*) from public.cost_ledger_settlements where ledger_id = led_a) <> 1
     or (select count(*) from public.cost_ledger_links where ledger_id = led_a) <> 1 then
    raise exception 'the second import changed the row counts of A';
  end if;
  -- The token is stored as its hash and nowhere in clear.
  if exists (select 1 from public.cost_ledger_links where token_hash = tok_a)
     or not exists (select 1 from public.cost_ledger_links
                     where token_hash = encode(sha256(convert_to(tok_a, 'UTF8')), 'hex')) then
    raise exception 'the token is not stored as a sha256 hash only';
  end if;

  -- 3. A client role reaches no table and no internal function.
  foreach tbl in array array['cost_ledgers', 'cost_ledger_people', 'cost_ledger_entries', 'cost_ledger_settlements',
                             'cost_ledger_links', 'cost_ledger_attempts', 'cost_ledger_salt'] loop
    perform t79.act('anon', '', '203.0.113.1');
    begin
      execute format('select count(*) from public.%I', tbl) into n;
      raise exception 'anon read %', tbl;
    exception when insufficient_privilege then null; end;
    begin
      execute format('delete from public.%I', tbl);
      raise exception 'anon deleted from %', tbl;
    exception when insufficient_privilege then null; end;
    perform t79.act('authenticated', u1, '203.0.113.1');
    begin
      execute format('select count(*) from public.%I', tbl) into n;
      raise exception 'authenticated read %', tbl;
    exception when insufficient_privilege then null; end;
  end loop;
  perform t79.act('anon', '', '203.0.113.1');
  begin
    insert into public.cost_ledger_people (ledger_id, name) values (led_a, 'Mallory');
    raise exception 'anon inserted a person';
  exception when insufficient_privilege then null; end;
  foreach fn in array array[
    format('select public.costs_actor(%L, null, null)', tok_a),
    format('select public.costs_snapshot(%L, null, false, false, null, false)', led_a),
    format('select public.costs_do_put_entry(%L, %L, true, true, ''{}''::jsonb, false)', led_a, p_me),
    format('select public.costs_do_delete_entry(%L, %L, true, true, ''abcd1234:1'')', led_a, p_me),
    format('select public.costs_hash(%L)', tok_a),
    'select public.costs_new_secret()',
    format('select public.costs_member_open(%L, null)', led_a),
    format('select public.costs_create_link(%L, null)', led_a),
    format('select public.costs_revoke_link(%L, null)', led_a),
    format('select public.costs_delete_ledger(%L)', led_a),
    format('select public.costs_claim(%L, null)', tok_a),
    'select public.costs_my_ledgers()',
    'select public.costs_create_ledger(''anon-ref'')'
  ] loop
    begin
      execute fn;
      raise exception 'anon ran: %', fn;
    exception when insufficient_privilege then null; end;
  end loop;
  -- Signed in, the internals are still out of reach.
  perform t79.act('authenticated', u2, '203.0.113.1');
  foreach fn in array array[
    format('select public.costs_actor(null, null, %L)', led_a),
    format('select public.costs_snapshot(%L, null, true, true, null, true)', led_a),
    format('select public.costs_do_put_entry(%L, %L, true, true, ''{}''::jsonb, false)', led_a, p_me),
    format('select public.costs_own(%L)', led_a)
  ] loop
    begin
      execute fn;
      raise exception 'authenticated ran: %', fn;
    exception when insufficient_privilege then null; end;
  end loop;

  -- 4. A guest with the token reads the ledger, and only the ledger.
  perform t79.act('anon', '', '203.0.113.2');
  j := public.costs_open(tok_a);
  perform t79.ok(j, 'guest open');
  if jsonb_array_length(j -> 'entries') <> 1 or jsonb_array_length(j -> 'people') <> 2
     or jsonb_array_length(j -> 'settlements') <> 1 or j -> 'ledger' ->> 'title' <> 'Portugal'
     or j -> 'ledger' -> 'id' <> 'null'::jsonb or j -> 'me' -> 'person' <> 'null'::jsonb
     or j -> 'entries' -> 0 ->> 'about' <> 'stay:lisbon' then
    raise exception 'guest open answered %', j;
  end if;
  -- No trip, no account id, no ledger id, no secret in what a guest gets.
  if j::text like '%' || plan_a::text || '%' or j::text like '%' || u1 || '%' or j::text like '%' || led_a::text || '%'
     or j::text ~ '(key_hash|token|user_id|owner_id|trip_plan)' then
    raise exception 'guest open leaks: %', j;
  end if;
  -- A wrong token gets nothing, and the same answer as no ledger at all.
  perform t79.act('anon', '', '203.0.113.9');
  if public.costs_open(repeat('0', 64)) <> gone or public.costs_open(null) <> gone or public.costs_open('x') <> gone
     or public.costs_open(upper(tok_a)) <> gone or public.costs_open(tok_a || '0') <> gone
     or public.costs_put_entry(repeat('0', 64), null, '{}'::jsonb) <> gone
     or public.costs_join(repeat('0', 64), 'Eve') <> gone
     or public.costs_delete_entry(repeat('0', 64), null, 'abcd1234:1') <> gone
     or public.costs_put_settlement(repeat('0', 64), null, '{}'::jsonb) <> gone
     or public.costs_delete_settlement(repeat('0', 64), null, 's:1') <> gone then
    raise exception 'a wrong token did not answer exactly %', gone;
  end if;

  -- 5. Joining: type a name, or pick one nobody holds.
  perform t79.act('anon', '', '203.0.113.2');
  j := public.costs_join(tok_a, '  Ana ');
  perform t79.ok(j, 'join Ana');
  key_ana := j ->> 'key'; p_ana := (j ->> 'person')::uuid;
  if key_ana !~ '^[0-9a-f]{64}$' then raise exception 'join gave no key: %', j; end if;
  j := public.costs_join(tok_a, null, p_tom);
  perform t79.ok(j, 'pick Tom');
  key_tom := j ->> 'key';
  if (j ->> 'person')::uuid <> p_tom then raise exception 'picking Tom gave %', j; end if;
  perform t79.act('anon', '', '203.0.113.3');
  perform t79.err(public.costs_join(tok_a, null, p_tom), 'taken', 'picking a held name');
  perform t79.err(public.costs_join(tok_a, 'tom'), 'taken', 'typing a held name');
  perform t79.err(public.costs_join(tok_a, 'see http://spam.example'), 'bad_name', 'a link as a name');
  perform t79.err(public.costs_join(tok_a, repeat('a', 41)), 'bad_name', 'an over-long name');
  perform t79.err(public.costs_join(tok_a, ''), 'bad_name', 'an empty name');
  perform t79.err(public.costs_join(tok_a, 'A' || chr(7) || 'na'), 'bad_name', 'a control character in a name');
  perform t79.err(public.costs_join(tok_a, 'A' || chr(8238) || 'na'), 'bad_name', 'a direction override in a name');
  -- A person of ledger B cannot be picked through ledger A's link.
  perform t79.err(public.costs_join(tok_a, null, p_b_bo), 'no_person', 'picking a person of another ledger');
  j := public.costs_join(tok_b, 'Bo');
  perform t79.ok(j, 'join B as Bo');
  key_bo := j ->> 'key';
  if (j ->> 'person')::uuid <> p_b_bo then raise exception 'typing an unheld name made a second person: %', j; end if;
  perform t79.act('none', '', '');
  if exists (select 1 from public.cost_ledger_people where key_hash in (key_ana, key_tom, key_bo)) then
    raise exception 'a guest key is stored in clear';
  end if;

  -- 6. A guest adds a cost and reads it back.
  perform t79.act('anon', '', '203.0.113.2');
  taxi := jsonb_build_object('client_id', 'ana:1', 'paid_by', p_ana, 'amount_cents', 2000, 'description', 'Taxi',
                             'shares', jsonb_build_object(p_ana::text, 1000, p_tom::text, 1000), 'category', 'transport');
  j := public.costs_put_entry(tok_a, key_ana, taxi);
  perform t79.ok(j, 'guest adds a cost');
  rev := (j ->> 'rev')::bigint;
  if (j -> 'entry' ->> 'created_by_person')::uuid <> p_ana then raise exception 'the cost is not Ana''s: %', j; end if;
  j := public.costs_open(tok_a, key_ana);
  if jsonb_array_length(j -> 'entries') <> 2 or (j -> 'me' ->> 'person')::uuid <> p_ana or (j ->> 'rev')::bigint <> rev then
    raise exception 'after adding, open answered %', j;
  end if;
  j := public.costs_open(tok_a, key_ana, rev);
  if (j ->> 'unchanged') is distinct from 'true' or j ? 'entries' then raise exception 'unchanged answered %', j; end if;

  -- 7. Refusals. None may write anything.
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || jsonb_build_object('client_id', 'ana:2',
    'shares', jsonb_build_object(p_ana::text, 1000, p_tom::text, 500))), 'bad_shares', 'shares that do not add up');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || jsonb_build_object('client_id', 'ana:2',
    'shares', jsonb_build_object(p_ana::text, 2500, p_tom::text, -500))), 'bad_shares', 'a negative share');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || jsonb_build_object('client_id', 'ana:2',
    'shares', jsonb_build_object(p_ana::text, 1000.5, p_tom::text, 999.5))), 'bad_shares', 'half cents');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, (taxi - 'shares'::text) || '{"client_id":"ana:2"}'::jsonb), 'bad_shares', 'no shares');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","amount_cents":0}'), 'bad_amount', 'amount 0');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","amount_cents":-5}'), 'bad_amount', 'a negative amount');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","amount_cents":10.5}'), 'bad_amount', 'half a cent');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","amount_cents":"2000"}'), 'bad_amount', 'an amount as text');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","amount_cents":10000001}'), 'bad_amount', 'an amount over the cap');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || jsonb_build_object('client_id', 'ana:2', 'description', repeat('x', 81))),
                  'bad_description', 'an over-long description');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana 2"}'), 'bad_client_id', 'a client id with a space');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","category":"drinks"}'), 'bad_category', 'an unknown category');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","about":"junk"}'), 'bad_about', 'a bad about');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","spent_on":"2026-02-31"}'), 'bad_date', 'a day that does not exist');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:2","currency":"eur"}'), 'bad_currency', 'a bad currency');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, '[]'::jsonb), 'bad_entry', 'an array as a cost');
  -- A member of ledger B cannot be used in ledger A: not as payer, not in the split.
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || jsonb_build_object('client_id', 'ana:2', 'paid_by', p_b_me)),
                  'bad_person', 'a payer of another ledger');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || jsonb_build_object('client_id', 'ana:2',
    'shares', jsonb_build_object(p_ana::text, 1000, p_b_bo::text, 1000))), 'bad_person', 'a share for a person of another ledger');
  -- No key, a wrong key, and ledger B's key next to ledger A's token: no person, so no write.
  perform t79.err(public.costs_put_entry(tok_a, null, taxi || '{"client_id":"ana:2"}'), 'join_first', 'writing with no key');
  perform t79.err(public.costs_put_entry(tok_a, repeat('0', 64), taxi || '{"client_id":"ana:2"}'), 'join_first', 'writing with a wrong key');
  perform t79.err(public.costs_put_entry(tok_a, key_bo, taxi || '{"client_id":"ana:2"}'), 'join_first', 'ledger B''s key on ledger A');
  perform t79.err(public.costs_put_entry(tok_b, key_ana, taxi || '{"client_id":"ana:2"}'), 'join_first', 'ledger A''s key on ledger B');
  perform t79.act('none', '', '');
  if (select count(*) from public.cost_ledger_entries where ledger_id = led_a) <> 2
     or (select count(*) from public.cost_ledger_entries where ledger_id = led_b) <> 1 then
    raise exception 'a refused write left a row behind';
  end if;
  -- Refused writes count against the 30 an hour too; start the next steps from zero.
  delete from public.cost_ledger_attempts;

  -- 8. Ledger B's client id sent through ledger A's link lands in A and leaves B alone.
  perform t79.act('anon', '', '203.0.113.2');
  perform t79.ok(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"b:1","amount_cents":2000}'), 'B''s client id in A');
  perform t79.ok(public.costs_delete_entry(tok_a, key_ana, 'b:1'), 'deleting it again');
  perform t79.act('none', '', '');
  if (select amount_cents from public.cost_ledger_entries where ledger_id = led_b and client_id = 'b:1') <> 1000
     or (select count(*) from public.cost_ledger_entries where ledger_id = led_b) <> 1 then
    raise exception 'ledger A''s link changed ledger B';
  end if;

  -- 9. Only its writer changes a cost.
  perform t79.act('anon', '', '203.0.113.4');
  perform t79.err(public.costs_put_entry(tok_a, key_tom, taxi || '{"description":"Mine now"}'::jsonb), 'not_yours', 'Tom editing Ana''s cost');
  perform t79.err(public.costs_delete_entry(tok_a, key_tom, 'ana:1'), 'not_yours', 'Tom deleting Ana''s cost');
  perform t79.err(public.costs_delete_entry(tok_a, key_tom, 'abcd1234:1'), 'not_yours', 'Tom deleting the owner''s cost');
  perform t79.act('anon', '', '203.0.113.2');
  j := public.costs_put_entry(tok_a, key_ana, taxi || jsonb_build_object('amount_cents', 2400,
         'shares', jsonb_build_object(p_ana::text, 1200, p_tom::text, 1200)));
  perform t79.ok(j, 'Ana editing her own cost');
  if (j -> 'entry' ->> 'amount_cents')::int <> 2400 then raise exception 'the edit answered %', j; end if;
  perform t79.ok(public.costs_delete_entry(tok_a, key_ana, 'never-there'), 'deleting a cost that is not there');

  -- 10. "Paid": one of the two people, and only its maker takes it back.
  j := public.costs_put_settlement(tok_a, key_ana, jsonb_build_object('client_id', 'sa:1', 'from_person', p_tom, 'to_person', p_ana, 'amount_cents', 700));
  perform t79.ok(j, 'Ana marks Tom to Ana paid');
  j := public.costs_put_settlement(tok_a, key_ana, jsonb_build_object('client_id', 'sa:1', 'from_person', p_tom, 'to_person', p_ana, 'amount_cents', 700));
  if (j ->> 'already') is distinct from 'true' then raise exception 'the same mark twice answered %', j; end if;
  perform t79.err(public.costs_put_settlement(tok_a, key_ana, jsonb_build_object('client_id', 'sa:2', 'from_person', p_me, 'to_person', p_tom, 'amount_cents', 700)),
                  'not_yours', 'marking a transfer between two others');
  perform t79.err(public.costs_put_settlement(tok_a, key_ana, jsonb_build_object('client_id', 'sa:2', 'from_person', p_b_bo, 'to_person', p_ana, 'amount_cents', 700)),
                  'bad_person', 'a transfer from a person of another ledger');
  perform t79.err(public.costs_put_settlement(tok_a, key_ana, jsonb_build_object('client_id', 'sa:2', 'from_person', p_ana, 'to_person', p_ana, 'amount_cents', 700)),
                  'bad_person', 'a transfer to oneself');
  perform t79.err(public.costs_put_settlement(tok_a, key_ana, jsonb_build_object('client_id', 'sa:2', 'from_person', p_tom, 'to_person', p_ana, 'amount_cents', 0)),
                  'bad_amount', 'a transfer of 0');
  perform t79.act('anon', '', '203.0.113.4');
  perform t79.err(public.costs_delete_settlement(tok_a, key_tom, 'sa:1'), 'not_yours', 'Tom taking back Ana''s mark');
  perform t79.act('none', '', '');
  if (select count(*) from public.cost_ledger_settlements where ledger_id = led_a) <> 2 then
    raise exception 'the settlements of A are not 2';
  end if;

  -- 11. Lock: reading goes on, writing stops. And a stranger is no owner.
  perform t79.act('authenticated', u1, '198.51.100.1');
  perform t79.ok(public.costs_set_locked(led_a, true), 'lock');
  perform t79.err(public.costs_member_put_entry(led_a, taxi || jsonb_build_object('client_id', 'own:1', 'paid_by', p_me)), 'locked', 'the owner writing to a locked ledger');
  perform t79.act('anon', '', '203.0.113.2');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:3"}'), 'locked', 'writing to a locked ledger');
  perform t79.err(public.costs_delete_entry(tok_a, key_ana, 'ana:1'), 'locked', 'deleting from a locked ledger');
  perform t79.err(public.costs_delete_settlement(tok_a, key_ana, 'sa:1'), 'locked', 'taking a mark back on a locked ledger');
  perform t79.err(public.costs_join(tok_a, 'Late'), 'locked', 'joining a locked ledger');
  j := public.costs_open(tok_a, key_ana);
  if (j -> 'ledger' ->> 'locked') <> 'true' or jsonb_array_length(j -> 'entries') <> 2 then raise exception 'a locked ledger reads %', j; end if;
  perform t79.act('authenticated', u1, '198.51.100.1');
  perform t79.ok(public.costs_set_locked(led_a, false), 'unlock');

  perform t79.act('authenticated', u2, '198.51.100.2');
  if public.costs_member_open(led_a) <> gone or public.costs_member_open(gen_random_uuid()) <> gone
     or public.costs_member_put_entry(led_a, taxi) <> gone or public.costs_member_delete_entry(led_a, 'ana:1') <> gone
     or public.costs_member_put_settlement(led_a, '{}'::jsonb) <> gone
     or public.costs_member_delete_settlement(led_a, 'sa:1') <> gone then
    raise exception 'a stranger''s member call did not answer %', gone;
  end if;
  foreach fn in array array[
    format('select public.costs_set_locked(%L, true)', led_a),
    format('select public.costs_create_link(%L, null)', led_a),
    format('select public.costs_list_links(%L)', led_a),
    format('select public.costs_revoke_link(%L, null)', led_a),
    format('select public.costs_rotate_link(%L, %L)', led_a, link_a),
    format('select public.costs_rename_ledger(%L, ''Mine now'')', led_a),
    format('select public.costs_person_admin(%L, ''reset'', %L, null)', led_a, p_ana),
    format('select public.costs_delete_ledger(%L)', led_a)
  ] loop
    begin
      execute fn;
      raise exception 'a stranger ran: %', fn;
    exception when insufficient_privilege then null; end;
  end loop;
  j := public.costs_my_ledgers();
  if jsonb_array_length(j) <> 1 or (j -> 0 ->> 'id')::uuid <> led_b then raise exception 'u2 lists %', j; end if;

  -- 12. Caps: 30 people a ledger.
  perform t79.act('authenticated', u1, '198.51.100.1');
  for i in 1..27 loop
    j := public.costs_person_admin(led_a, 'add', null, 'Guest ' || i);
    perform t79.ok(j, 'adding person ' || i);
    p_x := (j ->> 'person')::uuid;
  end loop;
  perform t79.err(public.costs_person_admin(led_a, 'add', null, 'One too many'), 'full', 'a 31st person by the owner');
  perform t79.err(public.costs_person_admin(led_a, 'add', null, 'ANA'), 'name_taken', 'a name twice');
  perform t79.act('anon', '', '203.0.113.5');
  perform t79.err(public.costs_join(tok_a, 'Zed'), 'full', 'a 31st person by a guest');

  -- 13. Rate limits.
  perform t79.act('none', '', '');
  delete from public.cost_ledger_attempts;
  perform t79.act('anon', '', '203.0.113.50');
  for i in 1..20 loop
    if public.costs_open(repeat('1', 64)) <> gone then raise exception 'unknown token % did not answer gone', i; end if;
  end loop;
  perform t79.err(public.costs_open(repeat('1', 64)), 'too_many', 'the 21st unknown token');
  -- Over the limit even the right token answers too_many: a guesser learns nothing.
  perform t79.err(public.costs_open(tok_a), 'too_many', 'the right token from a blocked address');
  perform t79.act('anon', '', '203.0.113.51');
  perform t79.ok(public.costs_open(tok_a), 'the right token from another address');
  for i in 1..10 loop
    perform t79.err(public.costs_join(tok_a, 'Zed'), 'full', 'join ' || i);
  end loop;
  perform t79.err(public.costs_join(tok_a, 'Zed'), 'too_many', 'the 11th join in an hour');
  perform t79.act('anon', '', '203.0.113.2');
  for i in 1..30 loop
    perform t79.ok(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:rl"}'), 'write ' || i);
  end loop;
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:rl"}'), 'too_many', 'the 31st write in an hour');
  perform t79.err(public.costs_delete_entry(tok_a, key_ana, 'ana:rl'), 'too_many', 'a delete over the limit');
  perform t79.act('none', '', '');
  -- Nothing but hashes and ids in the counters: no address in clear.
  if exists (select 1 from public.cost_ledger_attempts where bucket like '%203.0.113%') then
    raise exception 'an address is stored in clear';
  end if;
  delete from public.cost_ledger_attempts;
  select count(*) into n_people from public.cost_ledger_people where ledger_id = led_a;
  select count(*) into n_entries from public.cost_ledger_entries where ledger_id = led_a;

  -- 14. Claim: the guest signs up and keeps the name; nothing doubles.
  perform t79.act('authenticated', u3, '203.0.113.2');
  perform t79.err(public.costs_claim(tok_a, repeat('0', 64)), 'no_person', 'claiming with a wrong key');
  perform t79.err(public.costs_claim(tok_a, key_bo), 'no_person', 'claiming with another ledger''s key');
  j := public.costs_claim(tok_a, key_ana);
  perform t79.ok(j, 'claim');
  if (j ->> 'ledger')::uuid <> led_a or (j ->> 'person')::uuid <> p_ana then raise exception 'claim answered %', j; end if;
  perform t79.err(public.costs_claim(tok_a, key_tom), 'already_member', 'claiming a second name');
  j := public.costs_member_open(led_a);
  perform t79.ok(j, 'member open');
  if (j -> 'ledger' ->> 'id')::uuid <> led_a or (j -> 'me' ->> 'person')::uuid <> p_ana or (j -> 'me' ->> 'owner') <> 'false'
     or j::text like '%"client_ref": "p0"%' then
    raise exception 'member open answered %', j;
  end if;
  perform t79.ok(public.costs_member_put_entry(led_a, taxi || '{"client_id":"u3:1"}'), 'a claimed member adds a cost');
  perform t79.ok(public.costs_member_put_entry(led_a, taxi || jsonb_build_object('amount_cents', 2400, 'description', 'Taxi home',
                 'shares', jsonb_build_object(p_ana::text, 2400))), 'a claimed member edits the cost made as a guest');
  perform t79.ok(public.costs_member_delete_entry(led_a, 'u3:1'), 'a claimed member deletes their cost');
  if public.costs_member_open(led_b) <> gone then raise exception 'a member of A opened B'; end if;
  j := public.costs_my_ledgers();
  if jsonb_array_length(j) <> 1 or (j -> 0 ->> 'id')::uuid <> led_a or (j -> 0 ->> 'owner') <> 'false'
     or j -> 0 -> 'trip_plan_id' <> 'null'::jsonb or j -> 0 -> 'client_ref' <> 'null'::jsonb then
    raise exception 'u3 lists %', j;
  end if;
  j := public.costs_open(tok_a);
  if (j -> 'me' ->> 'person')::uuid <> p_ana then raise exception 'the account is not Ana through the link: %', j; end if;
  -- The old guest key is dead.
  perform t79.act('anon', '', '203.0.113.2');
  perform t79.err(public.costs_put_entry(tok_a, key_ana, taxi || '{"client_id":"ana:9"}'), 'join_first', 'the guest key after the claim');
  perform t79.act('none', '', '');
  if (select count(*) from public.cost_ledger_people where ledger_id = led_a) <> n_people
     or (select count(*) from public.cost_ledger_entries where ledger_id = led_a) <> n_entries
     or (select user_id from public.cost_ledger_people where id = p_ana) <> u3::uuid
     or (select key_hash from public.cost_ledger_people where id = p_ana) is not null then
    raise exception 'the claim doubled or lost something';
  end if;

  -- 15. The owner's hand on the people.
  perform t79.act('authenticated', u1, '198.51.100.1');
  j := public.costs_my_ledgers();
  if jsonb_array_length(j) <> 1 or (j -> 0 ->> 'trip_plan_id')::uuid <> plan_a or (j -> 0 ->> 'client_ref') <> 'trip-a'
     or (j -> 0 ->> 'owner') <> 'true' then
    raise exception 'the owner lists %', j;
  end if;
  perform t79.err(public.costs_person_admin(led_a, 'remove', p_tom), 'in_use', 'removing a person who is in a split');
  perform t79.ok(public.costs_person_admin(led_a, 'remove', p_x), 'removing a person who is in nothing');
  perform t79.err(public.costs_person_admin(led_a, 'reset', p_me), 'is_owner', 'resetting the owner');
  perform t79.err(public.costs_person_admin(led_a, 'remove', p_b_bo), 'no_person', 'a person of another ledger');
  perform t79.err(public.costs_person_admin(led_a, 'explode', p_tom), 'bad_action', 'an unknown action');
  perform t79.ok(public.costs_person_admin(led_a, 'rename', p_tom, 'Thomas'), 'rename');
  perform t79.ok(public.costs_person_admin(led_a, 'deactivate', p_ana), 'deactivate');
  perform t79.act('authenticated', u3, '203.0.113.2');
  perform t79.err(public.costs_member_put_entry(led_a, taxi || '{"client_id":"u3:2"}'), 'inactive', 'a deactivated person writing');
  perform t79.ok(public.costs_member_open(led_a), 'a deactivated person reading');
  perform t79.act('authenticated', u1, '198.51.100.1');
  perform t79.ok(public.costs_person_admin(led_a, 'activate', p_ana), 'activate');
  perform t79.ok(public.costs_person_admin(led_a, 'reset', p_tom), 'reset Tom');
  perform t79.act('anon', '', '203.0.113.4');
  perform t79.err(public.costs_put_entry(tok_a, key_tom, taxi || jsonb_build_object('client_id', 'tom:1', 'paid_by', p_tom)), 'join_first', 'Tom''s key after the reset');
  -- The owner deletes any cost and rewrites none but their own.
  perform t79.act('authenticated', u1, '198.51.100.1');
  perform t79.err(public.costs_member_put_entry(led_a, taxi || '{"description":"Mine now"}'::jsonb), 'not_yours', 'the owner rewriting a guest''s cost');
  perform t79.ok(public.costs_member_delete_entry(led_a, 'ana:rl'), 'the owner deleting a guest''s cost');
  perform t79.ok(public.costs_rename_ledger(led_a, 'Portugal 2026'), 'rename the ledger');

  -- 16. Links: expiry, the cap of 3, and the list shows no secret.
  perform t79.err(public.costs_create_link(led_a, now() - interval '1 minute'), 'bad_expiry', 'a link that ends in the past');
  j := public.costs_create_link(led_a, now() + interval '1 day');
  perform t79.ok(j, 'a link with an end');
  tok_x := j ->> 'token';
  perform t79.act('anon', '', '203.0.113.6');
  perform t79.ok(public.costs_open(tok_x), 'the link before it ends');
  perform t79.act('none', '', '');
  update public.cost_ledger_links set expires_at = now() - interval '1 minute' where id = (j ->> 'id')::uuid;
  perform t79.act('anon', '', '203.0.113.6');
  if public.costs_open(tok_x) <> gone then raise exception 'an expired link still opens'; end if;
  perform t79.act('authenticated', u1, '198.51.100.1');
  perform t79.ok(public.costs_create_link(led_a), 'a second live link');
  perform t79.ok(public.costs_create_link(led_a), 'a third live link');
  perform t79.err(public.costs_create_link(led_a), 'too_many_links', 'a fourth live link');
  j := public.costs_list_links(led_a);
  if jsonb_array_length(j -> 'links') <> 3 or j::text ~ '(token|hash)' then raise exception 'the list of links answered %', j; end if;

  -- 17. Rotate, then revoke: the old token is dead, and the guest keys with it.
  perform t79.err(public.costs_rotate_link(led_a, gen_random_uuid()), 'gone', 'rotating a link that is not there');
  j := public.costs_rotate_link(led_a, link_a);
  perform t79.ok(j, 'rotate');
  tok_new := j ->> 'token';
  if tok_new = tok_a or tok_new !~ '^[0-9a-f]{64}$' then raise exception 'rotate answered %', j; end if;
  perform t79.act('anon', '', '203.0.113.7');
  if public.costs_open(tok_a) <> gone then raise exception 'the rotated token still opens'; end if;
  perform t79.ok(public.costs_open(tok_new), 'the new token');
  j := public.costs_join(tok_new, null, p_tom);
  perform t79.ok(j, 'Tom joins again after the reset');
  key_tom := j ->> 'key';
  perform t79.ok(public.costs_put_entry(tok_new, key_tom, taxi || jsonb_build_object('client_id', 'tom:1', 'paid_by', p_tom)), 'Tom writes with the new link');
  perform t79.act('authenticated', u1, '198.51.100.1');
  j := public.costs_revoke_link(led_a);
  if (j ->> 'revoked')::int <> 3 then raise exception 'revoke answered %', j; end if;
  perform t79.act('anon', '', '203.0.113.7');
  if public.costs_open(tok_new) <> gone or public.costs_open(tok_new, key_tom) <> gone
     or public.costs_put_entry(tok_new, key_tom, taxi || jsonb_build_object('client_id', 'tom:2', 'paid_by', p_tom)) <> gone
     or public.costs_delete_entry(tok_new, key_tom, 'tom:1') <> gone
     or public.costs_join(tok_new, 'Back again') <> gone then
    raise exception 'a revoked token is not dead';
  end if;
  -- Whoever claimed with an account stays in.
  perform t79.act('authenticated', u3, '203.0.113.2');
  perform t79.ok(public.costs_member_open(led_a), 'a claimed member after the revoke');
  if public.costs_claim(tok_new, key_tom) <> gone then raise exception 'a claim through a revoked token'; end if;

  -- 18. Deleting a ledger takes its rows and nothing else.
  perform t79.act('authenticated', u2, '198.51.100.2');
  perform t79.ok(public.costs_delete_ledger(led_b), 'delete B');
  perform t79.act('none', '', '');
  if exists (select 1 from public.cost_ledger_people where ledger_id = led_b)
     or exists (select 1 from public.cost_ledger_entries where ledger_id = led_b)
     or exists (select 1 from public.cost_ledger_links where ledger_id = led_b)
     or not exists (select 1 from public.cost_ledger_entries where ledger_id = led_a) then
    raise exception 'deleting B left rows or took A''s';
  end if;
  perform t79.act('anon', '', '203.0.113.8');
  if public.costs_open(tok_b) <> gone then raise exception 'a deleted ledger still opens'; end if;

  -- 19. The group ledger: `about` is checked, and a second insert of one
  -- client id is a unique violation (23505), which the app reads as "already there".
  perform t79.act('none', '', '');
  insert into public.group_trip_expenses (group_id, paid_by, amount_cents, split_among, client_id, about)
  values ('99999999-9999-4999-8999-999999999999', u1::uuid, 500, array[u1::uuid], 'g:2', 'travel');
  begin
    insert into public.group_trip_expenses (group_id, paid_by, amount_cents, split_among, client_id, about)
    values ('99999999-9999-4999-8999-999999999999', u1::uuid, 500, array[u1::uuid], 'g:3', 'junk');
    raise exception 'a bad about went into the group ledger';
  exception when check_violation then null; end;
  begin
    insert into public.group_trip_expenses (group_id, paid_by, amount_cents, split_among, client_id)
    values ('99999999-9999-4999-8999-999999999999', u1::uuid, 500, array[u1::uuid], 'g:2');
    raise exception 'one client id went in twice';
  exception when unique_violation then null; end;
  -- A member (role authenticated) can run the about check their insert needs.
  perform t79.act('authenticated', u1, '198.51.100.1');
  if not public.cost_about_ok('leg:lisbon-porto') then raise exception 'authenticated cannot use the about check'; end if;

  perform t79.act('none', '', '');
  raise notice 'T079 scenario passed';
end $$;

-- down: nothing of 079 is left, and the group costs are as 077 left them.
\i supabase/migrations/079_cost_ledgers_down.sql
do $$
begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
              where n.nspname = 'public' and c.relname like 'cost%')
     or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname like 'cost%')
     or exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                 where n.nspname = 'public' and t.typname like '%cost\_ledger%')
     or exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'group_trip_expenses' and column_name = 'about')
     or exists (select 1 from pg_constraint where conname = 'group_trip_expenses_about_check') then
    raise exception 'the down file left something behind';
  end if;
  if not has_column_privilege('authenticated', 'public.group_trip_expenses', 'shares', 'UPDATE')
     or has_column_privilege('authenticated', 'public.group_trip_expenses', 'paid_by', 'UPDATE') then
    raise exception 'the down file changed 077''s column grant';
  end if;
  if (select count(*) from public.group_trip_expenses where description = 'Lunch' and amount_cents = 1200 and client_id = 'g:1') <> 1 then
    raise exception 'the down file touched a group cost';
  end if;
end $$;
select 'down ok, group costs kept: ' || count(*) from public.group_trip_expenses;

-- down twice is safe, and 079 goes on again after a down.
\i supabase/migrations/079_cost_ledgers_down.sql
\i supabase/migrations/079_cost_ledgers.sql
\i supabase/migrations/079_cost_ledgers_down.sql
select 'T079 all passed' as result;
