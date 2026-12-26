-- 094_export_circles.sql
--
-- *** APPLIED ON THE LIVE PROJECT 2026-12-25, after 095 (docs/owner/supabase-migrations.md). ***
-- "Download my data" holds the circles (ROADMAP C9 and K1, GDPR Art. 15 and 20).
--
-- export_user_data() has been at schema 4 since 069. The circles came later
-- (078 to 087), so the file says nothing of them. This is schema 5: every key
-- of schema 4, three new ones, and nothing left of who the other members are.
-- It does not make the file complete: price_alerts and price_alert_consent
-- (073) are still not in it.
--
--   circles
--     owned         the circles the caller owns, with what the owner sets
--     memberships   the caller's own row in every circle they own or are in:
--                   invited or joined, home airport, reply, way and start town
--     covers        the photo or place the caller chose for a circle (085)
--     proposals     places the caller proposed
--     votes         the caller's votes
--     dates         when the caller can travel
--     budgets       the caller's private limit (080)
--     styleOks      the caller's yes to a circle's travel style (086)
--     notes         the caller's step notes (086)
--     messages      what the caller wrote in the chat, photo paths included (087)
--     hearts        the hearts the caller gave (087)
--     seats         circle seats the caller added, and the seat they took (083)
--     purse         costs and payments the caller entered in a circle's purse
--                   (084), with their own share
--   groupSeats      the same for the seats of a group trip (083's other table)
--   linkCosts       costs shared by link (079): the caller's ledgers and the
--                   lines, payments and links they made. Empty where 079 is not
--                   applied (it is not live today).
--
-- NOBODY ELSE IN THE FILE. Each row below is the caller's own, and each column
-- is named one by one, so a column a later migration adds never slips in.
-- Where the caller's row points at another member, that part is left out:
--   - the name of a circle the caller is only a member of (its owner typed it)
--   - who invited them, who else shares a cost, who paid a cost if not they
--   - which proposal a vote is for and which message a heart is on, unless it
--     is the caller's own (a vote or heart on another's keeps the circle, the
--     value and the time)
--   - the name on a seat the caller added for somebody, and who took it
--   - a circle's cover when another member chose it
-- The invite link of a circle is left out too: it is a working key, and the
-- file may lie in a downloads folder.
--
-- WHAT LEAVES THE KEYS OF SCHEMA 4 (the owner's yes, 2026-12-25). They held the
-- account ids and amounts of other members, and friends inside saved trips:
--   groupTrips.expenses       shares (077, a list of account ids with amounts)
--                             becomes my_share_cents. The total stays, with
--                             paid_by_me and added_by_me. The text of a cost
--                             somebody else typed goes.
--   groupTrips.settlements    gets paid_by_me and paid_to_me.
--   dayPlans, accountThings   in a saved trip a linked friend becomes
--                             {"linkedMember": true}. Their share of a cost,
--                             their payments to each other, their notes and
--                             the photos they added go.
--   everywhere                the id of another account that is still found
--                             becomes "another-member".
-- What stays on purpose: the handle of a friend and of a co-planner in friends
-- and coplanners (no id, and the list says nothing without it), the title of a
-- public guide the caller reported (reportsFiled.planLabel), and a name or
-- text the caller typed. A cost for two people still shows what the other owes:
-- the total less the own share.
--
-- HOW. As 069 did with schema 3: the function of today is kept under the name
-- export_user_data_v4, which no client may call, and the new one works on its
-- answer. No parameter: auth.uid() only. A table that is not there gives [].
--
-- UNDOING. Undo 094 before 069. PASTING 069 AGAIN after this file puts schema 4
-- back, and with it the ids and amounts of other members: paste 094 again.
--
-- ORDER. Needs 069 and, where 078 is there, 080 to 087 (all live). ON THE LIVE
-- PROJECT 095 GOES FIRST: it repairs the function this one builds on. Independent
-- of 079, 088, 089, 092 and 093. The app needs no change: it takes schema 4 and
-- up as it comes.
-- Pasting twice is safe. Look for "circle export self-check passed".
-- Never `db push` against the live project.
-- Test: continent-app/scripts/admin/test_privacy_gdpr.mjs, parts 7 to 9.
-- Down: 094_export_circles_down.sql.

begin;

do $$
begin
  if to_regprocedure('public.export_user_data_v3()') is null or to_regprocedure('public.export_user_data()') is null then
    raise exception 'Apply 069_privacy_gdpr.sql before 094_export_circles.sql';
  end if;
  -- Keep schema 4 under its own name once. A second paste finds it there.
  if to_regprocedure('public.export_user_data_v4()') is null then
    alter function public.export_user_data() rename to export_user_data_v4;
  end if;
end $$;

revoke all on function public.export_user_data_v4() from public, anon, authenticated;

-- ------------------------------------------------------------------- helpers
-- Saved trips are what a phone wrote, in any shape an old app version had. So
-- each helper looks at the type before it reads: a download must never fail on
-- odd data. A field that should hold people, costs, notes or photos and is no
-- list is left out, because nobody can tell who is in it. Ids are compared in
-- lower case, as Supabase writes them.

-- The caller's part of a cost. Without shares (a row of 058) it is the equal
-- split of the app (together/settle.js splitCents): the odd cents go one each
-- to the first ids, sorted as text.
create or replace function public.privacy_own_share(p_shares jsonb, p_among uuid[], p_cents integer, p_uid uuid)
returns bigint
language sql
immutable
set search_path = ''
as $fn$
  select case
    when jsonb_typeof(p_shares) = 'object' then
      case when (p_shares ->> p_uid::text) ~ '^[0-9]{1,12}(\.0+)?$' then (p_shares ->> p_uid::text)::numeric::bigint else 0 end
    else coalesce((
      select p_cents / s.n + case when s.place <= p_cents % s.n then 1 else 0 end
        from (select d.id, row_number() over (order by d.id::text collate "C") as place, count(*) over () as n
                from (select distinct u.id from unnest(p_among) as u(id) where u.id is not null) d) s
       where s.id = p_uid), 0)
  end;
$fn$;

-- A friend linked to an account becomes a mark in the same place. A name the
-- caller typed without a link is the caller's own text.
create or replace function public.privacy_trip_people(p_people jsonb, p_uid uuid)
returns jsonb
language sql
immutable
set search_path = ''
as $fn$
  select case when jsonb_typeof(p_people) is distinct from 'array' then p_people else (
    select coalesce(jsonb_agg(
             case when jsonb_typeof(x.v) = 'object' and lower(coalesce(x.v ->> 'userId', '')) not in ('', p_uid::text)
                  then '{"linkedMember": true}'::jsonb else x.v end order by x.n), '[]'::jsonb)
      from jsonb_array_elements(case when jsonb_typeof(p_people) = 'array' then p_people else '[]'::jsonb end) with ordinality as x(v, n))
  end;
$fn$;

-- One cost of a saved trip (lib/spend/model.js and lib/costs/ledger.js). People
-- in it are 'me', a place in the crew ('p0') or an account id.
create or replace function public.privacy_trip_cost(p_cost jsonb, p_uid uuid)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_me     text[] := array['me', p_uid::text];
  v_by     text   := lower(coalesce(p_cost ->> 'by', ''));
  v_split  jsonb;
  v_mine   text;
  v_people integer;
  v_out    jsonb;
begin
  if jsonb_typeof(p_cost) is distinct from 'object' then
    return p_cost;
  end if;
  v_split := case when jsonb_typeof(p_cost -> 'split') = 'object' and p_cost -> 'split' <> '{}'::jsonb then p_cost -> 'split'
                  when jsonb_typeof(p_cost -> 'shares') = 'object' and p_cost -> 'shares' <> '{}'::jsonb then p_cost -> 'shares' end;

  if v_by <> '' and not (v_by = any (v_me)) then
    -- Somebody else's row: only what is named here, so no text of theirs slips in.
    select coalesce(jsonb_object_agg(f.name, f.val), '{}'::jsonb) into v_out
      from jsonb_each(p_cost) as f(name, val)
     where f.name in ('id', 'v', 'amount', 'currency', 'rate', 'cents', 'date', 'cat', 'src', 'priv', 'photoId', 'mirror', 'mineCents');
    v_out := v_out || jsonb_build_object('addedByAnotherMember', true);
  else
    v_out := p_cost - array['split', 'shares', 'payer', 'paidBy', 'sharers', 'by'];
    -- A copy of a shared row that does not say who typed it: it may be another's text.
    if v_by = '' and p_cost -> 'mirror' = 'true'::jsonb then
      v_out := v_out - array['desc', 'about'];
    end if;
  end if;

  v_mine := case when v_split is null then p_cost ->> 'mineCents'
                 else coalesce(v_split ->> 'me', v_split ->> p_uid::text, v_split ->> upper(p_uid::text), '0') end;
  if v_mine ~ '^[0-9]{1,12}(\.[0-9]{1,9})?$' then
    v_out := v_out || jsonb_build_object('myShareCents', round(v_mine::numeric));
  end if;
  -- An old row never said who paid (its paidBy is 0 for "not said"): no guess.
  if coalesce(p_cost ->> 'payer', '') <> '' then
    v_out := v_out || jsonb_build_object('paidByMe', lower(p_cost ->> 'payer') = any (v_me));
  end if;
  if v_split is not null then
    select count(*) into v_people from jsonb_each_text(v_split) as f(name, val) where f.val ~ '[1-9]';
  elsif jsonb_typeof(p_cost -> 'sharers') = 'array' then
    v_people := nullif(jsonb_array_length(p_cost -> 'sharers'), 0);
  end if;
  if v_people is not null then
    v_out := v_out || jsonb_build_object('sharedByPeople', v_people);
  end if;
  return v_out;
end;
$fn$;

-- The extras of a saved trip (planner/dayPlanStore.js).
create or replace function public.privacy_trip_extras(p_extras jsonb, p_uid uuid)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_me   text[] := array['me', p_uid::text];
  v_out  jsonb  := p_extras;
  v_part jsonb;
  v_list jsonb;
  v_name text;
begin
  if jsonb_typeof(p_extras) is distinct from 'object' then
    return p_extras;
  end if;

  foreach v_name in array array['people', 'expenses', 'noteRows'] loop
    if jsonb_typeof(p_extras -> v_name) not in ('array', 'null') then
      v_out := v_out - v_name;
    end if;
  end loop;
  foreach v_name in array array['memory', 'kas'] loop
    if jsonb_typeof(p_extras -> v_name) not in ('object', 'null') then
      v_out := v_out - v_name;
    end if;
  end loop;

  if jsonb_typeof(p_extras -> 'people') = 'array' then
    v_out := v_out || jsonb_build_object('people', public.privacy_trip_people(p_extras -> 'people', p_uid));
  end if;

  -- Who came on a trip that is over: `companions` is the old name of `crew`.
  v_part := p_extras -> 'memory';
  if jsonb_typeof(v_part) = 'object' then
    foreach v_name in array array['crew', 'companions'] loop
      if jsonb_typeof(v_part -> v_name) = 'array' then
        v_part := v_part || jsonb_build_object(v_name, public.privacy_trip_people(v_part -> v_name, p_uid));
      end if;
    end loop;
    -- A photo says who added it, as a note does (planner/trip/TripPhotos.jsx).
    -- Without a name on it, it is the caller's own.
    if jsonb_typeof(v_part -> 'photos') = 'array' then
      select coalesce(jsonb_agg(x.v order by x.n), '[]'::jsonb)
        into v_list
        from jsonb_array_elements(v_part -> 'photos') with ordinality as x(v, n)
       where jsonb_typeof(x.v) is distinct from 'object' or lower(coalesce(x.v ->> 'by', '')) = any (v_me || ''::text);
      v_part := v_part || jsonb_build_object('photos', v_list);
    end if;
    foreach v_name in array array['crew', 'companions', 'photos'] loop
      if jsonb_typeof(v_part -> v_name) not in ('array', 'null') then
        v_part := v_part - v_name;
      end if;
    end loop;
    v_out := v_out || jsonb_build_object('memory', v_part);
  end if;

  if jsonb_typeof(p_extras -> 'expenses') = 'array' then
    select coalesce(jsonb_agg(public.privacy_trip_cost(x.v, p_uid) order by x.n), '[]'::jsonb)
      into v_list from jsonb_array_elements(p_extras -> 'expenses') with ordinality as x(v, n);
    v_out := v_out || jsonb_build_object('expenses', v_list);
  end if;

  -- The purse on the phone: only the caller's own payments, and when they sent a
  -- reminder but not to whom.
  v_part := p_extras -> 'kas';
  if jsonb_typeof(v_part) = 'object' then
    v_part := v_part - array['settled', 'nudged', 'remind', 'moved'];
    if jsonb_typeof(p_extras #> '{kas,settled}') = 'array' then
      select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'id', x.v -> 'id', 'cents', x.v -> 'cents', 'at', x.v -> 'at',
               'paidByMe', coalesce(lower(x.v ->> 'from') = any (v_me), false),
               'paidToMe', coalesce(lower(x.v ->> 'to') = any (v_me), false))) order by x.n), '[]'::jsonb)
        into v_list
        from jsonb_array_elements(p_extras #> '{kas,settled}') with ordinality as x(v, n)
       where jsonb_typeof(x.v) = 'object' and (lower(x.v ->> 'from') = any (v_me) or lower(x.v ->> 'to') = any (v_me));
      v_part := v_part || jsonb_build_object('settled', v_list);
    end if;
    select coalesce(jsonb_agg(f.val order by f.val), '[]'::jsonb)
      into v_list
      from (select e.val from jsonb_each(case when jsonb_typeof(p_extras #> '{kas,nudged}') = 'object' then p_extras #> '{kas,nudged}' else '{}'::jsonb end) as e(name, val)
            union all
            select e.val from jsonb_each(case when jsonb_typeof(p_extras #> '{kas,remind}') = 'object' then p_extras #> '{kas,remind}' else '{}'::jsonb end) as e(name, val)) f
     where jsonb_typeof(f.val) = 'number';
    v_part := v_part || jsonb_build_object('remindersSentAt', v_list);
    if jsonb_typeof(p_extras #> '{kas,moved}') = 'object' then
      v_part := v_part || jsonb_build_object('moved', (p_extras #> '{kas,moved}') - 'map');
    end if;
    v_out := v_out || jsonb_build_object('kas', v_part);
  end if;

  -- A note without a writer is the caller's own: the app reads it as "you".
  if jsonb_typeof(p_extras -> 'noteRows') = 'array' then
    select coalesce(jsonb_agg(x.v order by x.n), '[]'::jsonb)
      into v_list
      from jsonb_array_elements(p_extras -> 'noteRows') with ordinality as x(v, n)
     where jsonb_typeof(x.v) is distinct from 'object' or lower(coalesce(x.v ->> 'by', '')) = any (v_me || ''::text);
    v_out := v_out || jsonb_build_object('noteRows', v_list);
  end if;

  return v_out;
end;
$fn$;

-- A trip that moved to the account (065) carries the same extras as text that
-- holds JSON. Text that cannot be read is left out: nobody can tell who is in it.
create or replace function public.privacy_account_thing(p_thing jsonb, p_uid uuid)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $fn$
declare
  v_path text[] := array['body', 'keys', 'carta.tripextras.tripdraft'];
begin
  -- JSON null as well: read as text it is SQL NULL, and jsonb_set would then
  -- make the whole trip NULL.
  if (p_thing ->> 'kind') is distinct from 'trip' or coalesce(p_thing #> v_path, 'null'::jsonb) = 'null'::jsonb then
    return p_thing;
  end if;
  if jsonb_typeof(p_thing #> v_path) = 'object' then
    return jsonb_set(p_thing, v_path, public.privacy_trip_extras(p_thing #> v_path, p_uid));
  end if;
  begin
    return jsonb_set(p_thing, v_path, to_jsonb(public.privacy_trip_extras((p_thing #>> v_path)::jsonb, p_uid)::text));
  exception when others then
    return p_thing #- v_path;
  end;
end;
$fn$;

-- The net under all of it: the id of any other account that exists, wherever it
-- still stands in the answer, also in a place a later app version adds. The text
-- is cut at every id once and joined again: one replace per id would read the
-- whole file hundreds of times for somebody with many of them.
create or replace function public.privacy_drop_ids(p_answer jsonb, p_uid uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $fn$
declare
  v_text text := p_answer::text;
  v_id   text := '[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}';
begin
  -- Piece n is followed by id n; the last piece has none.
  select string_agg(p.piece || coalesce(case when u.id is null or u.id = p_uid then f.id else 'another-member' end, ''), '' order by p.n)
    into v_text
    from regexp_split_to_table(v_text, v_id) with ordinality as p(piece, n)
    left join (select m.hit[1] as id, m.n from regexp_matches(v_text, v_id, 'g') with ordinality as m(hit, n)) f on f.n = p.n
    left join auth.users u on u.id = f.id::uuid;
  return v_text::jsonb;
end;
$fn$;

revoke all on function public.privacy_own_share(jsonb, uuid[], integer, uuid) from public, anon, authenticated, service_role;
revoke all on function public.privacy_trip_people(jsonb, uuid)   from public, anon, authenticated, service_role;
revoke all on function public.privacy_trip_cost(jsonb, uuid)     from public, anon, authenticated, service_role;
revoke all on function public.privacy_trip_extras(jsonb, uuid)   from public, anon, authenticated, service_role;
revoke all on function public.privacy_account_thing(jsonb, uuid) from public, anon, authenticated, service_role;
revoke all on function public.privacy_drop_ids(jsonb, uuid)      from public, anon, authenticated, service_role;

create or replace function public.export_user_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_uid   uuid := auth.uid();
  v_base  jsonb;
  -- Every list is always there, so an empty one reads as "none", not "forgotten".
  c       jsonb := jsonb_build_object(
    'owned', '[]'::jsonb, 'memberships', '[]'::jsonb, 'covers', '[]'::jsonb, 'proposals', '[]'::jsonb,
    'votes', '[]'::jsonb, 'dates', '[]'::jsonb, 'budgets', '[]'::jsonb, 'styleOks', '[]'::jsonb,
    'notes', '[]'::jsonb, 'messages', '[]'::jsonb, 'hearts', '[]'::jsonb, 'seats', '[]'::jsonb,
    'purse', jsonb_build_object('costs', '[]'::jsonb, 'payments', '[]'::jsonb));
  g_seats jsonb := '[]'::jsonb;
  l       jsonb := jsonb_build_object('ledgers', '[]'::jsonb, 'costs', '[]'::jsonb, 'payments', '[]'::jsonb, 'links', '[]'::jsonb);
  rows_1  jsonb;
  rows_2  jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('error', 'not_signed_in');
  end if;

  v_base := public.export_user_data_v4();
  if v_base ? 'error' then
    return v_base;
  end if;

  -- plpgsql plans a statement when it first runs, so a branch that is not
  -- taken may name a table that is not there.

  -- Friends inside saved trips, and the others in shared costs: see the header.
  select coalesce(jsonb_agg(case when jsonb_typeof(x.v #> '{payload,extras}') = 'object'
                                 then jsonb_set(x.v, '{payload,extras}', public.privacy_trip_extras(x.v #> '{payload,extras}', v_uid))
                                 else x.v end order by x.n), '[]'::jsonb)
    into rows_1 from jsonb_array_elements(coalesce(v_base -> 'dayPlans', '[]'::jsonb)) with ordinality as x(v, n);
  select coalesce(jsonb_agg(public.privacy_account_thing(x.v, v_uid) order by x.n), '[]'::jsonb)
    into rows_2 from jsonb_array_elements(coalesce(v_base -> 'accountThings', '[]'::jsonb)) with ordinality as x(v, n);
  v_base := v_base || jsonb_build_object('dayPlans', rows_1, 'accountThings', rows_2);

  if to_regclass('public.group_trip_expenses') is not null then
    -- From the row as JSON, because the columns of 077 and `about` (079) may not
    -- be there. Built by name, so a column a later migration adds stays out.
    select coalesce(jsonb_agg(
             jsonb_build_object(
               'id', t.j -> 'id', 'group_id', t.j -> 'group_id', 'amount_cents', t.j -> 'amount_cents',
               'currency', t.j -> 'currency', 'amount_orig', t.j -> 'amount_orig', 'rate', t.j -> 'rate',
               'category', t.j -> 'category', 'spent_on', t.j -> 'spent_on',
               'created_at', t.j -> 'created_at', 'updated_at', t.j -> 'updated_at',
               'added_by_me', t.created_by = v_uid, 'paid_by_me', t.paid_by = v_uid,
               'my_share_cents', public.privacy_own_share(t.j -> 'shares', t.split_among, t.amount_cents, v_uid))
             || case when t.created_by = v_uid
                     then jsonb_build_object('description', t.j -> 'description', 'about', t.j -> 'about', 'client_id', t.j -> 'client_id')
                     else '{}'::jsonb end
             order by t.created_at, t.id), '[]'::jsonb)
      into rows_1
      from (select e.id, e.created_by, e.paid_by, e.split_among, e.amount_cents, e.created_at, to_jsonb(e) as j
              from public.group_trip_expenses e where e.created_by = v_uid or e.paid_by = v_uid) t;
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id, 'group_id', s.group_id, 'amount_cents', s.amount_cents, 'created_at', s.created_at,
             'paid_by_me', s.from_user = v_uid, 'paid_to_me', s.to_user = v_uid) order by s.created_at, s.id), '[]'::jsonb)
      into rows_2 from public.group_trip_settlements s where s.from_user = v_uid or s.to_user = v_uid;
    v_base := v_base || jsonb_build_object('groupTrips',
      coalesce(v_base -> 'groupTrips', '{}'::jsonb) || jsonb_build_object('expenses', rows_1, 'settlements', rows_2));
  end if;

  -- 078, with the columns of 080, 081, 085 and 086.
  if to_regclass('public.circles') is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', k.id, 'name', k.name, 'createdAt', k.created_at,
             'replyBy', k.reply_by, 'voteBy', k.vote_by, 'voteEndsAt', k.vote_ends_at,
             'votesClosedAt', k.votes_closed_at, 'tripPlanId', k.trip_plan_id, 'decidedAt', k.decided_at,
             'travelStyle', k.travel_style) order by k.created_at, k.id), '[]'::jsonb)
      into rows_1 from public.circles k where k.owner_id = v_uid;
    select coalesce(jsonb_agg(jsonb_build_object(
             'circleId', k.id, 'place', k.cover_place, 'photo', k.cover_photo) order by k.id), '[]'::jsonb)
      into rows_2 from public.circles k
     where k.cover_by = v_uid and (k.cover_place is not null or k.cover_photo is not null);
    c := c || jsonb_build_object('owned', rows_1, 'covers', rows_2);

    select coalesce(jsonb_agg(jsonb_build_object(
             'circleId', m.circle_id, 'status', m.status, 'homeAirport', m.home_airport,
             'createdAt', m.created_at, 'respondedAt', m.responded_at,
             'reply', m.reply, 'repliedAt', m.replied_at, 'travelWay', m.travel_way,
             'startTown', m.start_town, 'startIso2', m.start_iso2, 'startLat', m.start_lat, 'startLon', m.start_lon)
             order by m.created_at, m.circle_id), '[]'::jsonb)
      into rows_1 from public.circle_members m where m.user_id = v_uid;
    c := c || jsonb_build_object('memberships', rows_1);

    select coalesce(jsonb_agg(jsonb_build_object(
             'id', p.id, 'circleId', p.circle_id, 'placeId', p.destination_id, 'createdAt', p.created_at)
             order by p.created_at, p.id), '[]'::jsonb)
      into rows_1 from public.circle_proposals p where p.created_by = v_uid;
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'circleId', v.circle_id, 'ownProposalId', p.id, 'value', v.value,
             'createdAt', v.created_at, 'updatedAt', v.updated_at)) order by v.created_at), '[]'::jsonb)
      into rows_2
      from public.circle_votes v
      left join public.circle_proposals p on p.id = v.proposal_id and p.created_by = v_uid
     where v.user_id = v_uid;
    c := c || jsonb_build_object('proposals', rows_1, 'votes', rows_2);

    select coalesce(jsonb_agg(jsonb_build_object(
             'circleId', a.circle_id, 'from', a.start_date, 'to', a.end_date, 'createdAt', a.created_at)
             order by a.start_date, a.id), '[]'::jsonb)
      into rows_1 from public.circle_availability a where a.user_id = v_uid;
    c := c || jsonb_build_object('dates', rows_1);
  end if;

  if to_regclass('public.circle_budgets') is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'circleId', b.circle_id, 'maxTrip', b.max_trip, 'updatedAt', b.updated_at) order by b.circle_id), '[]'::jsonb)
      into rows_1 from public.circle_budgets b where b.user_id = v_uid;
    c := c || jsonb_build_object('budgets', rows_1);
  end if;

  if to_regclass('public.circle_style_ok') is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'circleId', s.circle_id, 'styleRev', s.style_rev, 'at', s.at) order by s.at), '[]'::jsonb)
      into rows_1 from public.circle_style_ok s where s.user_id = v_uid;
    c := c || jsonb_build_object('styleOks', rows_1);
  end if;

  if to_regclass('public.circle_notes') is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', n.id, 'circleId', n.circle_id, 'step', n.step, 'body', n.body, 'createdAt', n.created_at)
             order by n.created_at, n.id), '[]'::jsonb)
      into rows_1 from public.circle_notes n where n.author = v_uid;
    c := c || jsonb_build_object('notes', rows_1);
  end if;

  -- By author, not by membership: what somebody wrote stays theirs, and stays
  -- in the chat, after they left the circle.
  if to_regclass('public.circle_messages') is not null then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', m.id, 'circleId', m.circle_id, 'createdAt', m.created_at, 'kind', m.kind,
             'body', m.body, 'photoPath', m.photo_path, 'placeId', m.place_id, 'step', m.step))
             order by m.created_at, m.id), '[]'::jsonb)
      into rows_1 from public.circle_messages m where m.author = v_uid;
    c := c || jsonb_build_object('messages', rows_1);
    if to_regclass('public.circle_reactions') is not null then
      select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
               'circleId', m.circle_id, 'ownMessageId', case when m.author = v_uid then m.id end,
               'kind', r.kind, 'createdAt', r.created_at)) order by r.created_at), '[]'::jsonb)
        into rows_1
        from public.circle_reactions r join public.circle_messages m on m.id = r.message_id
       where r.user_id = v_uid;
      c := c || jsonb_build_object('hearts', rows_1);
    end if;
  end if;

  -- A seat holds the name of somebody without an account. The name goes in
  -- only for the caller's own seat, where it is the caller's.
  if to_regclass('public.circle_seats') is not null then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'circleId', s.circle_id, 'addedByMe', s.created_by = v_uid,
             'createdAt', case when s.created_by = v_uid then s.created_at end,
             'takenByMe', s.claimed_by is not distinct from v_uid,
             'name', case when s.claimed_by = v_uid then s.name end,
             'takenAt', case when s.claimed_by = v_uid then s.claimed_at end))
             order by s.created_at, s.id), '[]'::jsonb)
      into rows_1 from public.circle_seats s where s.created_by = v_uid or s.claimed_by = v_uid;
    c := c || jsonb_build_object('seats', rows_1);
  end if;
  if to_regclass('public.group_trip_seats') is not null then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'groupId', s.group_id, 'addedByMe', s.created_by = v_uid,
             'createdAt', case when s.created_by = v_uid then s.created_at end,
             'takenByMe', s.claimed_by is not distinct from v_uid,
             'name', case when s.claimed_by = v_uid then s.name end,
             'takenAt', case when s.claimed_by = v_uid then s.claimed_at end))
             order by s.created_at, s.id), '[]'::jsonb)
      into g_seats from public.group_trip_seats s where s.created_by = v_uid or s.claimed_by = v_uid;
  end if;

  -- The purse is a group trip with a mark on it (084).
  if exists (select 1 from pg_catalog.pg_attribute a
              where a.attrelid = to_regclass('public.group_trips') and a.attname = 'is_purse' and not a.attisdropped) then
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', e.id, 'circleId', g.circle_id, 'description', e.description, 'amountCents', e.amount_cents,
             'currency', e.currency, 'amountOrig', e.amount_orig, 'rate', e.rate, 'category', e.category,
             'spentOn', e.spent_on, 'createdAt', e.created_at, 'updatedAt', e.updated_at,
             'paidByMe', e.paid_by = v_uid, 'sharedWithMe', v_uid = any (e.split_among),
             'myShareCents', public.privacy_own_share(e.shares, e.split_among, e.amount_cents, v_uid))) order by e.created_at, e.id), '[]'::jsonb)
      into rows_1
      from public.group_trip_expenses e join public.group_trips g on g.id = e.group_id and g.is_purse
     where e.created_by = v_uid;
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id, 'circleId', g.circle_id, 'amountCents', s.amount_cents, 'createdAt', s.created_at,
             'paidByMe', s.from_user = v_uid, 'paidToMe', s.to_user = v_uid) order by s.created_at, s.id), '[]'::jsonb)
      into rows_2
      from public.group_trip_settlements s join public.group_trips g on g.id = s.group_id and g.is_purse
     where s.created_by = v_uid;
    c := c || jsonb_build_object('purse', jsonb_build_object('costs', rows_1, 'payments', rows_2));
  end if;

  -- 079. A person on a ledger is the caller only where the ledger says so
  -- (user_id); the other people on it are left out, names included.
  if to_regclass('public.cost_ledgers') is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', k.id, 'title', k.title, 'tripPlanId', k.trip_plan_id, 'startsOn', k.starts_on, 'endsOn', k.ends_on,
             'lockedAt', k.locked_at, 'createdAt', k.created_at) order by k.created_at, k.id), '[]'::jsonb)
      into rows_1 from public.cost_ledgers k where k.owner_id = v_uid;
    l := l || jsonb_build_object('ledgers', rows_1);
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
             'id', e.id, 'ledgerId', e.ledger_id, 'description', e.description, 'amountCents', e.amount_cents,
             'currency', e.currency, 'amountOrig', e.amount_orig, 'rate', e.rate, 'category', e.category,
             'spentOn', e.spent_on, 'createdAt', e.created_at, 'updatedAt', e.updated_at,
             'paidByMe', e.paid_by = me.id, 'myShareCents', e.shares -> me.id::text)) order by e.created_at, e.id), '[]'::jsonb)
      into rows_1
      from public.cost_ledger_entries e
      join public.cost_ledger_people me on me.id = e.created_by_person and me.user_id = v_uid;
    select coalesce(jsonb_agg(jsonb_build_object(
             'id', s.id, 'ledgerId', s.ledger_id, 'amountCents', s.amount_cents, 'createdAt', s.created_at,
             'paidByMe', s.from_person = me.id, 'paidToMe', s.to_person = me.id) order by s.created_at, s.id), '[]'::jsonb)
      into rows_2
      from public.cost_ledger_settlements s
      join public.cost_ledger_people me on me.id = s.created_by_person and me.user_id = v_uid;
    l := l || jsonb_build_object('costs', rows_1, 'payments', rows_2);
    -- When the caller made a link and shut it. Not its hash, nor who used it.
    select coalesce(jsonb_agg(jsonb_build_object(
             'ledgerId', n.ledger_id, 'createdAt', n.created_at, 'expiresAt', n.expires_at, 'revokedAt', n.revoked_at)
             order by n.created_at, n.id), '[]'::jsonb)
      into rows_1 from public.cost_ledger_links n where n.created_by = v_uid;
    l := l || jsonb_build_object('links', rows_1);
  end if;

  return public.privacy_drop_ids(
    v_base || jsonb_build_object('schema', 5, 'circles', c, 'groupSeats', g_seats, 'linkCosts', l), v_uid);
end;
$fn$;

revoke all on function public.export_user_data() from public, anon;
grant execute on function public.export_user_data() to authenticated, service_role;

-- ---------------------------------------------------------------- self-check
-- It also runs the export once for an account that does not exist, so a column
-- that is not there stops this file and not a traveller's download.
do $$
declare
  v jsonb;
  f text;
begin
  if has_function_privilege('anon', 'public.export_user_data()', 'execute')
     or not has_function_privilege('authenticated', 'public.export_user_data()', 'execute') then
    raise exception 'circle export self-check: a grant is wrong';
  end if;
  -- The older bodies still give the ids of others, and the helpers trust their input.
  foreach f in array array['export_user_data_v3()', 'export_user_data_v4()', 'privacy_own_share(jsonb,uuid[],integer,uuid)',
    'privacy_trip_people(jsonb,uuid)', 'privacy_trip_cost(jsonb,uuid)', 'privacy_trip_extras(jsonb,uuid)',
    'privacy_account_thing(jsonb,uuid)', 'privacy_drop_ids(jsonb,uuid)'] loop
    if has_function_privilege('authenticated', 'public.' || f, 'execute') or has_function_privilege('anon', 'public.' || f, 'execute') then
      raise exception 'circle export self-check: a client can call %', f;
    end if;
  end loop;
  if not exists (select 1 from pg_proc p where p.oid = 'public.export_user_data()'::regprocedure and p.prosecdef
                  and exists (select 1 from unnest(coalesce(p.proconfig, '{}')) s where s like 'search_path=%')) then
    raise exception 'circle export self-check: export_user_data does not pin its search_path';
  end if;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000094c1","role":"authenticated"}', true);
  v := public.export_user_data();
  perform set_config('request.jwt.claims', '', true);
  if (v ->> 'schema') is distinct from '5' or jsonb_typeof(v -> 'circles' -> 'messages') is distinct from 'array'
     or not (v ? 'groupTrips') then
    raise exception 'circle export self-check: the answer is not schema 5: %', left(v::text, 200);
  end if;
  raise notice 'circle export self-check passed (export schema 5)';
end $$;

notify pgrst, 'reload schema';

commit;
