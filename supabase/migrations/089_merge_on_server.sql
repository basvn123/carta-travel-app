-- 089_merge_on_server.sql
--
-- Two devices, one account: the account decides which change is newer (logic
-- program rows l14 E9B-mig and J-10, ROADMAP C9, I5). Until now each device
-- stamped its own clock on what it changed (accountSync.js, 065) or replaced
-- the whole settings blob (tripStorage.js, schema.sql), so a device with a
-- wrong clock, or one that had been closed for a week, overwrote newer work.
--
-- WHAT IT ADDS
--
--   merge_account_things(p_changes, p_user)
--                                    kept trips, bookmarks, trips in progress
--                                    and the device trip (table of 065), one
--                                    decision per kind and id
--   merge_user_settings(p_changes, p_user)
--                                    the settings blob, one decision per key;
--                                    answers the times and its own clock, so
--                                    the device can decide part by part
--   user_settings.key_times          when each settings key last changed, by
--                                    the server's clock; a key that is here
--                                    and not in settings was removed
--   user_settings.part_times         the same for the parts directly under a
--                                    key that is an object (the party, the bed
--                                    and the dates all sit in "choices"). A key
--                                    or a part that is not here: key_times says
--   user_settings.merged_at          equal to updated_at when the merge was
--                                    the last writer; if not, somebody
--                                    replaced the whole blob the old way
--
-- HOW A CHANGE IS DATED. The device never sends a time, only how long ago it
-- made the change by its own clock (age_ms, "now minus changed"). A clock
-- that is a day off is a day off on both sides of that sum, so the age is
-- right, and a device that was offline for three hours is dated three hours
-- back and not at the moment it came online. The server takes the age from
-- its own now. A negative age counts as zero, so nothing lands in the future.
--
-- WHO WINS, per thing
--   only one side has it            it is kept
--   the same on both sides          nothing is written
--   the device changed the very copy the account still holds (seen_at is that
--   row's updated_at)               the device: nobody else was in between,
--                                   so no clock is needed
--   otherwise                       the newer change; on a tie what is there
--   a removal (deleted: true)       the same rule. A removal without an age
--                                   (the device does not know when) only
--                                   counts for the copy the device had seen
-- A removal leaves a tombstone, so an older copy cannot bring a thing back.
-- The same call twice in a row writes nothing the second time.
--
-- A SETTING WITH PARTS is merged on the device (settingsMerge.js), because only
-- the device knows what it changed. With one time for all of "choices", a party
-- picked offline two hours ago lost to an older one as soon as the other device
-- changed the bed after it. So each part keeps the time it last changed, and
-- the answer holds "now", which the device takes the age of its change from. An
-- object or a list sent with seen_at is a merge with exactly that copy: when
-- somebody wrote in between it is not written, whatever its age, and the device
-- merges again with what the call answers.
--
-- SECURITY INVOKER, on purpose: both functions run as the signed-in caller,
-- so the row policies of 065 and schema.sql still decide what can be read and
-- written. Rows are only ever the caller's own. p_user can only refuse: it is
-- whose changes these are, and when somebody else is signed in by the time the
-- call arrives nothing is written, so a phone that changes hands does not put
-- one traveller's work in the other's account. The empty search_path keeps a
-- caller's schema out of it. anon cannot call either.
--
-- IT IS ADDITIVE. Three columns on user_settings and two functions. No policy,
-- grant or row changes, so an app version that still writes the tables
-- directly keeps working next to it.
--
-- THE APP WITHOUT THIS FILE. PostgREST answers PGRST202 (or 42883) and the
-- app merges on the device, exactly as before.
--
-- ORDER. After 065 (and 072, 076). Applying twice is safe. Look for "merge on
-- server self-check passed". Never `db push` against the live project.
-- Never applied live by the session that wrote it.
-- Test: supabase/diagnostics/089_merge_on_server_test.sql.
-- Down: 089_merge_on_server_down.sql.

begin;

do $$
begin
  if to_regclass('public.account_things') is null then
    raise exception 'Apply 065_account_things.sql before 089_merge_on_server.sql';
  end if;
  if to_regclass('public.user_settings') is null then
    raise exception 'user_settings (schema.sql) is missing';
  end if;
end $$;

alter table public.user_settings
  add column if not exists key_times jsonb not null default '{}'::jsonb,
  add column if not exists part_times jsonb not null default '{}'::jsonb,
  add column if not exists merged_at timestamptz;

comment on column public.user_settings.key_times is
  'When each settings key last changed, by the server''s clock (089). A key without a setting was removed.';
comment on column public.user_settings.part_times is
  'When each part of a settings key that is an object last changed, by the server''s clock (089). Not here: key_times counts.';
comment on column public.user_settings.merged_at is
  'Equal to updated_at when merge_user_settings wrote last (089); otherwise the whole blob was replaced directly.';

-- p_changes: [{ kind, item_id, body, deleted, age_ms, seen_at }], at most 200.
--   age_ms   milliseconds since the change by the device's clock, or null
--   seen_at  updated_at of the copy the device changed, or null
-- Returns one row per change, in order:
--   { kind, item_id, result, body, updated_at, deleted_at }
--   result   'applied'  the change is in the account
--            'same'     the account already had it
--            'kept'     the account's own copy is newer; body is that copy
--            'gone'     a removal of something the account does not have
--            'refused'  too big, or the account is full; nothing was written
create or replace function public.merge_account_things(p_changes jsonb, p_user uuid default null)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_now     timestamptz;
  v_rows    int;
  v_out     jsonb := '[]'::jsonb;
  c         jsonb;
  r         public.account_things%rowtype;
  v_found   boolean;
  v_kind    text;
  v_id      text;
  v_body    jsonb;
  v_del     boolean;
  v_changed timestamptz;
  v_at      timestamptz;
  v_result  text;
begin
  if v_uid is null then
    raise exception 'merge_account_things: sign in first' using errcode = 'insufficient_privilege';
  end if;
  if p_user <> v_uid then
    raise exception 'merge_account_things: another account is signed in now' using errcode = 'insufficient_privilege';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array' then
    raise exception 'merge_account_things: a list of changes is needed' using errcode = 'invalid_parameter_value';
  end if;
  if jsonb_array_length(p_changes) > 200 or pg_column_size(p_changes) > 8388608 then
    raise exception 'merge_account_things: at most 200 changes and 8 MB a call' using errcode = 'program_limit_exceeded';
  end if;

  -- One merge at a time per account. The clock is read after the wait: now()
  -- is the start of the transaction, which can lie before the merge that this
  -- one waited for. Whole milliseconds, because that is what a browser keeps
  -- and seen_at has to match exactly.
  perform pg_advisory_xact_lock(hashtextextended('merge:' || v_uid::text, 0));
  v_now := date_trunc('milliseconds', clock_timestamp());
  select count(*) into v_rows from public.account_things where user_id = v_uid;

  for c in select value from jsonb_array_elements(p_changes) loop
    v_kind := c->>'kind';
    v_id   := c->>'item_id';
    v_del  := coalesce((c->>'deleted')::boolean, false);
    v_body := case when v_del then '{}'::jsonb else c->'body' end;
    if v_kind is null or v_id is null or v_body is null or jsonb_typeof(v_body) <> 'object' then
      raise exception 'merge_account_things: a change needs kind, item_id and body' using errcode = 'invalid_parameter_value';
    end if;

    -- The age, between zero and ten years (the cap keeps the sum in range).
    v_changed := null;
    if jsonb_typeof(c->'age_ms') = 'number' then
      v_changed := date_trunc('milliseconds',
        v_now - make_interval(secs => (least(greatest((c->>'age_ms')::numeric, 0), 315360000000) / 1000)::double precision));
    end if;

    select * into r from public.account_things
      where user_id = v_uid and kind = v_kind and item_id = v_id
      for update;
    v_found := found;

    if not v_found then
      if v_del then
        v_result := 'gone';
      -- 065's own limits, asked first: one oversized trip must not fail the
      -- call and with it everything else this device has to say.
      elsif v_rows >= 1000 or pg_column_size(v_body) > 262144 then
        v_result := 'refused';
      else
        insert into public.account_things as t (user_id, kind, item_id, body, updated_at, deleted_at)
          values (v_uid, v_kind, v_id, v_body, coalesce(v_changed, v_now), null)
          -- An app version from before 089 can insert the same thing outside
          -- the lock; then its row stands and the next sync settles it.
          on conflict (user_id, kind, item_id) do nothing
          returning t.* into r;
        if found then
          v_rows := v_rows + 1;
          v_result := 'applied';
        else
          v_result := 'refused';
        end if;
      end if;
    elsif (v_del and r.deleted_at is not null)
       or (not v_del and r.deleted_at is null and r.body = v_body) then
      v_result := 'same';
    elsif (c->>'seen_at')::timestamptz = date_trunc('milliseconds', r.updated_at)
       -- A row written before 089 by a fast clock can lie in the future; it
       -- counts as now, or no real change could ever beat it.
       or v_changed > least(r.updated_at, v_now) then
      if pg_column_size(v_body) > 262144 then
        v_result := 'refused';
      else
        -- updated_at is also the mark other devices compare, so it has to
        -- move even when the age says the change is no newer.
        v_at := coalesce(v_changed, v_now);
        if v_at <= r.updated_at and r.updated_at <= v_now then
          v_at := date_trunc('milliseconds', r.updated_at) + interval '1 millisecond';
        end if;
        update public.account_things
          set body = v_body, updated_at = v_at, deleted_at = case when v_del then v_at end
          where user_id = v_uid and kind = v_kind and item_id = v_id
          returning * into r;
        v_result := 'applied';
      end if;
    else
      v_result := 'kept';
    end if;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'kind', v_kind, 'item_id', v_id, 'result', v_result,
      'body', case when v_result = 'kept' then r.body end,
      'updated_at', case when v_result in ('applied', 'same', 'kept') then r.updated_at end,
      'deleted_at', case when v_result in ('applied', 'same', 'kept') then r.deleted_at end));
  end loop;
  return v_out;
end;
$$;

revoke all on function public.merge_account_things(jsonb, uuid) from public, anon;
grant execute on function public.merge_account_things(jsonb, uuid) to authenticated;

-- p_changes: [{ key, value, deleted, age_ms, seen_at }], at most 64 keys and
-- 256 KB; seen_at is the key's key_times value when the device read it, or null.
-- Returns { settings, key_times, part_times, now } as they now stand; an empty
-- list only reads.
create or replace function public.merge_user_settings(p_changes jsonb, p_user uuid default null)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_now      timestamptz;
  r          public.user_settings%rowtype;
  c          jsonb;
  v_settings jsonb;
  v_times    jsonb;
  v_parts    jsonb;
  v_key      text;
  v_del      boolean;
  v_has      boolean;
  v_last     timestamptz;
  v_changed  timestamptz;
  v_made     timestamptz;
  v_was      jsonb;
  v_wrote    boolean := false;
begin
  if v_uid is null then
    raise exception 'merge_user_settings: sign in first' using errcode = 'insufficient_privilege';
  end if;
  if p_user <> v_uid then
    raise exception 'merge_user_settings: another account is signed in now' using errcode = 'insufficient_privilege';
  end if;
  if p_changes is null or jsonb_typeof(p_changes) <> 'array' then
    raise exception 'merge_user_settings: a list of changes is needed' using errcode = 'invalid_parameter_value';
  end if;
  if jsonb_array_length(p_changes) > 64 or pg_column_size(p_changes) > 262144 then
    raise exception 'merge_user_settings: at most 64 keys and 256 KB a call' using errcode = 'program_limit_exceeded';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('merge:' || v_uid::text, 0));
  v_now := date_trunc('milliseconds', clock_timestamp());

  select * into r from public.user_settings where user_id = v_uid for update;
  if not found then
    if jsonb_array_length(p_changes) = 0 then
      return jsonb_build_object('settings', '{}'::jsonb, 'key_times', '{}'::jsonb, 'part_times', '{}'::jsonb, 'now', v_now);
    end if;
    insert into public.user_settings (user_id, settings, updated_at, merged_at)
      values (v_uid, '{}'::jsonb, v_now, v_now)
      on conflict (user_id) do nothing;
    select * into r from public.user_settings where user_id = v_uid for update;
  end if;
  v_settings := r.settings;
  v_times := r.key_times;
  v_parts := r.part_times;

  -- The whole blob was replaced since the last merge (an app version from
  -- before 089, or an account that never merged): that write set every key it
  -- holds, at that moment. Its time came from a device, so never past now.
  if r.merged_at is distinct from r.updated_at then
    v_last := date_trunc('milliseconds', r.updated_at);
    if v_last > v_now then
      -- A fast clock wrote it. Dated just before now and written down once:
      -- counted as "now" on every call, no change could ever beat it.
      v_last := v_now - interval '1 millisecond';
      v_wrote := true;
    end if;
    select v_times || coalesce(jsonb_object_agg(k, to_jsonb(v_last)), '{}'::jsonb)
      into v_times from jsonb_object_keys(v_settings) as k;
    -- Which parts it changed is not known, so what was written down of them no
    -- longer holds: the time of the whole counts for each.
    v_parts := '{}'::jsonb;
  end if;

  for c in select value from jsonb_array_elements(p_changes) loop
    v_key := c->>'key';
    v_del := coalesce((c->>'deleted')::boolean, false);
    if v_key is null or v_key !~ '^[A-Za-z][A-Za-z0-9_]{0,39}$' or not (v_del or c ? 'value') then
      raise exception 'merge_user_settings: a change needs a key and a value' using errcode = 'invalid_parameter_value';
    end if;
    -- Settings are sent moments after they change, so no age means just now.
    v_changed := v_now;
    if jsonb_typeof(c->'age_ms') = 'number' then
      v_changed := date_trunc('milliseconds',
        v_now - make_interval(secs => (least(greatest((c->>'age_ms')::numeric, 0), 315360000000) / 1000)::double precision));
    end if;
    v_made := v_changed;
    v_has  := v_settings ? v_key;
    v_last := (v_times->>v_key)::timestamptz;

    continue when case when v_del then not v_has else v_has and v_settings->v_key = c->'value' end;
    -- A merge with a copy that no longer stands would put back every part that
    -- somebody else changed since, so here the age does not help.
    continue when not v_del and c ? 'seen_at' and jsonb_typeof(c->'value') in ('object', 'array')
      and (c->>'seen_at')::timestamptz is distinct from v_last;
    -- No time at all: the account never had this key, so it is simply kept.
    if v_changed <= v_last then
      -- Made on the copy that still stands (a shortlist joined with the
      -- account's own): nobody was in between, so it counts as the next one.
      continue when (c->>'seen_at')::timestamptz is distinct from v_last;
      v_changed := v_last + interval '1 millisecond';
    end if;
    if v_has and not v_del and jsonb_typeof(v_settings->v_key) = 'object' and jsonb_typeof(c->'value') = 'object' then
      -- Until now every part had the time of the key. That one moves on below,
      -- so it is written down for each before the first part gets its own.
      v_was := coalesce(v_parts->v_key,
        (select jsonb_object_agg(k, v_last) from jsonb_object_keys(v_settings->v_key) as k), '{}'::jsonb);
      -- A part that was removed gets a time too, like a key.
      select v_parts || jsonb_build_object(v_key, v_was || coalesce(jsonb_object_agg(k,
          -- Changed on the copy that stood here, so never before that one.
          greatest(v_made, (v_was->>k)::timestamptz + interval '1 millisecond')), '{}'::jsonb))
        into v_parts
        from jsonb_each(v_settings->v_key) as old (k, v) full join jsonb_each(c->'value') as new (k, v) using (k)
        where old.v is distinct from new.v;
    else
      v_parts := v_parts - v_key;
    end if;
    if v_del then
      v_settings := v_settings - v_key;
    else
      v_settings := v_settings || jsonb_build_object(v_key, c->'value');
    end if;
    v_times := v_times || jsonb_build_object(v_key, v_changed);
    v_wrote := true;
  end loop;

  if v_wrote then
    if pg_column_size(v_settings) > 1048576 or (select count(*) from jsonb_object_keys(v_times)) > 200 then
      raise exception 'merge_user_settings: the settings are full' using errcode = 'program_limit_exceeded';
    end if;
    -- Never a reason to refuse a setting. Without them a part has the time of
    -- its key, which is later or the same.
    if pg_column_size(v_parts) > 65536 then
      v_parts := '{}'::jsonb;
    end if;
    update public.user_settings
      set settings = v_settings, key_times = v_times, part_times = v_parts, updated_at = v_now, merged_at = v_now
      where user_id = v_uid;
  end if;
  return jsonb_build_object('settings', v_settings, 'key_times', v_times, 'part_times', v_parts, 'now', v_now);
end;
$$;

revoke all on function public.merge_user_settings(jsonb, uuid) from public, anon;
grant execute on function public.merge_user_settings(jsonb, uuid) to authenticated;

notify pgrst, 'reload schema';

-- Self-check.
do $$
declare f regprocedure;
begin
  foreach f in array array['public.merge_account_things(jsonb, uuid)', 'public.merge_user_settings(jsonb, uuid)']::regprocedure[] loop
    if (select prosecdef from pg_proc where oid = f) then
      raise exception '% must run as the caller', f;
    end if;
    if not exists (select 1 from pg_proc where oid = f and 'search_path=""' = any(proconfig)) then
      raise exception '% does not pin an empty search_path', f;
    end if;
    if has_function_privilege('anon', f, 'execute') then
      raise exception 'anon must not call %', f;
    end if;
    if not has_function_privilege('authenticated', f, 'execute') then
      raise exception 'authenticated cannot call %', f;
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.account_things'::regclass)
     or not (select relrowsecurity from pg_class where oid = 'public.user_settings'::regclass) then
    raise exception 'row level security is off, and the merge leans on it';
  end if;
  raise notice 'merge on server self-check passed';
end $$;

commit;
