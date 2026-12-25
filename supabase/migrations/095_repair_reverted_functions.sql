-- 095_repair_reverted_functions.sql
--
-- *** WRITTEN, NOT APPLIED. THE OWNER APPLIES IT, BEFORE 094 (docs/owner/supabase-migrations.md). ***
-- "Download my data" fails for everybody on the live project (ROADMAP C9, C4; GDPR Art. 15 and 20).
--
-- WHAT IS WRONG THERE, read on 2026-12-25. Four functions run an old body, because two old files
-- were pasted again after newer ones. The bodies are what was read; the order is the likely reason.
--   024 again   export_user_data went from 051's body back to 024's, and 069 then kept that one as
--               export_user_data_v3. It reads content_overrides.note, a column 045 dropped, so every
--               download stops with error 42703. 094 cannot be applied on top: its own check stops it.
--   034 again   admin_set_config and admin_set_feedback_status went back to 034's body, and the
--               admin_set_override with four arguments, dropped by 043, stands beside the right one
--               with seven.
-- Every other function in public has the newest body of this repo (scripts/quality/live_functions.py).
--
-- WHAT THIS DOES
--   1. export_user_data_v3 gets 051's body, word for word. Back in the file, next to what 024 gave:
--      the profile, day plans, share links, co-planners, friends, the pass, AI use, badges, feedback,
--      reports, statements of reasons, account actions, and error codes.
--   2. admin_set_config gets 051's body, word for word. What 034's does not do:
--      - it counts saves of settings apart ('live', 20 a minute), so they and bans do not block each other;
--      - it refuses a notice without a text or an on/off value, where 034 let a missing field through;
--      - it checks the shape of the maintenance notice, which 034 stores unread;
--      - it lets two first saves of one setting wait for each other.
--   3. admin_set_feedback_status gets 051's body, word for word: the same as 034's, counted as 'live'.
--   4. admin_set_override with four arguments goes. It writes the dropped column too, so it can only
--      fail, and it knows no review date. The one with seven, which the app calls, is not touched.
-- Grants and search_path stay as they are. No row and no table is touched, and the app needs no change.
--
-- ORDER. Needs 051 and 069. Works with 094 there or not: export_user_data and export_user_data_v4
-- stay as they are, and both read export_user_data_v3. On the live project: 095 first, then 094.
-- Pasting twice is safe. Look for "repair self-check passed". Never `db push` against the live project.
-- NEVER PASTE AN OLD MIGRATION AGAIN WITHOUT THE LATER ONES: that is how this came about.
-- Test: continent-app/scripts/admin/test_reverted_functions.mjs.
-- Down: 095_repair_reverted_functions_down.sql, which puts nothing back, and says why.

begin;

do $$
begin
  if to_regprocedure('public.export_user_data_v3()') is null then
    raise exception 'Apply 069_privacy_gdpr.sql before 095_repair_reverted_functions.sql';
  end if;
  if coalesce((select position('''live''' in p.prosrc) from pg_catalog.pg_proc p
                where p.oid = to_regprocedure('public.admin_guard(text)')), 0) = 0 then
    raise exception 'admin_guard does not know ''live'': apply 051_moderation_and_admin_decisions.sql first';
  end if;
end $$;

-- ------------------------------------------------- 1. the export, 051's body
create or replace function public.export_user_data_v3()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $fn$
declare
  v_uid       uuid := auth.uid();
  v_out       jsonb;
  v_usage_day jsonb := null;
begin
  if v_uid is null then
    return jsonb_build_object('error', 'not_signed_in');
  end if;

  -- 044's per-day AI ledger, when 044 has been pasted. EXECUTE, so this body
  -- compiles and runs on a project without the table.
  if to_regclass('public.ai_usage_days') is not null then
    execute $q$
      select coalesce(jsonb_agg(jsonb_build_object('day', d.day, 'kind', d.kind, 'n', d.n)
                                order by d.day, d.kind), '[]'::jsonb)
        from public.ai_usage_days d
       where d.user_id = $1
    $q$ into v_usage_day using v_uid;
  end if;

  v_out := jsonb_build_object(
    'schema',     3,
    'exportedAt', now(),
    'userId',     v_uid,

    'profile', (
      select jsonb_build_object(
        'handle',      p.handle,
        'displayName', p.display_name,
        'avatarEmoji', p.avatar_emoji,
        'createdAt',   p.created_at,
        'updatedAt',   p.updated_at)
      from public.profiles p
      where p.user_id = v_uid
    ),

    'tripPlans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',          p.id,
        'label',       p.label,
        'visibility',  p.visibility,
        'publishedAt', p.published_at,
        'createdAt',   p.created_at,
        'updatedAt',   p.updated_at
      ) order by p.created_at)
      from public.trip_plans p
      where p.user_id = v_uid
    ), '[]'::jsonb),

    'tripPlanStops', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',             s.id,
        'tripPlanId',     s.trip_plan_id,
        'position',       s.position,
        'destinationId',  s.destination_id,
        'city',           s.city,
        'country',        s.country,
        'arriveDate',     s.arrive_date,
        'departDate',     s.depart_date,
        'transportMode',  s.transport_mode,
        'transportNotes', s.transport_notes,
        'choices',        s.choices,
        'createdAt',      s.created_at
      ) order by s.trip_plan_id, s.position)
      from public.trip_plan_stops s
      where s.user_id = v_uid
    ), '[]'::jsonb),

    'dayPlans', coalesce((
      select jsonb_agg(jsonb_build_object(
        'planId',    d.plan_id,
        'payload',   d.payload,
        'updatedAt', d.updated_at,
        'deletedAt', d.deleted_at
      ) order by d.updated_at)
      from public.day_plans d
      where d.user_id = v_uid
    ), '[]'::jsonb),

    'tripShares', coalesce((
      select jsonb_agg(jsonb_build_object(
        'token',      t.token,
        'tripPlanId', t.trip_plan_id,
        'scope',      t.scope,
        'expiresAt',  t.expires_at,
        'revokedAt',  t.revoked_at,
        'createdAt',  t.created_at
      ) order by t.created_at)
      from public.trip_shares t
      where t.owner_id = v_uid
    ), '[]'::jsonb),

    -- Invitations both ways. The other side's handle only where row level
    -- security already shows the caller that profile (012).
    'coplanners', coalesce((
      select jsonb_agg(jsonb_build_object(
        'tripPlanId',  c.trip_plan_id,
        'role',        case when c.user_id = v_uid then 'invited' else 'inviter' end,
        'otherHandle', case when public.link_status_with_me(o.other) in ('pending', 'accepted')
                            then (select pr.handle from public.profiles pr where pr.user_id = o.other) end,
        'status',      c.status,
        'createdAt',   c.created_at,
        'respondedAt', c.responded_at
      ) order by c.created_at)
      from public.trip_collaborators c
      cross join lateral (select case when c.user_id = v_uid then c.invited_by else c.user_id end as other) o
      where c.user_id = v_uid or c.invited_by = v_uid
    ), '[]'::jsonb),

    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'direction',   case when f.requester_id = v_uid then 'sent' else 'received' end,
        'otherHandle', case when f.status in ('pending', 'accepted')
                            then (select pr.handle from public.profiles pr where pr.user_id = o.other) end,
        'status',      f.status,
        'createdAt',   f.created_at,
        'respondedAt', f.responded_at
      ) order by f.created_at)
      from public.friendships f
      cross join lateral (select case when f.requester_id = v_uid then f.addressee_id else f.requester_id end as other) o
      where f.requester_id = v_uid or f.addressee_id = v_uid
    ), '[]'::jsonb),

    'entitlement', (
      select jsonb_build_object(
        'tier',                e.tier,
        'periodStart',         e.period_start,
        'expiresAt',           e.expires_at,
        'source',              e.source,
        'stripeCustomerId',    e.stripe_customer_id,
        'lastCheckoutSession', e.last_session_id,
        'updatedAt',           e.updated_at)
      from public.entitlements e
      where e.user_id = v_uid
    ),

    -- reason, fee_cents and fee_currency arrive with 044; to_jsonb answers
    -- null for them before it is pasted.
    'passGrants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'checkoutSession', g.session_id,
        'tier',            g.tier,
        'grantedAt',       g.granted_at,
        'expiresAt',       g.expires_at,
        'amountCents',     g.amount_cents,
        'currency',        g.currency,
        'buyerCountry',    g.buyer_country,
        'consentTos',      g.consent_tos,
        'consentAt',       g.consent_at,
        'consentTermsUrl', g.consent_terms_url,
        'reason',          to_jsonb(g) -> 'reason',
        'feeCents',        to_jsonb(g) -> 'fee_cents',
        'feeCurrency',     to_jsonb(g) -> 'fee_currency'
      ) order by g.granted_at)
      from public.pass_grants g
      where g.user_id = v_uid
    ), '[]'::jsonb),

    'aiUsage', jsonb_build_object(
      'byPeriod', coalesce((
        select jsonb_agg(jsonb_build_object('periodStart', u.period_start, 'kind', u.kind, 'n', u.n)
                         order by u.period_start, u.kind)
        from public.ai_usage u
        where u.user_id = v_uid
      ), '[]'::jsonb),
      'byDayLegacy', coalesce((
        select jsonb_agg(jsonb_build_object('day', u.used_on, 'n', u.n) order by u.used_on)
        from public.ai_plan_usage u
        where u.user_id = v_uid
      ), '[]'::jsonb),
      'byDay', v_usage_day
    ),

    'aiModelEvents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at',       m.created_at,
        'model',    m.model,
        'kind',     m.kind,
        'fellBack', m.fell_back
      ) order by m.created_at)
      from public.ai_model_events m
      where m.user_id = v_uid
    ), '[]'::jsonb),

    'parseFailures', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at',          x.at,
        'inputKind',   x.input_kind,
        'inputBytes',  x.input_size_b,
        'mimeType',    x.mime_type,
        'checkFailed', x.check_failed,
        'appVersion',  x.app_version
      ) order by x.at)
      from public.parse_failures x
      where x.user_id = v_uid
    ), '[]'::jsonb),

    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object('badge', a.badge, 'earnedAt', a.earned_at)
                       order by a.earned_at)
      from public.user_achievements a
      where a.user_id = v_uid
    ), '[]'::jsonb),

    'feedback', coalesce((
      select jsonb_agg(jsonb_build_object(
        'createdAt', f.created_at,
        'kind',      f.kind,
        'message',   f.message,
        'email',     f.email,
        'context',   f.context,
        'status',    f.status,
        'handledAt', f.handled_at
      ) order by f.created_at)
      from public.feedback f
      where f.user_id = v_uid
    ), '[]'::jsonb),

    'reportsFiled', coalesce((
      select jsonb_agg(jsonb_build_object(
        'createdAt',    r.created_at,
        'planId',       r.plan_id,
        'planLabel',    r.plan_label,
        'reason',       r.reason,
        'contactEmail', r.contact_email,
        'status',       r.status,
        'decidedAt',    r.decided_at,
        'decisionNote', r.decision_note,
        'reporterName', r.reporter_name,
        'goodFaith',    r.good_faith
      ) order by r.created_at)
      from public.content_reports r
      where r.reporter_id = v_uid
    ), '[]'::jsonb),

    'moderationStatements', coalesce((
      select jsonb_agg(jsonb_build_object(
        'createdAt',          s.created_at,
        'planId',             s.plan_id,
        'planLabel',          s.plan_label,
        'restriction',        s.restriction,
        'source',             s.source,
        'facts',              s.facts,
        'automated',          s.automated,
        'contestUntil',       s.contest_until,
        'complaint',          s.complaint_body,
        'complaintAt',        s.complaint_at,
        'complaintStatus',    s.complaint_status,
        'complaintDecidedAt', s.complaint_decided_at,
        'complaintNote',      s.complaint_note,
        'reinstated',         s.reinstated,
        'ground',             s.ground,
        'groundRef',          s.ground_ref
      ) order by s.created_at)
      from public.moderation_statements s
      where s.owner_id = v_uid
    ), '[]'::jsonb),

    'accountActions', coalesce((
      select jsonb_agg(jsonb_build_object('action', l.action, 'at', l.created_at)
                       order by l.created_at)
      from public.admin_audit_log l
      where l.target_user = v_uid
    ), '[]'::jsonb),

    -- Own rows only. See 024's paywall exception before changing this.
    'paywallEvents', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at',     e.at,
        'event',  e.event,
        'reason', e.reason,
        'tier',   e.tier
      ) order by e.at)
      from public.paywall_events e
      where e.user_id = v_uid
    ), '[]'::jsonb),

    -- Empty for everyone who is not an admin, which is almost everyone.
    'contentOverrides', coalesce((
      select jsonb_agg(jsonb_build_object(
        'layer',      o.layer,
        'itemId',     o.item_id,
        'patch',      o.patch,
        'authorNote', o.author_note,
        'status',     o.status,
        'reviewBy',   o.review_by,
        'country',    o.country,
        'updatedAt',  o.updated_at
      ) order by o.updated_at)
      from public.content_overrides o
      where o.updated_by = v_uid
    ), '[]'::jsonb),

    -- The AI and booking-parse failures and app crashes the caller ran into
    -- (040, 047). Codes and statuses only.
    'edgeErrors', coalesce((
      select jsonb_agg(jsonb_build_object(
        'at',             x.at,
        'fn',             x.fn,
        'code',           x.code,
        'origin',         x.origin,
        'httpStatus',     x.http_status,
        'upstreamStatus', x.upstream_status
      ) order by x.at)
      from public.edge_errors x
      where x.user_id = v_uid
    ), '[]'::jsonb)
  );

  return v_out;
end;
$fn$;
revoke all on function public.export_user_data_v3() from public, anon, authenticated;

-- ------------------------------------------- 2 and 3. two admin functions, 051's bodies
create or replace function public.admin_set_config(p_key text, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_err  text := public.admin_guard('live');
  v_ok   boolean;
  v_prev jsonb;
begin
  if v_err is not null then
    return jsonb_build_object('error', v_err);
  end if;
  if p_key is null or p_key !~ '^[a-z0-9_]{1,64}$' then
    return jsonb_build_object('error', 'bad_key');
  end if;
  if p_value is null or pg_column_size(p_value) > 16384 then
    return jsonb_build_object('error', 'bad_value');
  end if;

  -- Known keys carry a shape the app depends on; refuse anything else under
  -- their name. Unknown keys keep only the size cap, so a future surface can
  -- be wired without another migration.
  --
  -- Every jsonb_typeof is wrapped in coalesce. In 015 and 017 a MISSING
  -- field gave jsonb_typeof NULL, NULL <> 'string' is NULL, the OR chain
  -- came out NULL, and IF treats NULL as false: {"enabled": true} with no
  -- message or text was accepted. A missing field now fails like a wrong one.
  if p_key = 'announcement' then
    if jsonb_typeof(p_value) <> 'object'
       or coalesce(jsonb_typeof(p_value -> 'enabled'), '') <> 'boolean'
       or coalesce(jsonb_typeof(p_value -> 'text'), '') <> 'string'
       or char_length(p_value ->> 'text') > 280
       or coalesce(p_value ->> 'tone', '') not in ('info', 'warn') then
      return jsonb_build_object('error', 'bad_value');
    end if;
  elsif p_key = 'maintenance' then
    -- 017's maintenance check (T065-c), lost in 033 and 034.
    if jsonb_typeof(p_value) <> 'object'
       or coalesce(jsonb_typeof(p_value -> 'enabled'), '') <> 'boolean'
       or coalesce(jsonb_typeof(p_value -> 'message'), '') <> 'string'
       or char_length(p_value ->> 'message') > 500 then
      return jsonb_build_object('error', 'bad_value');
    end if;
  elsif p_key = 'features' then
    if jsonb_typeof(p_value) <> 'object' then
      return jsonb_build_object('error', 'bad_value');
    end if;
    select coalesce(bool_and(jsonb_typeof(value) = 'boolean'), true)
      into v_ok from jsonb_each(p_value);
    if not v_ok then
      return jsonb_build_object('error', 'bad_value');
    end if;
    select coalesce(bool_and(key ~ '^[a-z0-9_]{1,40}$'), true)
      into v_ok from jsonb_each(p_value);
    if not v_ok then
      return jsonb_build_object('error', 'bad_value');
    end if;
  end if;

  -- Serialise writers of this key, including the first one, which has no
  -- row for FOR UPDATE to hold.
  perform pg_advisory_xact_lock(hashtextextended('site_config:' || p_key, 0));

  -- The row as it stands, locked until this transaction ends. No row gives
  -- NULL here, which the coalesce turns into the explicit marker.
  select jsonb_build_object(
           'exists',    true,
           'value',     c.value,
           'updatedAt', c.updated_at,
           'updatedBy', c.updated_by)
    into v_prev
    from public.site_config c
   where c.key = p_key
     for update;
  v_prev := coalesce(v_prev, jsonb_build_object('exists', false));

  insert into public.site_config as c (key, value, updated_at, updated_by)
  values (p_key, p_value, now(), auth.uid())
  on conflict (key) do update set
    value = excluded.value, updated_at = now(), updated_by = auth.uid();

  perform public.admin_log('set_config', null,
    jsonb_build_object(
      'table',    'site_config',
      'key',      p_key,
      'value',    p_value,
      'previous', v_prev,
      'new',      jsonb_build_object('exists', true, 'value', p_value)));

  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_set_config(text, jsonb) from public, anon;
grant execute on function public.admin_set_config(text, jsonb) to authenticated, service_role;

create or replace function public.admin_set_feedback_status(p_id bigint, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_err text := public.admin_guard('live');
begin
  if v_err is not null then
    return jsonb_build_object('error', v_err);
  end if;
  if p_status not in ('new', 'open', 'done') then
    return jsonb_build_object('error', 'bad_status');
  end if;

  update public.feedback
     set status = p_status,
         handled_at = case when p_status = 'new' then null else now() end,
         handled_by = case when p_status = 'new' then null else auth.uid() end
   where id = p_id;

  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  perform public.admin_log('feedback_' || p_status, null, jsonb_build_object('id', p_id));
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.admin_set_feedback_status(bigint, text) from public, anon;
grant execute on function public.admin_set_feedback_status(bigint, text) to authenticated, service_role;

-- --------------------------------- 4. the override of before review dates goes
drop function if exists public.admin_set_override(text, text, jsonb, text);

-- --------------------------------------------------------------- self-check
-- It runs the export, for an account that does not exist: a column that is not there stops this file
-- and not a traveller's download.
do $$
declare
  v    jsonb;
  k    text;
  want text := case when to_regprocedure('public.export_user_data_v4()') is null then '4' else '5' end;
begin
  if has_function_privilege('anon', 'public.export_user_data_v3()', 'execute')
     or has_function_privilege('authenticated', 'public.export_user_data_v3()', 'execute') then
    raise exception 'repair self-check: a client can call export_user_data_v3';
  end if;
  if has_function_privilege('anon', 'public.export_user_data()', 'execute')
     or not has_function_privilege('authenticated', 'public.export_user_data()', 'execute') then
    raise exception 'repair self-check: a grant on export_user_data is wrong';
  end if;
  foreach k in array array['admin_set_config(text,jsonb)', 'admin_set_feedback_status(bigint,text)'] loop
    if has_function_privilege('anon', 'public.' || k, 'execute')
       or not has_function_privilege('authenticated', 'public.' || k, 'execute') then
      raise exception 'repair self-check: a grant on % is wrong', k;
    end if;
  end loop;
  if (select count(*) from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'admin_set_override') <> 1
     or to_regprocedure('public.admin_set_override(text,text,jsonb,text,text,timestamptz,text)') is null then
    raise exception 'repair self-check: admin_set_override is not the one of 051 alone';
  end if;

  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000095c1","role":"authenticated"}', true);
  v := public.export_user_data();
  perform set_config('request.jwt.claims', '', true);
  if (v ->> 'schema') is distinct from want then
    raise exception 'repair self-check: the answer is not schema %: %', want, left(v::text, 200);
  end if;
  -- Every key of schema 3 (048 and 051), and one of schema 4 (069).
  foreach k in array array[
    'profile', 'tripPlans', 'tripPlanStops', 'dayPlans', 'tripShares', 'coplanners', 'friends', 'entitlement',
    'passGrants', 'aiUsage', 'aiModelEvents', 'parseFailures', 'achievements', 'feedback', 'reportsFiled',
    'moderationStatements', 'accountActions', 'paywallEvents', 'contentOverrides', 'edgeErrors',
    'groupTrips'
  ] loop
    if not v ? k then raise exception 'repair self-check: % is not in the file', k; end if;
  end loop;
  raise notice 'repair self-check passed (export schema %)', want;
end $$;

notify pgrst, 'reload schema';

commit;
