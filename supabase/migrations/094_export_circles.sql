-- 094_export_circles.sql
--
-- *** WRITTEN, NOT APPLIED. THE OWNER APPLIES IT (docs/owner/supabase-migrations.md). ***
-- "Download my data" holds the circles (ROADMAP C9 and K1, GDPR Art. 15 and 20).
--
-- export_user_data() has been at schema 4 since 069. The circles came later
-- (078 to 087), so the file says nothing of them. This is schema 5: every key
-- of schema 4 as it was, and three new ones. It does not make the file
-- complete: price_alerts and price_alert_consent (073) are still not in it.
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
-- HOW. As 069 did with schema 3: the function of today is kept under the name
-- export_user_data_v4, which no client may call, and the new one adds to its
-- answer. No parameter: auth.uid() only. A table that is not there gives [].
--
-- UNDOING. Undo 094 before 069. PASTING 069 AGAIN after this file puts schema 4 back: paste 094 again.
--
-- ORDER. Needs 069 (live). Independent of 079, 088, 089, 092 and 093. The app
-- needs no change: it takes schema 4 and up as it comes.
-- Pasting twice is safe. Look for "circle export self-check passed".
-- Never `db push` against the live project.
-- Test: continent-app/scripts/admin/test_privacy_gdpr.mjs, part 7.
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
             'myShareCents', e.shares -> v_uid::text)) order by e.created_at, e.id), '[]'::jsonb)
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

  return v_base || jsonb_build_object('schema', 5, 'circles', c, 'groupSeats', g_seats, 'linkCosts', l);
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
begin
  if has_function_privilege('authenticated', 'public.export_user_data_v4()', 'execute')
     or has_function_privilege('anon', 'public.export_user_data_v4()', 'execute')
     or has_function_privilege('anon', 'public.export_user_data()', 'execute')
     or not has_function_privilege('authenticated', 'public.export_user_data()', 'execute') then
    raise exception 'circle export self-check: a grant is wrong';
  end if;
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
