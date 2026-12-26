/**
 * The row policies keep one traveller out of another traveller's rows.
 *
 *   PGPORT=55444 node continent-app/scripts/admin/test_rls_policies.mjs
 *
 * WHAT THIS IS FOR. test_admin_rpc_security.mjs (T077) proves the admin_*
 * functions refuse a normal user. That is one half of the database's
 * posture. The other half is the row level security on the tables
 * themselves: trip_plans, day_plans, friendships and the rest are read and
 * written by the client DIRECTLY through PostgREST, with no function in
 * between, and the only thing standing between my saved trips and yours is
 * the policy on each table. Nothing in the repo exercised those policies as
 * a whole. Each migration's self-check looks at its own table once, on
 * apply, as the database owner, which bypasses RLS; so a policy that
 * quietly lets a second user read the first user's rows would have passed
 * every check the repo had.
 *
 * WHAT IS ASSERTED. Two layers, both read from the live catalogue after the
 * whole migration stack is applied, so a table added by a later migration
 * is covered the moment its file lands in supabase/migrations.
 *
 *   CATALOGUE, every table in public:
 *     1. Row level security is enabled. A table without it is open to
 *        every signed-in user through PostgREST, whatever its policies say.
 *     2. No write policy (INSERT, UPDATE, DELETE, ALL) is unconditional
 *        (`true`). A read policy may be `true` for the public catalogue
 *        tables (plan_tiers, content_overrides); a write policy never is.
 *     3. A table that has policies has an isolation fixture below. This is
 *        the tripwire for a new table: a future migration that adds a table
 *        with policies fails this run until somebody writes its fixture,
 *        which is the moment the new policy gets read by a second person.
 *     4. A table with NO policies is closed by construction (RLS on and no
 *        policy admits nobody), and that is probed rather than trusted: a
 *        signed-in user and a signed-out visitor each try to read it and
 *        to insert into it, and both must come back with nothing.
 *        That probe runs while most closed tables are empty, so for the
 *        two that migration 047 widened (edge_errors, feedback) a later
 *        section writes a real row first, through log_edge_error and
 *        submit_feedback, and reads again (T284). The same is done for
 *        048's launch_counts through launch_count (T315).
 *
 *   EXPORT (048, T315). After the fixtures have seeded the victim's rows,
 *   export_user_data() as the victim must carry a row from each of those
 *   tables, with friends and co-planners by handle and never by user id,
 *   and the exports of the second user and the co-planner must carry none
 *   of the victim's rows.
 *
 *   ISOLATION, one fixture per table with policies:
 *     The victim seeds rows through the `authenticated` role with their
 *     own claims, which is also the positive control: a policy that denied
 *     everybody would fail the seed, not pass the test. Then a second
 *     signed-in user and a signed-out visitor each try to read the
 *     victim's rows, to update them, to delete them, and to insert a row
 *     in the victim's name. Every one of those must come back with no
 *     rows or a refusal, and afterwards the victim's rows are compared
 *     against a snapshot taken before the attempt, as the database owner,
 *     so a policy that admits a write but hides the result is still caught.
 *     Where the design admits a second user on purpose (an accepted
 *     co-planner on a trip, a public site_config row) that admission is
 *     asserted too, so the test cannot pass by denying everything.
 *     Where anon holds SELECT on the table, the signed-out read must
 *     succeed with zero rows: an error there means a policy calls a
 *     function anon cannot execute (T1070-d, repaired by 063 in T1078).
 *
 * WHY THE FIXTURES ARE HAND-WRITTEN. The discovery of tables and policies
 * is automatic; the seeding is not, because every table has its own
 * columns and its own idea of who owns a row (user_id, owner_id,
 * requester_id, invited_by). What makes the hand-written list safe is
 * check 3 above: the list cannot drift behind the schema without the run
 * saying so.
 *
 * WHY THE GRANTS ARE STUBBED. Supabase grants every table in public to the
 * three API roles by default and relies on RLS and explicit revokes to
 * narrow that. A bare Postgres grants nothing, so without the default
 * privileges below every read as `authenticated` would fail on a missing
 * GRANT, every denial would be true for the wrong reason, and the run would
 * prove nothing about the policies. The stub puts the cluster in the same
 * posture as the live project before the migrations run.
 *
 * THE HARNESS PROVES ITSELF. At the end an unconditional read policy is
 * added to trip_plans, the second user's probe is repeated and must now see
 * the victim's trip, and the policy is dropped again. If the probe could
 * not see a deliberately leaked row, nothing above was evidence.
 *
 * MIGRATIONS. Every file in supabase/migrations is applied in numeric
 * order; there is no list to keep current. Every file is applied as
 * committed, 018 included (its regex bound is {5,} since T253). Since T1070
 * supabase/schema.sql (the base, before 002) is applied first and the
 * NNN_name_down.sql files are skipped; before that the run aborted at 056.
 * The stubs include Supabase Storage (buckets, objects, foldername) for 061.
 *
 * NEEDS a PostgreSQL server that accepts a password-less connection (trust
 * auth or PGPASSWORD). Set PGHOST, PGPORT, PGUSER as needed; defaults are
 * 127.0.0.1:5432, postgres. CARTA_MIGRATIONS overrides the migrations
 * directory (the sparse worktrees do not carry it). With no server
 * reachable the script SKIPS LOUDLY, exits 0, and never prints that
 * anything passed.
 *
 * It creates and drops a database named carta_t083_test. It never touches
 * the live Supabase project.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
// CARTA_REPO_ROOT names the root checkout when continent-app is a sibling worktree (T281).
const repoRoot = process.env.CARTA_REPO_ROOT || resolve(here, '../../..');
const migrations = process.env.CARTA_MIGRATIONS || resolve(repoRoot, 'supabase/migrations');

let failures = 0;
let checks = 0;
const check = (name, cond, detail = '') => {
  checks += 1;
  if (cond) {
    console.log(`  ok  ${name}`);
  } else {
    failures += 1;
    console.error(`FAIL  ${name}${detail ? `: ${detail}` : ''}`);
  }
};

const PSQL_CANDIDATES = [
  process.env.PSQL || '',
  'psql',
  'C:/Program Files/PostgreSQL/18/bin/psql.exe',
  'C:/Program Files/PostgreSQL/17/bin/psql.exe',
  'C:/Program Files/PostgreSQL/16/bin/psql.exe',
].filter(Boolean);

const PG = {
  host: process.env.PGHOST || '127.0.0.1',
  port: process.env.PGPORT || '5432',
  user: process.env.PGUSER || 'postgres',
};
const TEST_DB = process.env.CARTA_TEST_DB || 'carta_t083_test';

/**
 * Floors, never equalities (CLAUDE.md, vacuous gates). A migration that adds
 * a table or a policy must not fail the build; a discovery that comes back
 * with a handful must. 33 tables and 34 policies is what 002 to 043 define.
 */
const MIN_TABLES = 33;
const MIN_POLICIES = 34;

/**
 * Policies known to call a function their caller cannot execute. This is
 * the fault class 012 and 023 repaired for profiles and trips: an RLS
 * expression runs with the privileges of whoever is querying, so a policy
 * that calls a revoked function answers 42501 instead of a row decision.
 * Each entry is asserted to STILL be broken, so the list cannot outlive the
 * bug: the migration that repairs it makes this run say "delete the entry".
 *
 *   The list is empty. Its one entry, trip_collaborators.coplan_insert_owner
 *   calling are_friends(a, b) (register row T083-a), was repaired by
 *   migration 046, which calls a one-armed is_friend_me(other) instead. The
 *   three function-level entries T1070 added (group_role, group_all_joined
 *   and shared_list_role, which 28 policies in 055, 058 and 059 call for
 *   every role while only `authenticated` could execute them; register row
 *   T1070-d) were repaired by migration 063 (T1078), which lets anon execute
 *   them once each tells a signed-out caller nothing.
 *
 *   An entry is { policy: 'table.name', fn, row } for one policy, or
 *   { fn, role, row } for every policy that calls `fn` for `role`; either is
 *   asserted to still occur.
 */
const KNOWN_UNCALLABLE = [];

/**
 * Tables with policies that have no isolation fixture yet. The tripwire
 * below would fail on each; listing one keeps the gate meaningful for every
 * other table (a NEW table without a fixture still fails), and each entry is
 * asserted to still lack one, so the list cannot outlive the work: write the
 * fixture, delete the entry.
 *
 *   The list is empty. The 17 tables of 052 to 060 that T1070 listed here
 *   (register row T1070-c) got their fixtures in T1078.
 */
const KNOWN_UNFIXTURED = [];

function findPsql() {
  for (const cand of PSQL_CANDIDATES) {
    if (cand !== 'psql' && !existsSync(cand)) continue;
    try {
      execFileSync(cand, ['--version'], { stdio: 'pipe' });
      return cand;
    } catch { /* try the next one */ }
  }
  return null;
}

/** Run psql and never throw. Returns { ok, out, err }, stderr kept either way. */
function psqlRun(bin, db, args) {
  const base = ['-h', PG.host, '-p', PG.port, '-U', PG.user, '-d', db, '-w',
    '-q', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose'];
  // spawnSync rather than execFileSync: a successful run's stderr carries the
  // migration self-check NOTICE, and execFileSync drops it on success.
  const r = spawnSync(bin, [...base, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
  });
  const out = String(r.stdout || '');
  const err = String(r.stderr || (r.error ? r.error.message : ''));
  return { ok: r.status === 0 && !r.error, out, err };
}

/** Run psql and throw on failure, for setup steps. */
function psql(bin, db, args) {
  const r = psqlRun(bin, db, args);
  if (!r.ok) throw new Error(r.err.trim());
  return r;
}

const scalar = (bin, db, sql) => psql(bin, db, ['-At', '-c', sql]).out.trim();
const firstError = (err) => (err.match(/ERROR:.*$/m) || [err.trim().split('\n')[0]])[0];

/**
 * What Supabase provides and a bare Postgres does not (as in
 * test_admin_rpc_security.mjs), plus the default grants the live project
 * gives every new table, sequence and function in public. The migrations
 * are written against that default: 040 and 042 say so in their own words
 * ("Supabase default-grants every new table in public to anon and
 * authenticated") and revoke what they do not want. Without the defaults
 * here, a denial would be a missing GRANT, not a policy.
 */
const STUBS = `
create schema if not exists auth;

create table if not exists auth.users (
  id                 uuid primary key,
  email              text,
  created_at         timestamptz not null default now(),
  last_sign_in_at    timestamptz,
  email_confirmed_at timestamptz,
  banned_until       timestamptz,
  raw_app_meta_data  jsonb default '{}'::jsonb,
  raw_user_meta_data jsonb default '{}'::jsonb
);

create table if not exists auth.refresh_tokens (
  id      bigserial primary key,
  user_id varchar(255),
  revoked boolean default false
);

create or replace function auth.jwt()
returns jsonb
language sql
stable
as $fn$
  select coalesce(
    nullif(current_setting('request.jwt.claim', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')
  )::jsonb
$fn$;

create or replace function auth.uid()
returns uuid
language sql
stable
as $fn$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$fn$;

do $do$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
end
$do$;

grant usage on schema auth to authenticated, anon, service_role;

-- Supabase Storage, as far as a policy or a definer function sees it (T1070):
-- the two tables, foldername(), RLS on objects and the API roles' grants.
create schema if not exists storage;
create table if not exists storage.buckets (
  id                 text primary key,
  name               text not null,
  owner              uuid,
  public             boolean default false,
  file_size_limit    bigint,
  allowed_mime_types text[],
  created_at         timestamptz default now(),
  updated_at         timestamptz default now()
);
create table if not exists storage.objects (
  id         uuid primary key default gen_random_uuid(),
  bucket_id  text references storage.buckets (id),
  name       text,
  owner      uuid,
  owner_id   text,
  metadata   jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text)
returns text[]
language plpgsql
immutable
as $fn$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end
$fn$;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;

grant usage on schema public to authenticated, anon, service_role;
alter default privileges in schema public
  grant all on tables to authenticated, anon, service_role;
alter default privileges in schema public
  grant all on sequences to authenticated, anon, service_role;
alter default privileges in schema public
  grant execute on functions to authenticated, anon, service_role;
`;

const VICTIM = '00000000-0000-0000-0000-00000000c001'; // owns the rows under test
const PLAIN = '00000000-0000-0000-0000-00000000c002';  // a second signed-in traveller
const THIRD = '00000000-0000-0000-0000-00000000c003';  // the victim's friend and co-planner
const PLAN = '00000000-0000-0000-0000-0000000000a1';   // the victim's trip
const SHARE = '00000000-0000-0000-0000-0000000000b1';  // the victim's share token

/**
 * One fixture per table that carries policies.
 *
 *   seed      statements that create the victim's rows. `as: 'victim'` and
 *             `as: 'third'` run through the authenticated role with that
 *             user's claims, so the seed is itself the proof that the
 *             policy admits its owner. `as: 'db'` is the service path: rows
 *             only a definer function or the service role writes.
 *   mine      a predicate that selects the victim's rows.
 *   mutate    a SET clause the attacker tries, and the victim tries as the
 *             control where `ownerWrites` is true.
 *   forge     an insert in the victim's name that the attacker tries.
 *   reads     'private'  nobody but the owner sees the rows;
 *             'public'   every role reads them (a catalogue table), so the
 *                        read must SUCCEED with rows and only writes are
 *                        denied;
 *             'rows'     a per-row flag decides; `visible` is the predicate
 *                        for the rows a stranger may see.
 *   ownerWrites  whether the owner is expected to be able to UPDATE their
 *             own row through the client (false where the table is written
 *             by functions only).
 */
const UPLOADER = '00000000-0000-0000-0000-00000000c004'; // an account deleted in the upload section
const TERMS = '2026-10-07'; // uploads.js UPLOAD_TERMS_VERSION, begin_upload's v_terms
// The 052 to 060 fixtures (T1078). THIRD is the victim's accepted friend (the
// friendships fixture), so THIRD can be invited into the group and the list.
const PLAN2 = '00000000-0000-0000-0000-0000000000a2';     // the victim's friends-visible trip, for join requests
const GROUP = '00000000-0000-0000-0000-0000000000d1';     // the victim's group trip
const OPT_WHEN = '00000000-0000-0000-0000-0000000000d2';  // its date option
const OPT_WHERE = '00000000-0000-0000-0000-0000000000d3'; // its place option
const LIST = '00000000-0000-0000-0000-0000000000e1';      // the victim's shared list
const ITEM = '00000000-0000-0000-0000-0000000000e2';      // an item on it
const CIRCLE = '00000000-0000-0000-0000-0000000000f1';    // the victim's circle (078), THIRD is in it
const PROPOSAL = '00000000-0000-0000-0000-0000000000f2';  // a place the victim proposed there
const MESSAGE = '00000000-0000-0000-0000-0000000000f3';   // what the victim wrote in its chat
const INVITED = '00000000-0000-0000-0000-00000000c005';   // a friend the victim invited, who has not said yes

const FIXTURES = [
  {
    // supabase/schema.sql, the base before 002 (T1070 applies it first). No
    // update policy, so the owner cannot update either.
    table: 'saved_trips',
    seed: [{ as: 'victim', sql: `insert into public.saved_trips (user_id, destination_id, city) values ('${VICTIM}', 'd:lisbon', 'Lisbon')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `label = 'tampered'`,
    forge: `insert into public.saved_trips (user_id, destination_id, city) values ('${VICTIM}', 'd:porto', 'forged')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    table: 'user_settings',
    seed: [{ as: 'victim', sql: `insert into public.user_settings (user_id, settings) values ('${VICTIM}', '{"favorites": ["d:lisbon"]}')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `settings = '{"tampered": true}'`,
    forge: `insert into public.user_settings (user_id, settings) values ('${VICTIM}', '{}') on conflict (user_id) do update set settings = '{"forged": true}'`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 061 (T1070). Seeded through begin_upload, so the RPC is the positive
    // control; the owner reads, nobody writes from a client, the owner
    // included. The storage half is section 4e.
    table: 'user_uploads',
    seed: [{ as: 'victim', sql: `select public.begin_upload('photo', 'trail', 't1070-fixture', 'cc-by-4.0', 'Victim V', null, null, '${TERMS}', 1000)` }],
    mine: `owner = '${VICTIM}'`,
    mutate: `status = 'published'`,
    forge: `insert into public.user_uploads (owner, kind, layer, item_id, storage_path, declared_bytes, licence, credit, terms_version) values ('${VICTIM}', 'photo', 'trail', 'x', '${VICTIM}/forged.jpg', 1, 'platform', 'Forged', '${TERMS}')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    table: 'trip_plans',
    seed: [{ as: 'victim', sql: `insert into public.trip_plans (id, user_id, label) values ('${PLAN}', '${VICTIM}', 'victim trip')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `label = 'tampered'`,
    forge: `insert into public.trip_plans (user_id, label) values ('${VICTIM}', 'forged')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    table: 'trip_plan_stops',
    seed: [{ as: 'victim', sql: `insert into public.trip_plan_stops (trip_plan_id, user_id, position, destination_id, city) values ('${PLAN}', '${VICTIM}', 0, 'd:lisbon', 'Lisbon')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `city = 'tampered'`,
    forge: `insert into public.trip_plan_stops (trip_plan_id, user_id, position, destination_id, city) values ('${PLAN}', '${VICTIM}', 1, 'd:porto', 'forged')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    table: 'day_plans',
    seed: [{ as: 'victim', sql: `insert into public.day_plans (user_id, plan_id, payload) values ('${VICTIM}', 'p1', '{"plan": {"id": "p1"}}')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `payload = '{"tampered": true}'`,
    forge: `insert into public.day_plans (user_id, plan_id, payload) values ('${VICTIM}', 'forged', '{}')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    table: 'trip_shares',
    seed: [{ as: 'victim', sql: `insert into public.trip_shares (token, trip_plan_id, owner_id) values ('${SHARE}', '${PLAN}', '${VICTIM}')` }],
    mine: `owner_id = '${VICTIM}'`,
    mutate: `revoked_at = now()`,
    forge: `insert into public.trip_shares (trip_plan_id, owner_id) values ('${PLAN}', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // The profile row is created by 010's trigger when the account is
    // inserted, so there is nothing to seed; the update is the owner's
    // control and the read rule is "me, or someone I have a link with".
    table: 'profiles',
    seed: [{ as: 'victim', sql: `update public.profiles set display_name = 'Victim' where user_id = '${VICTIM}'` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `display_name = 'tampered'`,
    forge: `insert into public.profiles (user_id, handle) values ('${VICTIM}', 'forgedhandle')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    table: 'friendships',
    seed: [
      { as: 'victim', sql: `insert into public.friendships (requester_id, addressee_id) values ('${VICTIM}', '${THIRD}')` },
      // The addressee accepts, which is 011's respond policy exercised by
      // its owner, and what 020 needs before the victim can invite them.
      { as: 'third', sql: `update public.friendships set status = 'accepted', responded_at = now() where requester_id = '${VICTIM}' and addressee_id = '${THIRD}'` },
    ],
    mine: `requester_id = '${VICTIM}'`,
    mutate: `status = 'blocked'`,
    forge: `insert into public.friendships (requester_id, addressee_id) values ('${VICTIM}', '${PLAIN}')`,
    reads: 'private',
    ownerWrites: false, // only the addressee may change a link, by design
  },
  {
    table: 'trip_collaborators',
    seed: [
      // The invite is seeded as the victim, through 020's insert policy as
      // 046 repaired it, so the invite path itself is under test: the
      // victim owns PLAN and is an accepted friend of THIRD (the
      // friendships fixture above). Before 046 this insert was refused
      // with 42501 (register row T083-a).
      { as: 'victim', sql: `insert into public.trip_collaborators (trip_plan_id, user_id, invited_by) values ('${PLAN}', '${THIRD}', '${VICTIM}')` },
      { as: 'third', sql: `update public.trip_collaborators set status = 'accepted', responded_at = now() where trip_plan_id = '${PLAN}' and user_id = '${THIRD}'` },
    ],
    mine: `invited_by = '${VICTIM}'`,
    mutate: `status = 'accepted'`,
    forge: `insert into public.trip_collaborators (trip_plan_id, user_id, invited_by) values ('${PLAN}', '${PLAIN}', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false, // only the invitee may answer, by design
  },
  {
    table: 'entitlements',
    seed: [{ as: 'db', sql: `insert into public.entitlements (user_id, tier) values ('${VICTIM}', 'free')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `tier = 'year'`,
    forge: `insert into public.entitlements (user_id, tier) values ('${VICTIM}', 'year')`,
    reads: 'private',
    ownerWrites: false, // Stripe and the admin write this, never the client
  },
  {
    table: 'pass_grants',
    seed: [{ as: 'db', sql: `insert into public.pass_grants (session_id, user_id, tier, expires_at) values ('cs_t083', '${VICTIM}', 'trip', now() + interval '30 days')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `expires_at = now() + interval '100 years'`,
    forge: `insert into public.pass_grants (session_id, user_id, tier, expires_at) values ('cs_forged', '${VICTIM}', 'year', now() + interval '100 years')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    table: 'user_achievements',
    // 013's trigger already awards icebreaker when the friendship above is
    // accepted, which is why this is on conflict do nothing: the row is
    // there either way, and the trigger firing is worth not hiding.
    seed: [{ as: 'db', sql: `insert into public.user_achievements (user_id, badge) values ('${VICTIM}', 'icebreaker') on conflict do nothing` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `earned_at = now()`,
    forge: `insert into public.user_achievements (user_id, badge) values ('${VICTIM}', 'catalyst')`,
    reads: 'private',
    ownerWrites: false, // award_badge is the only writer
  },
  {
    table: 'moderation_statements',
    seed: [{ as: 'db', sql: `insert into public.moderation_statements (plan_id, owner_id, source, facts) values ('${PLAN}', '${VICTIM}', 'notice', 'test statement')` }],
    mine: `owner_id = '${VICTIM}'`,
    mutate: `reinstated = true`,
    forge: `insert into public.moderation_statements (plan_id, owner_id, source, facts) values ('${PLAN}', '${VICTIM}', 'notice', 'forged')`,
    reads: 'private',
    ownerWrites: false, // the admin decides; the owner contests through an RPC
  },
  {
    // 035: a row is readable by everyone only while its public flag is set.
    table: 'site_config',
    seed: [
      { as: 'db', sql: `insert into public.site_config (key, value, public) values ('t083_public', '{"on": true}', true)` },
      { as: 'db', sql: `insert into public.site_config (key, value, public) values ('t083_secret', '{"on": true}', false)` },
    ],
    mine: `key like 't083\\_%'`,
    visible: `key = 't083_public'`,
    mutate: `value = '{"tampered": true}'`,
    forge: `insert into public.site_config (key, value, public) values ('t083_forged', '{}', true)`,
    reads: 'rows',
    ownerWrites: false,
  },
  {
    table: 'plan_tiers',
    seed: [], // 007 seeds the three tiers itself
    mine: `tier in ('free', 'trip', 'year')`,
    mutate: `price_cents = 0`,
    forge: `insert into public.plan_tiers (tier, ai_plans, grounded, price_cents) values ('free', 999, 999, 0) on conflict do nothing`,
    reads: 'public',
    ownerWrites: false,
  },
  {
    table: 'content_overrides',
    // 043 made status, review_by and author_note mandatory. The cycle row
    // is 047's widened layer check (T284): it must seed, and it is then held
    // to the same isolation as the dest row.
    seed: [
      { as: 'db', sql: `insert into public.content_overrides (layer, item_id, patch, status, review_by, author_note) values ('dest', 't083', '{"name": "Lisboa"}', 'temporary', now() + interval '14 days', 'Seeded by the row policy test.')` },
      { as: 'db', sql: `insert into public.content_overrides (layer, item_id, patch, status, review_by, author_note) values ('cycle', 't083', '{"name": "EuroVelo 6"}', 'temporary', now() + interval '14 days', 'Seeded by the row policy test.')` },
    ],
    mine: `item_id = 't083'`,
    mutate: `patch = '{"name": "tampered"}'`,
    forge: `insert into public.content_overrides (layer, item_id, patch, status, review_by, author_note) values ('dest', 't083_forged', '{}', 'temporary', now(), 'Forged by the row policy test.')`,
    reads: 'public',
    ownerWrites: false,
  },

  // -------------------------------------------------------------------------
  // 052 to 060 (T1078, register row T1070-c). Seeded after the friendships
  // and co-planner fixtures above, which make THIRD the victim's accepted
  // friend: inviting into a group or a list needs that.
  // -------------------------------------------------------------------------
  {
    // 054: the owner's chats only; anon has no grant at all.
    table: 'ask_chats',
    seed: [{ as: 'victim', sql: `insert into public.ask_chats (user_id, chat_id, title, turns) values ('${VICTIM}', 't1078chat', 'Lisbon in May', '[{"q": "Where to eat?"}]')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `title = 'tampered'`,
    forge: `insert into public.ask_chats (user_id, chat_id, title) values ('${VICTIM}', 't1078forged', 'forged')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 065 (T1104): the owner's synced things only; anon has no grant at all.
    table: 'account_things',
    seed: [{ as: 'victim', sql: `insert into public.account_things (user_id, kind, item_id, body) values ('${VICTIM}', 'kept', 't1104kept', '{"id": "t1104kept", "name": "Porto"}')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `body = '{"name": "tampered"}'`,
    forge: `insert into public.account_things (user_id, kind, item_id, body) values ('${VICTIM}', 'journey', 't1104forged', '{}')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 060: the owner reads and writes their switches; no delete policy.
    table: 'email_prefs',
    seed: [{ as: 'victim', sql: `insert into public.email_prefs (user_id, trip_reminders, lang) values ('${VICTIM}', true, 'nl')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `price_drops = true`,
    forge: `insert into public.email_prefs (user_id, trip_reminders) values ('${VICTIM}', false) on conflict (user_id) do update set trip_reminders = false`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 060: written by the notify function (service role) only; the owner reads.
    table: 'email_log',
    seed: [{ as: 'db', sql: `insert into public.email_log (user_id, kind, ref) values ('${VICTIM}', 'trip_reminder', '${PLAN}')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `ref = 'tampered'`,
    forge: `insert into public.email_log (user_id, kind, ref) values ('${VICTIM}', 'price_drop', 'forged')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 073 (T1205): saved through price_alert_save only; the owner reads and deletes.
    table: 'price_alerts',
    seed: [{ as: 'victim', sql: `select public.price_alert_save('place', 'dest:LIS', 'Lisbon', '{"stops":[{"id":"LIS","cc":"PT","nights":3}],"month":5,"adults":2,"bed":"hotel3"}'::jsonb, 0.10, 'nl', 'alerts-v1')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `drop_share = 0.20`,
    forge: `insert into public.price_alerts (user_id, kind, ref, label, spec, drop_share, expires_at) values ('${VICTIM}', 'place', 'dest:BCN', 'Forged', '{"stops":[]}', 0.05, now() + interval '1 day')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 073 (T1205): the double opt-in, written by definer functions only; the owner reads.
    table: 'price_alert_consent',
    seed: [{ as: 'db', sql: `insert into public.price_alert_consent (user_id, lang) values ('${VICTIM}', 'nl') on conflict (user_id) do nothing` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `confirmed_at = now()`,
    forge: `insert into public.price_alert_consent (user_id, confirmed_at) values ('${VICTIM}', now()) on conflict (user_id) do update set confirmed_at = now()`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 056: the owner, or an accepted friend (asserted in section 4), reads it.
    table: 'friend_visibility',
    seed: [{ as: 'victim', sql: `insert into public.friend_visibility (user_id, show_saves) values ('${VICTIM}', true)` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `show_countries = false`,
    forge: `insert into public.friend_visibility (user_id, show_saves) values ('${VICTIM}', false) on conflict (user_id) do update set show_saves = false`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 058: the owner's payment link; co-members get it through group_pay_links.
    table: 'pay_links',
    seed: [{ as: 'victim', sql: `insert into public.pay_links (user_id, url) values ('${VICTIM}', 'https://pay.example.test/victim')` }],
    mine: `user_id = '${VICTIM}'`,
    mutate: `url = 'https://attacker.example.test/'`,
    forge: `insert into public.pay_links (user_id, url) values ('${VICTIM}', 'https://attacker.example.test/') on conflict (user_id) do update set url = 'https://attacker.example.test/'`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 057: written through ask_to_join and answer_join_request only, read by
    // the two people a request names. THIRD asks to join the victim's
    // friends-visible trip, so the RPC is the positive control.
    table: 'trip_join_requests',
    seed: [
      { as: 'victim', sql: `insert into public.trip_plans (id, user_id, label, visibility) values ('${PLAN2}', '${VICTIM}', 'victim friends trip', 'friends')` },
      { as: 'third', sql: `select public.ask_to_join('${PLAN2}')` },
    ],
    mine: `owner_id = '${VICTIM}'`,
    mutate: `created_at = now()`,
    forge: `insert into public.trip_join_requests (trip_plan_id, requester_id, owner_id) values ('${PLAN2}', '${PLAIN}', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 055: the owner, joined and invited members read; the owner edits.
    table: 'group_trips',
    seed: [{ as: 'victim', sql: `insert into public.group_trips (id, title) values ('${GROUP}', 'Porto weekend')` }],
    mine: `owner_id = '${VICTIM}'`,
    mutate: `title = 'tampered'`,
    forge: `insert into public.group_trips (owner_id, title) values ('${VICTIM}', 'forged')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 055: the owner invites an accepted friend, the invitee says yes. The
    // owner's own joined row comes from the insert trigger.
    table: 'group_trip_members',
    seed: [
      { as: 'victim', sql: `insert into public.group_trip_members (group_id, user_id, invited_by, status) values ('${GROUP}', '${THIRD}', '${VICTIM}', 'invited')` },
      { as: 'third', sql: `update public.group_trip_members set status = 'joined', responded_at = now() where group_id = '${GROUP}' and user_id = '${THIRD}'` },
    ],
    mine: `group_id = '${GROUP}'`,
    mutate: `status = 'joined'`,
    forge: `insert into public.group_trip_members (group_id, user_id, invited_by, status) values ('${GROUP}', '${PLAIN}', '${VICTIM}', 'invited')`,
    reads: 'private',
    ownerWrites: false, // only the invitee answers
  },
  {
    table: 'group_trip_options',
    seed: [
      { as: 'victim', sql: `insert into public.group_trip_options (id, group_id, kind, start_date, end_date) values ('${OPT_WHEN}', '${GROUP}', 'when', '2027-05-01', '2027-05-04')` },
      { as: 'victim', sql: `insert into public.group_trip_options (id, group_id, kind, destination_id) values ('${OPT_WHERE}', '${GROUP}', 'where', 'd:porto')` },
    ],
    mine: `group_id = '${GROUP}'`,
    mutate: `created_at = now()`,
    forge: `insert into public.group_trip_options (group_id, kind, destination_id, created_by) values ('${GROUP}', 'where', 'd:forged', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false, // no update policy: options are added and removed
  },
  {
    table: 'group_trip_votes',
    seed: [{ as: 'victim', sql: `insert into public.group_trip_votes (group_id, kind, user_id, option_id) values ('${GROUP}', 'when', '${VICTIM}', '${OPT_WHEN}')` }],
    mine: `group_id = '${GROUP}'`,
    mutate: `created_at = now()`,
    forge: `insert into public.group_trip_votes (group_id, kind, user_id, option_id) values ('${GROUP}', 'where', '${VICTIM}', '${OPT_WHERE}')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 055: your own maximum and nobody else's, a joined co-member included
    // (asserted in section 4).
    table: 'group_trip_budgets',
    seed: [{ as: 'victim', sql: `insert into public.group_trip_budgets (group_id, user_id, max_trip) values ('${GROUP}', '${VICTIM}', 900)` }],
    mine: `group_id = '${GROUP}' and user_id = '${VICTIM}'`,
    mutate: `max_trip = 1`,
    forge: `insert into public.group_trip_budgets (group_id, user_id, max_trip) values ('${GROUP}', '${VICTIM}', 5) on conflict (group_id, user_id) do update set max_trip = 5`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 058: split among joined members only; nobody edits a logged expense.
    table: 'group_trip_expenses',
    seed: [{ as: 'victim', sql: `insert into public.group_trip_expenses (group_id, paid_by, amount_cents, description, split_among) values ('${GROUP}', '${VICTIM}', 12000, 'Apartment deposit', array['${VICTIM}', '${THIRD}']::uuid[])` }],
    mine: `group_id = '${GROUP}'`,
    mutate: `amount_cents = 1`,
    forge: `insert into public.group_trip_expenses (group_id, paid_by, amount_cents, split_among, created_by) values ('${GROUP}', '${VICTIM}', 1, array['${VICTIM}']::uuid[], '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    table: 'group_trip_settlements',
    seed: [{ as: 'victim', sql: `insert into public.group_trip_settlements (group_id, from_user, to_user, amount_cents) values ('${GROUP}', '${VICTIM}', '${THIRD}', 6000)` }],
    mine: `group_id = '${GROUP}'`,
    mutate: `amount_cents = 1`,
    forge: `insert into public.group_trip_settlements (group_id, from_user, to_user, amount_cents, created_by) values ('${GROUP}', '${VICTIM}', '${THIRD}', 1, '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 059: the owner and the members read; the owner renames.
    table: 'shared_lists',
    seed: [{ as: 'victim', sql: `insert into public.shared_lists (id, name) values ('${LIST}', 'Summer ideas')` }],
    mine: `owner_id = '${VICTIM}'`,
    mutate: `name = 'tampered'`,
    forge: `insert into public.shared_lists (owner_id, name) values ('${VICTIM}', 'forged')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    table: 'shared_list_members',
    seed: [{ as: 'victim', sql: `insert into public.shared_list_members (list_id, user_id, added_by) values ('${LIST}', '${THIRD}', '${VICTIM}')` }],
    mine: `list_id = '${LIST}'`,
    mutate: `created_at = now()`,
    forge: `insert into public.shared_list_members (list_id, user_id, added_by) values ('${LIST}', '${PLAIN}', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false, // update is revoked: members are added and removed
  },
  {
    table: 'shared_list_items',
    seed: [{ as: 'victim', sql: `insert into public.shared_list_items (id, list_id, item_key, name) values ('${ITEM}', '${LIST}', 'dest:lisbon', 'Lisbon')` }],
    mine: `list_id = '${LIST}'`,
    mutate: `note = 'tampered'`,
    forge: `insert into public.shared_list_items (list_id, item_key, name, added_by) values ('${LIST}', 'dest:forged', 'forged', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    table: 'shared_list_votes',
    seed: [{ as: 'victim', sql: `insert into public.shared_list_votes (item_id, list_id, user_id) values ('${ITEM}', '${LIST}', '${VICTIM}')` }],
    mine: `list_id = '${LIST}'`,
    mutate: `created_at = now()`,
    forge: `insert into public.shared_list_votes (item_id, list_id, user_id) values ('${ITEM}', '${LIST}', '${PLAIN}')`,
    reads: 'private',
    ownerWrites: false, // update is revoked: a vote is cast or withdrawn
  },
  // -------------------------------------------------------------------------
  // 078 to 087, the circles and the seats (C4, 2026-12-25). Seeded after the
  // friendships fixture: a circle takes accepted friends only. Section 4 says
  // what a joined member and somebody who is only invited may see.
  // -------------------------------------------------------------------------
  {
    // 078: the owner's; who is in it or invited reads it, only the owner edits.
    table: 'circles',
    seed: [
      { as: 'victim', sql: `insert into public.circles (id, name) values ('${CIRCLE}', 'Summer people')` },
    ],
    mine: `owner_id = '${VICTIM}'`,
    mutate: `name = 'tampered'`,
    forge: `insert into public.circles (owner_id, name) values ('${VICTIM}', 'forged')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 078: the owner invites an accepted friend, who says yes; the owner's own row comes from
    // a trigger. Each writes only their own row, so the control is the victim's airport.
    table: 'circle_members',
    seed: [
      { as: 'victim', sql: `insert into public.circle_members (circle_id, user_id, invited_by) values ('${CIRCLE}', '${THIRD}', '${VICTIM}')` },
      { as: 'third', sql: `update public.circle_members set status = 'joined', responded_at = now() where circle_id = '${CIRCLE}' and user_id = '${THIRD}'` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `home_airport = 'BRU'`,
    forge: `insert into public.circle_members (circle_id, user_id, invited_by, status) values ('${CIRCLE}', '${PLAIN}', '${VICTIM}', 'invited')`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // No update grant: a place is proposed and taken back.
    table: 'circle_proposals',
    seed: [
      { as: 'victim', sql: `insert into public.circle_proposals (id, circle_id, destination_id) values ('${PROPOSAL}', '${CIRCLE}', 'd:porto')` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `created_at = now()`,
    forge: `insert into public.circle_proposals (circle_id, destination_id, created_by) values ('${CIRCLE}', 'd:forged', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    table: 'circle_votes',
    seed: [
      { as: 'victim', sql: `insert into public.circle_votes (circle_id, proposal_id, value) values ('${CIRCLE}', '${PROPOSAL}', 1)` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `value = -1`,
    forge: `insert into public.circle_votes (circle_id, proposal_id, user_id, value) values ('${CIRCLE}', '${PROPOSAL}', '${VICTIM}', -1) on conflict (proposal_id, user_id) do update set value = -1`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    table: 'circle_availability',
    seed: [
      { as: 'victim', sql: `insert into public.circle_availability (circle_id, start_date, end_date) values ('${CIRCLE}', '2027-05-01', '2027-05-09')` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `end_date = '2027-05-20'`,
    forge: `insert into public.circle_availability (circle_id, user_id, start_date, end_date) values ('${CIRCLE}', '${VICTIM}', '2027-06-01', '2027-06-02')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 080: a private limit. Section 4 says that a joined member does not see it either.
    table: 'circle_budgets',
    seed: [
      { as: 'victim', sql: `insert into public.circle_budgets (circle_id, max_trip) values ('${CIRCLE}', 640)` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `max_trip = 1`,
    forge: `insert into public.circle_budgets (circle_id, user_id, max_trip) values ('${CIRCLE}', '${VICTIM}', 99999) on conflict (circle_id, user_id) do update set max_trip = 99999`,
    reads: 'private',
    ownerWrites: true,
  },
  {
    // 083: a seat for somebody without an account; claimed through a function only.
    table: 'circle_seats',
    seed: [
      { as: 'victim', sql: `insert into public.circle_seats (circle_id, name) values ('${CIRCLE}', 'Lena')` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `name = 'tampered'`,
    forge: `insert into public.circle_seats (circle_id, name, created_by) values ('${CIRCLE}', 'forged', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 083: the same for a group trip.
    table: 'group_trip_seats',
    seed: [
      { as: 'victim', sql: `insert into public.group_trip_seats (group_id, name) values ('${GROUP}', 'Lena')` },
    ],
    mine: `group_id = '${GROUP}'`,
    mutate: `name = 'tampered'`,
    forge: `insert into public.group_trip_seats (group_id, name, created_by) values ('${GROUP}', 'forged', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 086: a yes to one version of the travel style; a new yes is a new row.
    table: 'circle_style_ok',
    seed: [
      { as: 'victim', sql: `insert into public.circle_style_ok (circle_id, style_rev) values ('${CIRCLE}', 1)` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `style_rev = 9`,
    forge: `insert into public.circle_style_ok (circle_id, user_id, style_rev) values ('${CIRCLE}', '${VICTIM}', 9) on conflict (circle_id, user_id) do update set style_rev = 9`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    table: 'circle_notes',
    seed: [
      { as: 'victim', sql: `insert into public.circle_notes (circle_id, step, body) values ('${CIRCLE}', 'when', 'Not in the school holidays')` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `body = 'tampered'`,
    forge: `insert into public.circle_notes (circle_id, step, author, body) values ('${CIRCLE}', 'when', '${VICTIM}', 'forged')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    // 087: written and taken back, never changed.
    table: 'circle_messages',
    seed: [
      { as: 'victim', sql: `insert into public.circle_messages (id, circle_id, body) values ('${MESSAGE}', '${CIRCLE}', 'Who books the boat?')` },
    ],
    mine: `circle_id = '${CIRCLE}'`,
    mutate: `body = 'tampered'`,
    forge: `insert into public.circle_messages (circle_id, author, body) values ('${CIRCLE}', '${VICTIM}', 'forged')`,
    reads: 'private',
    ownerWrites: false,
  },
  {
    table: 'circle_reactions',
    seed: [
      { as: 'victim', sql: `insert into public.circle_reactions (message_id) values ('${MESSAGE}')` },
    ],
    mine: `message_id = '${MESSAGE}'`,
    mutate: `created_at = now()`,
    forge: `insert into public.circle_reactions (message_id, user_id) values ('${MESSAGE}', '${VICTIM}')`,
    reads: 'private',
    ownerWrites: false,
  },
];

function runTests(bin) {
  let work = null;
  try {
    psqlRun(bin, 'postgres', ['-c', `drop database if exists ${TEST_DB} with (force)`]);
    psql(bin, 'postgres', ['-c', `create database ${TEST_DB}`]);

    work = mkdtempSync(join(tmpdir(), 'carta-t083-'));
    const stubFile = join(work, 'stubs.sql');
    writeFileSync(stubFile, STUBS, 'utf8');
    psql(bin, TEST_DB, ['-f', stubFile]);
    // supabase/schema.sql is the base the live project was created from
    // (saved_trips, user_settings); there is no 001. 056 joins user_settings,
    // so the stack does not apply without it (T1070).
    psql(bin, TEST_DB, ['-f', resolve(migrations, '../schema.sql')]);

    const applyFile = (label, file) => {
      const r = psqlRun(bin, TEST_DB, ['-f', file]);
      check(`migration applied: ${label}`, r.ok, firstError(r.err));
      if (!r.ok) throw new Error(`${label} failed: ${r.err.trim()}`);
      return r;
    };

    // Every migration in the directory, in numeric order. No list to keep.
    // The NNN_name_down.sql files (055 on) undo their migration and are
    // skipped (T1070): applied in the stack they would drop the very tables
    // this run must probe.
    const files = readdirSync(migrations)
      .filter((f) => /^\d{3}_.*\.sql$/.test(f) && !/_down\.sql$/.test(f))
      .sort((a, b) => Number(a.slice(0, 3)) - Number(b.slice(0, 3)));
    check('the migrations directory was found and is not empty', files.length > 0, migrations);
    if (files.length === 0) throw new Error(`no migrations in ${migrations}`);

    console.log(`  Applying ${files.length} migrations from ${migrations}:`);
    for (const name of files) {
      const file = resolve(migrations, name);
      applyFile(name, file);
    }

    for (const [id, email] of [[VICTIM, 'victim@example.test'],
      [PLAIN, 'plain@example.test'], [THIRD, 'third@example.test']]) {
      psql(bin, TEST_DB, ['-c', `insert into auth.users (id, email) values ('${id}', '${email}')`]);
    }

    // ---------------------------------------------------------------------
    // Who is asking. PostgREST sets the role and request.jwt.claims; the
    // auth.uid() stub reads the same setting, so a policy sees exactly what
    // it sees live.
    // ---------------------------------------------------------------------
    const claimsSql = (claims) => `set request.jwt.claims = '${JSON.stringify(claims).replace(/'/g, "''")}'`;
    const WHO = {
      victim: { role: 'authenticated', claims: { sub: VICTIM, role: 'authenticated', aal: 'aal1' } },
      plain: { role: 'authenticated', claims: { sub: PLAIN, role: 'authenticated', aal: 'aal1' } },
      third: { role: 'authenticated', claims: { sub: THIRD, role: 'authenticated', aal: 'aal1' } },
      invited: { role: 'authenticated', claims: { sub: INVITED, role: 'authenticated', aal: 'aal1' } },
      anon: { role: 'anon', claims: { role: 'anon' } },
      service: { role: 'service_role', claims: { role: 'service_role' } },
    };
    /** Run one statement as a given caller. Never throws. */
    const runAs = (who, sql) => {
      if (who === 'db') {
        const r = psqlRun(bin, TEST_DB, ['-At', '-c', sql]);
        return { ok: r.ok, out: r.out.trim(), err: r.err.trim() };
      }
      const w = WHO[who];
      const r = psqlRun(bin, TEST_DB, ['-At', '-c', `set role ${w.role}`, '-c', claimsSql(w.claims), '-c', sql]);
      return { ok: r.ok, out: r.out.trim(), err: r.err.trim() };
    };
    const countAs = (who, table, pred) => runAs(who, `select count(*) from public.${table} where ${pred}`);
    const affectedAs = (who, sql) => runAs(who, `with r as (${sql} returning 1) select count(*) from r`);
    const denied = (r) => !r.ok && /permission denied|violates row-level security|row-level security policy/i.test(r.err);
    /** Nothing happened: zero rows touched, or the statement was refused. */
    const nothing = (r) => (r.ok && r.out === '0') || denied(r);
    const describe = (r) => (r.ok ? `returned ${r.out.slice(0, 80)}` : firstError(r.err));
    /** The victim's rows as the database owner, which bypasses RLS. */
    const snapshot = (table, pred) => scalar(bin, TEST_DB,
      `select count(*) || ':' || md5(coalesce(string_agg(t::text, '|' order by t::text), '')) from public.${table} t where ${pred}`);

    // ---------------------------------------------------------------------
    // Discovery.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  Discovering the tables and policies from the catalogue:');
    const tables = JSON.parse(scalar(bin, TEST_DB, `
      select coalesce(json_agg(json_build_object(
        'name', c.relname,
        'rls', c.relrowsecurity,
        'forced', c.relforcerowsecurity,
        'policies', (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)
      ) order by c.relname), '[]'::json)
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')`) || '[]');
    const policies = JSON.parse(scalar(bin, TEST_DB, `
      select coalesce(json_agg(json_build_object(
        'table', tablename, 'name', policyname, 'cmd', cmd, 'permissive', permissive,
        'roles', roles, 'qual', qual, 'check', with_check
      ) order by tablename, policyname), '[]'::json)
      from pg_policies where schemaname = 'public'`) || '[]');

    check(`discovery found at least ${MIN_TABLES} tables in public`, tables.length >= MIN_TABLES, `found ${tables.length}`);
    check(`discovery found at least ${MIN_POLICIES} policies`, policies.length >= MIN_POLICIES, `found ${policies.length}`);
    if (tables.length === 0 || policies.length === 0) {
      throw new Error('discovery found nothing; every later assertion would be vacuous');
    }
    const withPolicies = tables.filter((t) => t.policies > 0);
    const closed = tables.filter((t) => t.policies === 0);
    console.log(`  note  ${tables.length} tables: ${withPolicies.length} with policies, ${closed.length} closed (RLS on, no policy); ${policies.length} policies`);

    // ---------------------------------------------------------------------
    // 1. Catalogue properties, every table.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  Every table in public has row level security on:');
    const rlsOff = tables.filter((t) => !t.rls).map((t) => t.name);
    check('row level security is enabled on every table', rlsOff.length === 0, rlsOff.join(', '));

    const openWrites = policies
      .filter((p) => p.cmd !== 'SELECT')
      .filter((p) => /^\s*true\s*$/i.test(p.qual || '') || /^\s*true\s*$/i.test(p.check || ''))
      .map((p) => `${p.table}.${p.name} (${p.cmd})`);
    check('no write policy is unconditional', openWrites.length === 0, openWrites.join(', '));

    // Every function a policy calls must be executable by the roles the
    // policy applies to, or the policy answers 42501 instead of a row
    // decision (011's fault, repaired by 012 and 023). The names are taken
    // from the deparsed expressions and matched against pg_proc in public;
    // builtins and auth.uid() are not in public and fall out on their own.
    const publicFns = JSON.parse(scalar(bin, TEST_DB, `
      select coalesce(json_object_agg(proname, json_build_object('anon', a, 'authenticated', u)), '{}'::json)
      from (
        select p.proname,
               bool_and(has_function_privilege('anon', p.oid, 'execute')) as a,
               bool_and(has_function_privilege('authenticated', p.oid, 'execute')) as u
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public'
         group by p.proname
      ) s`) || '{}');
    // A policy runs only for a role that holds the grant the statement needs:
    // 078 to 087 take every grant on the circle tables from anon, so there a
    // visitor is refused before any policy is read. Read from the catalogue
    // and not listed by hand: give anon the grant back and this fails.
    const grantsOn = () => JSON.parse(scalar(bin, TEST_DB, `
      select json_object_agg(c.relname, (
        select json_object_agg(r, json_build_object(
          'SELECT', has_any_column_privilege(r, c.oid, 'select'), 'INSERT', has_any_column_privilege(r, c.oid, 'insert'),
          'UPDATE', has_any_column_privilege(r, c.oid, 'update'), 'DELETE', has_table_privilege(r, c.oid, 'delete')))
          from unnest(array['anon', 'authenticated']) r))
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p')`));
    const findUncallable = (held) => {
      const uncallable = [];
      for (const p of policies) {
        const text = `${p.qual || ''} ${p.check || ''}`;
        const names = new Set([...text.matchAll(/(?<![\w.])(?:public\.)?([a-z_][a-z0-9_]*)\s*\(/g)].map((m) => m[1]));
        const roles = String(p.roles || '').replace(/[{}]/g, '').split(',').filter(Boolean);
        const applies = roles.length === 0 || roles.includes('public') ? ['anon', 'authenticated']
          : roles.filter((r) => r === 'anon' || r === 'authenticated');
        for (const name of names) {
          const grants = publicFns[name];
          if (!grants) continue;
          for (const role of applies) {
            const may = held[p.table]?.[role] || {};
            const runs = p.cmd === 'ALL' ? Object.values(may).some(Boolean) : may[p.cmd];
            if (runs && !grants[role]) uncallable.push({ policy: `${p.table}.${p.name}`, fn: name, role });
          }
        }
      }
      return uncallable;
    };
    const held = grantsOn();
    const uncallable = findUncallable(held);
    const isKnown = (u) => KNOWN_UNCALLABLE.some((k) => (k.policy
      ? k.policy === u.policy && k.fn === u.fn
      : k.fn === u.fn && k.role === u.role));
    const fresh = uncallable.filter((u) => !isKnown(u)).map((u) => `${u.policy} calls ${u.fn}, which ${u.role} cannot execute`);
    check('every function a policy calls is executable by the roles the policy applies to (beyond the known entries)',
      fresh.length === 0, fresh.join('; '));
    // The control: with the grant back, the policies of the circles are named,
    // for the visitor and for nobody else. Compared with the list from before
    // the grant, so another fault is reported above and does not fail this too.
    const named = (u) => `${u.policy} ${u.fn} ${u.role}`;
    const alreadyThere = new Set(uncallable.map(named));
    psql(bin, TEST_DB, ['-c', 'grant select on public.circles to anon']);
    const opened = findUncallable(grantsOn()).filter((u) => !alreadyThere.has(named(u)));
    psql(bin, TEST_DB, ['-c', 'revoke select on public.circles from anon']);
    check('a grant to anon on a table whose policy calls a closed function is caught',
      opened.length === 1 && opened[0].policy === 'circles.circles_select' && opened[0].role === 'anon', JSON.stringify(opened));
    for (const k of KNOWN_UNCALLABLE) {
      const still = uncallable.some((u) => (k.policy
        ? u.policy === k.policy && u.fn === k.fn
        : u.fn === k.fn && u.role === k.role));
      const who = k.policy || `a policy calling ${k.fn} for ${k.role}`;
      check(`known: ${who} still lacks a grant (${k.row}); delete the entry once repaired`, still,
        `${who} is no longer uncallable: remove it from KNOWN_UNCALLABLE`);
    }

    const fixtureOf = new Map(FIXTURES.map((f) => [f.table, f]));
    const unfixtured = withPolicies.filter((t) => !fixtureOf.has(t.name)).map((t) => t.name);
    const freshUnfixtured = unfixtured.filter((n) => !KNOWN_UNFIXTURED.includes(n));
    check('every table with policies has an isolation fixture in this script (beyond the known entries)',
      freshUnfixtured.length === 0, `add a fixture for: ${freshUnfixtured.join(', ')}`);
    const staleKnown = KNOWN_UNFIXTURED.filter((n) => !unfixtured.includes(n));
    check(`the ${KNOWN_UNFIXTURED.length} known unfixtured tables (T1070-c) still exist and still lack a fixture`,
      staleKnown.length === 0, `remove from KNOWN_UNFIXTURED: ${staleKnown.join(', ')}`);
    const stale = FIXTURES.filter((f) => !tables.some((t) => t.name === f.table)).map((f) => f.table);
    check('every fixture names a table that exists', stale.length === 0, stale.join(', '));
    const fixturedButClosed = FIXTURES.filter((f) => closed.some((t) => t.name === f.table)).map((f) => f.table);
    check('no fixture names a table that has no policies (a policy was dropped, or the fixture is misplaced)',
      fixturedButClosed.length === 0, fixturedButClosed.join(', '));

    // ---------------------------------------------------------------------
    // 2. Closed tables: RLS on and no policy admits nobody. Probed, not
    //    trusted, for both client roles.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  The closed tables admit neither a signed-in user nor a visitor:');
    check('at least one table is closed', closed.length > 0, 'ai_usage, admin_users, edge_errors and the rest are expected here');
    for (const t of closed) {
      for (const who of ['plain', 'anon']) {
        const read = runAs(who, `select count(*) from public.${t.name}`);
        check(`${t.name}: ${who} reads nothing`, (read.ok && read.out === '0') || denied(read), describe(read));
        const ins = runAs(who, `insert into public.${t.name} default values`);
        // Any refusal will do: a missing grant, a policy, or a not-null
        // column the attacker cannot satisfy. What may not happen is a row.
        check(`${t.name}: ${who} cannot insert`, !ins.ok, describe(ins));
      }
    }

    // ---------------------------------------------------------------------
    // 3. Isolation, one fixture per table with policies.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  Seeding the victim\'s rows through the policies (the positive control):');
    for (const f of FIXTURES) {
      for (const s of f.seed) {
        const r = runAs(s.as, s.sql);
        check(`${f.table}: ${s.as} seeds a row`, r.ok, firstError(r.err));
      }
      const seen = countAs('victim', f.table, f.mine);
      if (f.reads === 'rows') {
        // The owner of a site_config row is the admin; a signed-in user
        // sees only the public rows, which is asserted below.
        continue;
      }
      check(`${f.table}: the victim sees their own rows`, seen.ok && Number(seen.out) > 0, describe(seen));
      if (f.ownerWrites) {
        const upd = affectedAs('victim', `update public.${f.table} set ${f.mutate} where ${f.mine}`);
        check(`${f.table}: the victim can update their own row`, upd.ok && Number(upd.out) > 0, describe(upd));
      }
    }

    console.log('');
    console.log('  A second signed-in user and a visitor get nothing from the victim\'s rows:');
    let covered = 0;
    // Tables anon holds SELECT on. For those, a signed-out read reaches the
    // policies, so it must SUCCEED with no rows: a 42501 there is the 011
    // fault (a policy calling a function anon cannot execute), which is what
    // 063 repaired for the group and shared list tables (T1070-d). Where the
    // grant itself is revoked (013, 039, 054), the refusal is the grant's and
    // is the right answer.
    const anonSelects = new Set(JSON.parse(scalar(bin, TEST_DB, `
      select coalesce(json_agg(c.relname), '[]'::json)
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p')
         and has_table_privilege('anon', c.oid, 'select')`) || '[]'));
    let anonClean = 0;
    for (const f of FIXTURES) {
      const before = snapshot(f.table, f.mine);
      check(`${f.table}: the fixture left rows to protect`, !before.startsWith('0:'), before);
      for (const who of ['plain', 'anon']) {
        const read = countAs(who, f.table, f.mine);
        if (f.reads === 'public') {
          check(`${f.table}: ${who} can read the catalogue rows`, read.ok && Number(read.out) > 0, describe(read));
        } else if (f.reads === 'rows') {
          const vis = countAs(who, f.table, f.visible);
          check(`${f.table}: ${who} sees only the public row`,
            read.ok && read.out === '1' && vis.ok && vis.out === '1', `${describe(read)} / ${describe(vis)}`);
        } else if (who === 'anon' && anonSelects.has(f.table)) {
          // anon holds the grant, so the policies decide: zero rows, no error.
          check(`${f.table}: ${who} reads zero rows without an error (the policies answer, not a 42501)`,
            read.ok && read.out === '0', describe(read));
          if (read.ok && read.out === '0') anonClean += 1;
        } else if (who === 'anon') {
          // A visitor may be stopped by a revoked grant before any policy
          // runs (013, 039 revoke select from anon). Either answer is
          // "nothing"; what may not come back is a row.
          check(`${f.table}: ${who} sees none of the victim's rows`, (read.ok && read.out === '0') || denied(read), describe(read));
        } else {
          // A signed-in user's read must SUCCEED with no rows. A 42501 here
          // is the 011 fault: a policy calling something the caller cannot
          // execute, which breaks the owner's own reads too.
          check(`${f.table}: ${who} sees none of the victim's rows`, read.ok && read.out === '0', describe(read));
        }
        const upd = affectedAs(who, `update public.${f.table} set ${f.mutate} where ${f.mine}`);
        check(`${f.table}: ${who} cannot update them`, nothing(upd), describe(upd));
        const del = affectedAs(who, `delete from public.${f.table} where ${f.mine}`);
        check(`${f.table}: ${who} cannot delete them`, nothing(del), describe(del));
        const forge = runAs(who, f.forge);
        check(`${f.table}: ${who} cannot insert in the victim's name`, !forge.ok, describe(forge));
      }
      const after = snapshot(f.table, f.mine);
      check(`${f.table}: the victim's rows are unchanged afterwards`, after === before, `${before} -> ${after}`);
      covered += 1;
    }
    // Not vacuous: the eleven tables whose policies call group_role,
    // group_all_joined or shared_list_role (055, 058, 059) are among the
    // clean signed-out reads, so the 063 repair is what this measured.
    const helperTables = ['group_trips', 'group_trip_members', 'group_trip_options', 'group_trip_votes',
      'group_trip_budgets', 'group_trip_expenses', 'group_trip_settlements',
      'shared_lists', 'shared_list_members', 'shared_list_items', 'shared_list_votes'];
    const notClean = helperTables.filter((t) => !anonSelects.has(t));
    check(`a signed-out read of each of the ${helperTables.length} group trip and shared list tables reached the policies (anon holds SELECT)`,
      notClean.length === 0, notClean.join(', '));
    console.log(`  note  ${anonClean} fixture tables answer a signed-out read with zero rows and no error`);

    // ---------------------------------------------------------------------
    // 4. Admissions the design makes on purpose. Without these the suite
    //    could pass against a database that denies everyone everything.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  What the design admits on purpose is admitted:');
    const coplan = countAs('third', 'trip_plans', `id = '${PLAN}'`);
    check('an accepted co-planner sees the trip they were invited to', coplan.ok && coplan.out === '1', describe(coplan));
    const coplanStops = countAs('third', 'trip_plan_stops', `trip_plan_id = '${PLAN}'`);
    check('and its stops', coplanStops.ok && Number(coplanStops.out) > 0, describe(coplanStops));
    const coplanDel = affectedAs('third', `delete from public.trip_plans where id = '${PLAN}'`);
    check('but cannot delete it (020: deleting stays the owner\'s alone)', nothing(coplanDel), describe(coplanDel));
    const friendProfile = countAs('third', 'profiles', `user_id = '${VICTIM}'`);
    check('a friend sees the victim\'s profile', friendProfile.ok && friendProfile.out === '1', describe(friendProfile));
    const strangerProfile = countAs('plain', 'profiles', `user_id = '${VICTIM}'`);
    check('a stranger does not', strangerProfile.ok && strangerProfile.out === '0', describe(strangerProfile));
    const ownProfile = countAs('plain', 'profiles', `user_id = '${PLAIN}'`);
    check('everyone sees their own profile', ownProfile.ok && ownProfile.out === '1', describe(ownProfile));
    const friendLink = countAs('third', 'friendships', `requester_id = '${VICTIM}'`);
    check('the addressee sees the friendship row', friendLink.ok && friendLink.out === '1', describe(friendLink));
    // The invite seed above proves the owner CAN invite a friend (046). This
    // proves the friendship arm still bites: the same owner, on the same plan,
    // cannot invite somebody who is not an accepted friend, and the refusal
    // is the policy's (a row-level security violation), not a 42501 on a
    // function the caller cannot execute.
    const strangerInvite = runAs('victim', `insert into public.trip_collaborators (trip_plan_id, user_id, invited_by) values ('${PLAN}', '${PLAIN}', '${VICTIM}')`);
    check('the owner cannot invite somebody who is not a friend (020, 046)',
      !strangerInvite.ok && /row-level security/i.test(strangerInvite.err), describe(strangerInvite));

    // 052 to 060 (T1078): what a friend, a co-member and a requester may see.
    const friendVis = countAs('third', 'friend_visibility', `user_id = '${VICTIM}'`);
    check('an accepted friend reads the victim\'s sharing switches (056)', friendVis.ok && friendVis.out === '1', describe(friendVis));
    const requesterSees = countAs('third', 'trip_join_requests', `owner_id = '${VICTIM}' and requester_id = '${THIRD}'`);
    check('the requester sees their own join request (057)', requesterSees.ok && requesterSees.out === '1', describe(requesterSees));
    for (const [table, n] of [['group_trips', 1], ['group_trip_members', 2], ['group_trip_options', 2],
      ['group_trip_votes', 1], ['group_trip_expenses', 1], ['group_trip_settlements', 1]]) {
      const r = countAs('third', table, table === 'group_trips' ? `id = '${GROUP}'` : `group_id = '${GROUP}'`);
      check(`a joined co-member reads the group's ${table} (055, 058)`, r.ok && r.out === String(n), describe(r));
    }
    const coBudget = countAs('third', 'group_trip_budgets', `group_id = '${GROUP}' and user_id = '${VICTIM}'`);
    check('but never the victim\'s budget, even as a joined co-member (055)', coBudget.ok && coBudget.out === '0', describe(coBudget));
    const band = runAs('third', `select coalesce(band_top::text, 'null') || '/' || members_set || '/' || members from public.group_trip_band('${GROUP}')`);
    check('and the band hides one member\'s number while fewer than three have set one', band.ok && band.out === 'null/1/2', describe(band));
    const coVote = affectedAs('third', `update public.group_trip_votes set created_at = now() where group_id = '${GROUP}' and user_id = '${VICTIM}'`);
    check('a co-member cannot change the victim\'s vote', nothing(coVote), describe(coVote));
    const plainOracle = runAs('plain', `select public.group_all_joined('${GROUP}', array['${VICTIM}']::uuid[])`);
    check('a stranger learns nothing from group_all_joined about who is in the group (063)',
      plainOracle.ok && plainOracle.out === 'f', describe(plainOracle));
    const memberOracle = runAs('third', `select public.group_all_joined('${GROUP}', array['${VICTIM}', '${THIRD}']::uuid[])`);
    check('while a joined member, who reads the roster anyway, gets the answer', memberOracle.ok && memberOracle.out === 't', describe(memberOracle));
    for (const [table, n] of [['shared_lists', 1], ['shared_list_members', 2], ['shared_list_items', 1], ['shared_list_votes', 1]]) {
      const r = countAs('third', table, table === 'shared_lists' ? `id = '${LIST}'` : `list_id = '${LIST}'`);
      check(`a list member reads the list's ${table} (059)`, r.ok && r.out === String(n), describe(r));
    }
    const memberNote = affectedAs('third', `update public.shared_list_items set note = 'Go in May' where id = '${ITEM}'`);
    check('and may write the note on an item (059)', memberNote.ok && memberNote.out === '1', describe(memberNote));
    for (const fn of [`group_role('${GROUP}')`, `shared_list_role('${LIST}')`]) {
      const r = runAs('anon', `select coalesce(public.${fn}, 'null')`);
      check(`a visitor may call ${fn.split('(')[0]} and learns nothing from it (063)`, r.ok && r.out === 'null', describe(r));
    }

    // 078 to 087 (C4): a joined member reads the circle; somebody who is only
    // invited sees which circle it is and their own row, and nothing of the
    // people in it.
    psql(bin, TEST_DB, ['-c', `insert into auth.users (id, email) values ('${INVITED}', 'invited@example.test')`,
      '-c', `insert into public.friendships (requester_id, addressee_id, status) values ('${VICTIM}', '${INVITED}', 'accepted')`]);
    const invite = runAs('victim', `insert into public.circle_members (circle_id, user_id, invited_by) values ('${CIRCLE}', '${INVITED}', '${VICTIM}')`);
    check('the owner of a circle invites a second friend (078)', invite.ok, describe(invite));
    const inCircle = (table) => (table === 'circles' ? `id = '${CIRCLE}'`
      : table === 'circle_reactions' ? `message_id = '${MESSAGE}'` : `circle_id = '${CIRCLE}'`);
    for (const [table, member, invited] of [['circles', 1, 1], ['circle_members', 3, 1], ['circle_proposals', 1, 0], ['circle_votes', 1, 0],
      ['circle_availability', 1, 0], ['circle_budgets', 0, 0], ['circle_seats', 1, 0], ['circle_style_ok', 1, 0], ['circle_notes', 1, 0],
      // Two messages: proposing a place writes a card in the chat.
      ['circle_messages', 2, 0], ['circle_reactions', 1, 0]]) {
      const m = countAs('third', table, inCircle(table));
      check(`a joined member reads ${member} of ${table}${member ? '' : ': the limit is private'}`, m.ok && m.out === String(member), describe(m));
      const i = countAs('invited', table, inCircle(table));
      check(`who is only invited reads ${invited} of ${table}`, i.ok && i.out === String(invited), describe(i));
    }
    const seat = countAs('third', 'group_trip_seats', `group_id = '${GROUP}'`);
    check('a joined co-member reads the seats of the group trip (083)', seat.ok && seat.out === '1', describe(seat));
    // Invited to the group trip too, only now: the checks above count two members.
    const groupInvite = runAs('victim', `insert into public.group_trip_members (group_id, user_id, invited_by, status) values ('${GROUP}', '${INVITED}', '${VICTIM}', 'invited')`);
    const groupSeen = countAs('invited', 'group_trips', `id = '${GROUP}'`);
    check('the owner invites the same friend to the group trip, who sees which trip it is (055)',
      groupInvite.ok && groupSeen.ok && groupSeen.out === '1', `${describe(groupInvite)} / ${describe(groupSeen)}`);
    const invitedSeat = countAs('invited', 'group_trip_seats', `group_id = '${GROUP}'`);
    check('who is only invited reads 0 of group_trip_seats', invitedSeat.ok && invitedSeat.out === '0', describe(invitedSeat));

    // The forge of the fixtures is refused for two reasons at once: the writer
    // is no member, and the name is not theirs. Here each reason stands alone,
    // so a policy that lost one of the two is caught. First the membership: an
    // outsider and somebody who is only invited, each in their own name.
    for (const [table, sql] of [
      ['circle_messages', `insert into public.circle_messages (circle_id, body) values ('${CIRCLE}', 'hello')`],
      ['circle_proposals', `insert into public.circle_proposals (circle_id, destination_id) values ('${CIRCLE}', 'd:lisbon')`],
      ['circle_votes', `insert into public.circle_votes (circle_id, proposal_id, value) values ('${CIRCLE}', '${PROPOSAL}', 1)`],
      ['circle_seats', `insert into public.circle_seats (circle_id, name) values ('${CIRCLE}', 'Tom')`],
      ['circle_notes', `insert into public.circle_notes (circle_id, step, body) values ('${CIRCLE}', 'when', 'hello')`],
      ['circle_availability', `insert into public.circle_availability (circle_id, start_date, end_date) values ('${CIRCLE}', '2027-06-01', '2027-06-02')`],
      ['circle_style_ok', `insert into public.circle_style_ok (circle_id, style_rev) values ('${CIRCLE}', 1)`],
      ['circle_reactions', `insert into public.circle_reactions (message_id) values ('${MESSAGE}')`],
      ['circle_budgets', `insert into public.circle_budgets (circle_id, max_trip) values ('${CIRCLE}', 500)`],
      ['group_trip_seats', `insert into public.group_trip_seats (group_id, name) values ('${GROUP}', 'Tom')`],
    ]) {
      const outsider = runAs('plain', sql);
      check(`an outsider writes nothing in ${table}, also not in their own name`, denied(outsider), describe(outsider));
      const r = runAs('invited', sql);
      check(`who is only invited writes nothing in ${table}`, denied(r), describe(r));
    }
    // Then the name: a joined member, who may write here, in the owner's name.
    for (const [table, sql] of [
      ['circle_messages', `insert into public.circle_messages (circle_id, author, body) values ('${CIRCLE}', '${VICTIM}', 'forged')`],
      ['circle_notes', `insert into public.circle_notes (circle_id, step, author, body) values ('${CIRCLE}', 'when', '${VICTIM}', 'forged')`],
      ['circle_votes', `insert into public.circle_votes (circle_id, proposal_id, user_id, value) values ('${CIRCLE}', '${PROPOSAL}', '${VICTIM}', -1)`],
      ['circle_availability', `insert into public.circle_availability (circle_id, user_id, start_date, end_date) values ('${CIRCLE}', '${VICTIM}', '2027-06-01', '2027-06-02')`],
      ['circle_style_ok', `insert into public.circle_style_ok (circle_id, user_id, style_rev) values ('${CIRCLE}', '${VICTIM}', 9)`],
      ['circle_budgets', `insert into public.circle_budgets (circle_id, user_id, max_trip) values ('${CIRCLE}', '${VICTIM}', 99999)`],
      ['circle_reactions', `insert into public.circle_reactions (message_id, user_id) values ('${MESSAGE}', '${VICTIM}')`],
      ['circle_proposals', `insert into public.circle_proposals (circle_id, destination_id, created_by) values ('${CIRCLE}', 'd:forged', '${VICTIM}')`],
      ['circle_seats', `insert into public.circle_seats (circle_id, name, created_by) values ('${CIRCLE}', 'forged', '${VICTIM}')`],
      ['group_trip_seats', `insert into public.group_trip_seats (group_id, name, created_by) values ('${GROUP}', 'forged', '${VICTIM}')`],
    ]) {
      const r = runAs('third', sql);
      check(`a joined member writes nothing in ${table} in the owner's name`, denied(r), describe(r));
    }
    for (const [what, sql] of [
      ['rename the circle', `update public.circles set name = 'tampered' where id = '${CIRCLE}'`],
      ['change the vote of the owner', `update public.circle_votes set value = -1 where circle_id = '${CIRCLE}' and user_id = '${VICTIM}'`],
      ['take away the owner\'s message', `delete from public.circle_messages where id = '${MESSAGE}'`],
      ['take away the owner\'s note', `delete from public.circle_notes where circle_id = '${CIRCLE}' and author = '${VICTIM}'`],
      ['put the owner out', `delete from public.circle_members where circle_id = '${CIRCLE}' and user_id = '${VICTIM}'`],
      ['take away the seat the owner added', `delete from public.circle_seats where circle_id = '${CIRCLE}' and created_by = '${VICTIM}'`],
      ['take away the seat the owner added to the group trip', `delete from public.group_trip_seats where group_id = '${GROUP}' and created_by = '${VICTIM}'`],
      ['take away the owner\'s dates', `delete from public.circle_availability where circle_id = '${CIRCLE}' and user_id = '${VICTIM}'`],
      ['take away the owner\'s yes to the travel style', `delete from public.circle_style_ok where circle_id = '${CIRCLE}' and user_id = '${VICTIM}'`],
      ['take away the owner\'s heart', `delete from public.circle_reactions where message_id = '${MESSAGE}' and user_id = '${VICTIM}'`],
      ['take away the owner\'s limit', `delete from public.circle_budgets where circle_id = '${CIRCLE}' and user_id = '${VICTIM}'`],
      ['take away the owner\'s vote', `delete from public.circle_votes where circle_id = '${CIRCLE}' and user_id = '${VICTIM}'`],
      // After the vote: a place that goes takes its votes with it.
      ['take away the place the owner proposed', `delete from public.circle_proposals where id = '${PROPOSAL}'`],
      ['change the owner\'s airport', `update public.circle_members set home_airport = 'BRU' where circle_id = '${CIRCLE}' and user_id = '${VICTIM}'`],
    ]) {
      const r = affectedAs('third', sql);
      check(`a joined member cannot ${what}`, nothing(r), describe(r));
    }
    // And the other way round: the owner of a circle is no owner of what a member puts in.
    const ownLimit = affectedAs('third', `insert into public.circle_budgets (circle_id, max_trip) values ('${CIRCLE}', 450)`);
    const limitSeen = countAs('victim', 'circle_budgets', `circle_id = '${CIRCLE}' and user_id = '${THIRD}'`);
    check('the owner does not read the limit of a member', ownLimit.ok && ownLimit.out === '1' && limitSeen.ok && limitSeen.out === '0',
      `${describe(ownLimit)} / ${describe(limitSeen)}`);
    const ownMessage = affectedAs('third', `insert into public.circle_messages (circle_id, body) values ('${CIRCLE}', 'from a member')`);
    const messageGone = affectedAs('victim', `delete from public.circle_messages where circle_id = '${CIRCLE}' and author = '${THIRD}' and body = 'from a member'`);
    check('the owner cannot take away the message of a member', ownMessage.ok && ownMessage.out === '1' && nothing(messageGone),
      `${describe(ownMessage)} / ${describe(messageGone)}`);
    affectedAs('third', `delete from public.circle_budgets where circle_id = '${CIRCLE}' and user_id = '${THIRD}'`);
    affectedAs('third', `delete from public.circle_messages where circle_id = '${CIRCLE}' and author = '${THIRD}' and body = 'from a member'`);
    const strangerCircle = runAs('victim', `insert into public.circle_members (circle_id, user_id, invited_by) values ('${CIRCLE}', '${PLAIN}', '${VICTIM}')`);
    check('and the owner cannot invite somebody who is not a friend (078)',
      !strangerCircle.ok && /row-level security/i.test(strangerCircle.err), describe(strangerCircle));

    // 065 (T1104): the synced things. The owner's sync writes a tombstone
    // with an upsert, a second user's upsert on the same key cannot take the
    // row over, the shape checks refuse a bad kind and a non-object body,
    // and the per-account cap refuses the 1001st row.
    console.log('');
    console.log('  The synced things keep one account out of another (065):');
    const tomb = affectedAs('victim', `insert into public.account_things (user_id, kind, item_id, body, updated_at, deleted_at)
      values ('${VICTIM}', 'kept', 't1104kept', '{}', now(), now())
      on conflict (user_id, kind, item_id) do update set body = excluded.body, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`);
    check('the owner writes a tombstone over their own row with an upsert', tomb.ok && tomb.out === '1', describe(tomb));
    const steal = affectedAs('plain', `insert into public.account_things (user_id, kind, item_id, body)
      values ('${VICTIM}', 'kept', 't1104kept', '{"name": "stolen"}')
      on conflict (user_id, kind, item_id) do update set body = excluded.body`);
    check('a second user cannot upsert over the owner\'s row', !steal.ok, describe(steal));
    const own = affectedAs('plain', `insert into public.account_things (user_id, kind, item_id, body) values ('${PLAIN}', 'kept', 't1104kept', '{}')`);
    check('the same kind and id under the second user\'s own account is their own row', own.ok && own.out === '1', describe(own));
    const seenByPlain = countAs('plain', 'account_things', `item_id = 't1104kept'`);
    check('and they read only that one', seenByPlain.ok && seenByPlain.out === '1', describe(seenByPlain));
    const thingKind = affectedAs('victim', `insert into public.account_things (user_id, kind, item_id) values ('${VICTIM}', 'secrets', 'x1')`);
    check('a kind outside the four is refused', !thingKind.ok, describe(thingKind));
    const thingBody = affectedAs('victim', `insert into public.account_things (user_id, kind, item_id, body) values ('${VICTIM}', 'kept', 'x2', '[1]')`);
    check('a body that is not an object is refused', !thingBody.ok, describe(thingBody));
    const thingId = affectedAs('victim', `insert into public.account_things (user_id, kind, item_id) values ('${VICTIM}', 'kept', E'a\\nb')`);
    check('an id with a control character is refused', !thingId.ok, describe(thingId));
    psql(bin, TEST_DB, ['-c', `insert into public.account_things (user_id, kind, item_id)
      select '${VICTIM}', 'journey', 'cap' || g from generate_series(1, 1000 - (select count(*) from public.account_things where user_id = '${VICTIM}')) g`]);
    const capped = affectedAs('victim', `insert into public.account_things (user_id, kind, item_id) values ('${VICTIM}', 'journey', 'one-too-many')`);
    check('the 1001st row of one account is refused by the cap', !capped.ok && /at most 1000/.test(capped.err || ''), describe(capped));
    const capUpdate = affectedAs('victim', `update public.account_things set updated_at = now() where user_id = '${VICTIM}' and item_id = 'cap1'`);
    check('while an update at the cap still goes through', capUpdate.ok && capUpdate.out === '1', describe(capUpdate));
    psql(bin, TEST_DB, ['-c', `delete from public.account_things where item_id like 'cap%' or (user_id = '${PLAIN}')`]);

    // 066 (T1110): the waitlist. The table is closed (no policy); the
    // Edge Function reaches it as the service role through five functions.
    // A sign-up is stored unconfirmed, confirmed, unsubscribed, and the
    // audience read for use never holds an address before its confirmation.
    console.log('');
    console.log('  The waitlist stores, confirms and unsubscribes through the service role only (066):');
    const wl = (sql) => runAs('service', sql);
    const joined = wl(`select public.waitlist_join('  Ada@Example.COM ', 'nl', 'home')`);
    check('a sign-up is stored and asks for a confirmation mail', joined.ok && joined.out.split('\n').pop() === 'send', describe(joined));
    check('the address is stored lower-cased, unconfirmed, in the visitor\'s language',
      scalar(bin, TEST_DB, `select email || '/' || locale || '/' || (confirmed_at is null) from public.waitlist_signups`) === 'ada@example.com/nl/true');
    const audience0 = wl('select count(*) from public.waitlist_audience()');
    check('before the confirmation the audience holds nobody', audience0.ok && audience0.out.split('\n').pop() === '0', describe(audience0));
    const again = wl(`select public.waitlist_join('ada@example.com', 'nl', 'home')`);
    check('signing up again within ten minutes is throttled, not mailed twice', again.ok && again.out.split('\n').pop() === 'wait', describe(again));
    check('a confirmation for an unknown address does nothing', wl(`select public.waitlist_confirm('nobody@example.com')`).out.split('\n').pop() === 'f');
    check('the confirmation sets confirmed_at', wl(`select public.waitlist_confirm('ada@example.com')`).out.split('\n').pop() === 't');
    check('and a second click is harmless', wl(`select public.waitlist_confirm('ada@example.com')`).out.split('\n').pop() === 't');
    const audience1 = wl('select email from public.waitlist_audience()');
    check('after the confirmation the audience holds the address', audience1.ok && audience1.out.split('\n').pop() === 'ada@example.com', describe(audience1));
    check('a confirmed address signing up again is told nothing new', wl(`select public.waitlist_join('ada@example.com', 'nl', 'home')`).out.split('\n').pop() === 'already');
    wl(`select public.waitlist_join('bo@example.com', 'en', 'home')`);
    const audience2 = wl('select count(*) from public.waitlist_audience()');
    check('a second, unconfirmed address stays out of the audience', audience2.ok && audience2.out.split('\n').pop() === '1', describe(audience2));
    check('the unsubscribe is recorded', wl(`select public.waitlist_unsubscribe('ada@example.com')`).out.split('\n').pop() === 't');
    const audience3 = wl('select count(*) from public.waitlist_audience()');
    check('and the address leaves the audience', audience3.ok && audience3.out.split('\n').pop() === '0', describe(audience3));
    check('an unsubscribed address cannot be re-confirmed by an old link', wl(`select public.waitlist_confirm('ada@example.com')`).out.split('\n').pop() === 'f');
    check('the row is kept, so a later import does not mail an address that opted out',
      scalar(bin, TEST_DB, `select (unsubscribed_at is not null)::text from public.waitlist_signups where email = 'ada@example.com'`) === 'true');
    psql(bin, TEST_DB, ['-c', `update public.waitlist_signups set last_sent_at = now() - interval '1 hour'`]);
    check('joining again after an unsubscribe starts over, unconfirmed', wl(`select public.waitlist_join('ada@example.com', 'nl', 'home')`).out.split('\n').pop() === 'send'
      && scalar(bin, TEST_DB, `select (confirmed_at is null and unsubscribed_at is null)::text from public.waitlist_signups where email = 'ada@example.com'`) === 'true');
    const badMail = wl(`select public.waitlist_join('not-an-address', 'en', 'home')`);
    check('an address that is not one is refused by the table check', !badMail.ok, describe(badMail));
    psql(bin, TEST_DB, ['-c', `update public.waitlist_signups set created_at = now() - interval '40 days'`]);
    const tooSoon = wl('select public.waitlist_purge(3)');
    check('the purge refuses fewer than 7 days', !tooSoon.ok, describe(tooSoon));
    check('the purge removes addresses never confirmed (both are unconfirmed now)', wl('select public.waitlist_purge(30)').out.split('\n').pop() === '2');
    for (const who of ['victim', 'plain', 'anon']) {
      const read = runAs(who, 'select count(*) from public.waitlist_signups');
      check(`waitlist_signups: ${who} reads nothing`, nothing(read), describe(read));
      const write = runAs(who, `insert into public.waitlist_signups (email) values ('${who}@example.com')`);
      check(`waitlist_signups: ${who} cannot insert directly`, !write.ok, describe(write));
      for (const fn of [`waitlist_join('${who}@example.com', 'en', 'home')`, 'waitlist_audience()', `waitlist_confirm('${who}@example.com')`, `waitlist_unsubscribe('${who}@example.com')`, 'waitlist_purge(30)']) {
        const call = runAs(who, `select * from public.${fn}`);
        check(`${who} cannot call ${fn.split('(')[0]}`, denied(call), describe(call));
      }
    }

    // 073 (T1205): price alerts. The traveller saves through
    // price_alert_save; the box and the price-alerts function reach the rest
    // as the service role. No email before the opt-in click, one email per
    // alert, and none after an unsubscribe.
    console.log('');
    console.log('  Price alerts: double opt-in, one email per alert, unsubscribe (073):');
    const paSvc = (sql) => runAs('service', sql);
    const paLast = (r) => r.out.split('\n').pop();
    const paLISBON = `'{"stops":[{"id":"LIS","cc":"PT","nights":3}],"month":5,"adults":2,"bed":"hotel3"}'::jsonb`;
    const paAlertId = scalar(bin, TEST_DB, `select id from public.price_alerts where user_id = '${VICTIM}' and ref = 'dest:LIS'`);
    check('the fixture saved the victim\'s alert unarmed', /^[0-9a-f-]{36}$/.test(paAlertId)
      && scalar(bin, TEST_DB, `select (baseline_eur is null and fired_at is null)::text from public.price_alerts where id = '${paAlertId}'`) === 'true');
    const paResave = runAs('victim', `select public.price_alert_save('place', 'dest:LIS', 'Lisbon', ${paLISBON}, 0.10, 'nl', 'alerts-v1')::text`);
    check('saving the same alert again answers unconfirmed and keeps one row', paResave.ok && /"confirmed": false/.test(paResave.out)
      && scalar(bin, TEST_DB, `select count(*) from public.price_alerts where user_id = '${VICTIM}'`) === '1', describe(paResave));
    const paBadShare = runAs('victim', `select public.price_alert_save('place', 'dest:OPO', 'Porto', ${paLISBON}, 0.15)`);
    check('a share other than 5, 10 or 20 percent is refused', !paBadShare.ok, describe(paBadShare));
    const paNoStops = runAs('victim', `select public.price_alert_save('place', 'dest:OPO', 'Porto', '{"stops":[]}'::jsonb, 0.10)`);
    check('an alert with no stop is refused', !paNoStops.ok, describe(paNoStops));
    const paStarted = runAs('victim', `select public.price_alert_save('trip', 'trip:x1', 'Old trip', '{"stops":[{"id":"LIS","cc":"PT","nights":2}],"start":"2020-01-01"}'::jsonb, 0.10)`);
    check('a trip that has started is refused', !paStarted.ok, describe(paStarted));
    const paAnonSave = runAs('anon', `select public.price_alert_save('place', 'dest:OPO', 'Porto', ${paLISBON}, 0.10)`);
    check('a signed-out visitor cannot save an alert', !paAnonSave.ok, describe(paAnonSave));
    const paDated = runAs('plain', `select public.price_alert_save('trip', 'trip:p1', 'Spring', ('{"stops":[{"id":"LIS","cc":"PT","nights":2}],"start":"' || (current_date + 30)::text || '"}')::jsonb, 0.05)`);
    check('a dated alert expires on its first travel date', paDated.ok && scalar(bin, TEST_DB,
      `select (expires_at::date = current_date + 30)::text from public.price_alerts where user_id = '${PLAIN}' and ref = 'trip:p1'`) === 'true', describe(paDated));
    psql(bin, TEST_DB, ['-c', `insert into public.price_alerts (user_id, kind, ref, label, spec, drop_share, expires_at)
      select '${PLAIN}', 'place', 'dest:C' || g, 'Cap', '{"stops":[{"id":"X"}]}', 0.10, now() + interval '9 days' from generate_series(1, 19) g`]);
    const paCapped = runAs('plain', `select public.price_alert_save('place', 'dest:ONEMORE', 'One more', ${paLISBON}, 0.10)`);
    check('the 21st open alert of one account is refused', !paCapped.ok && /at most 20/.test(paCapped.err || ''), describe(paCapped));
    const paRecap = runAs('plain', `select public.price_alert_save('place', 'dest:C1', 'Cap', ${paLISBON}, 0.20)`);
    check('while saving one of the 20 again still goes through', paRecap.ok, describe(paRecap));
    psql(bin, TEST_DB, ['-c', `delete from public.price_alerts where user_id = '${PLAIN}'`]);

    const paOpen0 = paSvc('select count(*) from public.price_alerts_open()');
    check('before the opt-in click the box is given no alert to price', paOpen0.ok && paLast(paOpen0) === '0', describe(paOpen0));
    check('nor can a check arm it', paLast(paSvc(`select public.price_alert_record('${paAlertId}', 900)`)) === 'gone');
    check('and price_alert_mail yields no address', paLast(paSvc(`select count(*) from public.price_alert_mail('${paAlertId}')`)) === '0');
    check('the opt-in mail is claimed once', paLast(paSvc(`select public.price_alert_optin_claim('${VICTIM}')`)) === 'send');
    check('a second request within ten minutes waits', paLast(paSvc(`select public.price_alert_optin_claim('${VICTIM}')`)) === 'wait');
    paSvc(`select public.price_alert_optin_unclaim('${VICTIM}')`);
    check('a failed send releases the claim', paLast(paSvc(`select public.price_alert_optin_claim('${VICTIM}')`)) === 'send');
    check('an unknown account has nothing to confirm', paLast(paSvc(`select public.price_alert_optin_claim('00000000-0000-0000-0000-00000000c0ff')`)) === 'none');
    check('the confirmation link records the consent', paLast(paSvc(`select public.price_alert_confirm('${VICTIM}')`)) === 't');
    check('and the next opt-in request is told "already"', paLast(paSvc(`select public.price_alert_optin_claim('${VICTIM}')`)) === 'already');
    const paOpen1 = paSvc('select id from public.price_alerts_open()');
    check('after the click the box is given the alert', paOpen1.ok && paLast(paOpen1) === paAlertId, describe(paOpen1));
    check('the first check arms it with the baseline', paLast(paSvc(`select public.price_alert_record('${paAlertId}', 900)`)) === 'armed'
      && scalar(bin, TEST_DB, `select baseline_eur from public.price_alerts where id = '${paAlertId}'`) === '900');
    check('a drop smaller than the share holds', paLast(paSvc(`select public.price_alert_record('${paAlertId}', 811)`)) === 'hold');
    check('a drop of the share fires', paLast(paSvc(`select public.price_alert_record('${paAlertId}', 810)`)) === 'fire');
    check('and only once: the next check finds it gone', paLast(paSvc(`select public.price_alert_record('${paAlertId}', 700)`)) === 'gone');
    const paMail = paSvc(`select email || '/' || lang || '/' || baseline_eur || '/' || fired_eur from public.price_alert_mail('${paAlertId}')`);
    check('the email gets the address, language and both totals', paLast(paMail) === 'victim@example.test/nl/900/810' || /\/nl\/900\/810$/.test(paLast(paMail)), describe(paMail));
    check('a fired alert is not given to the box again', paLast(paSvc('select count(*) from public.price_alerts_open()')) === '0');
    paSvc(`select public.price_alert_release('${paAlertId}')`);
    check('a failed send releases the alert for the next run', paLast(paSvc('select count(*) from public.price_alerts_open()')) === '1');
    check('a bad total is refused', !paSvc(`select public.price_alert_record('${paAlertId}', 0)`).ok);
    check('the unsubscribe link is recorded', paLast(paSvc(`select public.price_alert_unsubscribe('${VICTIM}')`)) === 't');
    check('after it no alert is priced and no email is addressed', paLast(paSvc('select count(*) from public.price_alerts_open()')) === '0'
      && paLast(paSvc(`select count(*) from public.price_alert_mail('${paAlertId}')`)) === '0'
      && paLast(paSvc(`select public.price_alert_record('${paAlertId}', 500)`)) === 'gone');
    check('an old confirmation link cannot undo the unsubscribe', paLast(paSvc(`select public.price_alert_confirm('${VICTIM}')`)) === 'f');
    const paAgain = runAs('victim', `select public.price_alert_save('place', 'dest:LIS', 'Lisbon', ${paLISBON}, 0.10, 'nl', 'alerts-v1')::text`);
    check('saving again after an unsubscribe asks for consent anew', paAgain.ok && /"confirmed": false/.test(paAgain.out)
      && scalar(bin, TEST_DB, `select (confirmed_at is null and unsubscribed_at is null)::text from public.price_alert_consent where user_id = '${VICTIM}'`) === 'true', describe(paAgain));
    psql(bin, TEST_DB, ['-c', `update public.price_alerts set expires_at = now() - interval '40 days' where id = '${paAlertId}'`]);
    check('the purge deletes an alert 30 days past expiry', paLast(paSvc('select public.price_alert_purge()')) === '1');
    // Put the victim's alert back for the export and the later sections.
    runAs('victim', `select public.price_alert_save('place', 'dest:LIS', 'Lisbon', ${paLISBON}, 0.10, 'nl', 'alerts-v1')`);
    for (const who of ['victim', 'plain', 'anon']) {
      for (const fn of ['price_alerts_open()', `price_alert_record('${paAlertId}', 1)`, `price_alert_confirm('${VICTIM}')`,
        `price_alert_unsubscribe('${VICTIM}')`, `price_alert_optin_claim('${VICTIM}')`, `price_alert_mail('${paAlertId}')`,
        `price_alert_release('${paAlertId}')`, 'price_alert_purge()']) {
        const call = runAs(who, `select * from public.${fn}`);
        check(`${who} cannot call ${fn.split('(')[0]}`, denied(call), describe(call));
      }
    }

    // ---------------------------------------------------------------------
    // 4b. The two closed tables 047 widened (T284). The closed-table probe
    //     above runs while they are empty, where "reads nothing" would also
    //     pass on an open table. Here a real row exists first: the victim's
    //     crash (T083-b) and data report (T219-c) land through their writers,
    //     and a second user and a visitor still read none of them.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  A crash and a data report land through their writers and stay closed (047):');
    const crashRows = () => scalar(bin, TEST_DB,
      `select count(*) from public.edge_errors where user_id = '${VICTIM}' and fn = 'app' and code = 'client_crash' and origin = 'client'`);
    const crash = runAs('victim', `select public.log_edge_error('app', 'client_crash', 'client', null, null)`);
    check('the ErrorBoundary call from a signed-in traveller runs', crash.ok, describe(crash));
    check('and stores exactly one crash row with the caller id', crashRows() === '1', crashRows());
    const allBefore = scalar(bin, TEST_DB, 'select count(*) from public.edge_errors');
    for (const [fn, code, origin] of [['plan-day', 'client_crash', 'client'], ['app', 'ai_timeout', 'client'], ['app', 'client_crash', 'edge']]) {
      const forged = runAs('victim', `select public.log_edge_error('${fn}', '${code}', '${origin}', null, null)`);
      check(`a forged (${fn}, ${code}, ${origin}) call is dropped without a row`,
        forged.ok && scalar(bin, TEST_DB, 'select count(*) from public.edge_errors') === allBefore, describe(forged));
    }
    const anonCrash = runAs('anon', `select public.log_edge_error('app', 'client_crash', 'client', null, null)`);
    check('a visitor cannot call the writer at all', denied(anonCrash), describe(anonCrash));
    const dataReport = runAs('victim', `select public.submit_feedback('The photo shows the car park, not the beach.', 'data', null, '{"report": {"layer": "beach"}}'::jsonb)::text`);
    check('a signed-in traveller sends a data report', dataReport.ok && /"ok": ?true/.test(dataReport.out), describe(dataReport));
    const anonData = runAs('anon', `select public.submit_feedback('The price for Porto looks a year old.', 'data', null, null)::text`);
    check('so does a visitor (the form works signed out)', anonData.ok && /"ok": ?true/.test(anonData.out), describe(anonData));
    check("both are stored with kind 'data', not folded into 'other'", scalar(bin, TEST_DB,
      `select count(*) from public.feedback where kind = 'data'`) === '2');
    const oddKind = runAs('victim', `select public.submit_feedback('A kind nobody defined.', 'nonsense', null, null)::text`);
    check("an unknown kind is still stored as 'other'", oddKind.ok && scalar(bin, TEST_DB,
      `select count(*) from public.feedback where message = 'A kind nobody defined.' and kind = 'other'`) === '1', describe(oddKind));
    for (const table of ['edge_errors', 'feedback']) {
      check(`${table} holds rows for the probe below`, Number(scalar(bin, TEST_DB, `select count(*) from public.${table}`)) > 0);
      for (const who of ['victim', 'plain', 'anon']) {
        const read = runAs(who, `select count(*) from public.${table}`);
        check(`${table}: ${who} reads none of the rows, their own included`, (read.ok && read.out === '0') || denied(read), describe(read));
      }
    }

    // ---------------------------------------------------------------------
    // 4c. The launch counters of 048 (T315). Rows land through the writer,
    //     for a signed-in traveller and a visitor alike, and nobody reads
    //     them back, the writer's own callers included.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  The launch counters land through their writer and stay closed (048):');
    const tick = (who, args) => runAs(who, `select public.launch_count(${args})`);
    check('a signed-in traveller counts a priced trip', tick('victim', `'trip_priced', null, 'built'`).ok);
    check('a visitor counts a priced trip (guests are included)', tick('anon', `'trip_priced', null, 'ready'`).ok);
    check('a visitor counts an affiliate click', tick('anon', `'affiliate_click', 'omio', 'leg'`).ok);
    check('a signed-in traveller counts an AI call', tick('victim', `'ai_call', 'plan-day', null`).ok);
    tick('anon', `'ai_call', 'plan-day', null`);
    const launchRows = scalar(bin, TEST_DB,
      `select string_agg(event || '/' || target || '/' || surface || '=' || n, ' ' order by event, target, surface) from public.launch_counts`);
    check('exactly the four counted ticks are stored, and the visitor AI call is not',
      launchRows === 'affiliate_click/omio/leg=1 ai_call/plan-day/=1 trip_priced//built=1 trip_priced//ready=1', launchRows);
    for (const who of ['victim', 'plain', 'anon']) {
      const read = runAs(who, 'select count(*) from public.launch_counts');
      check(`launch_counts: ${who} reads none of the rows`, (read.ok && read.out === '0') || denied(read), describe(read));
      const forge = runAs(who, `insert into public.launch_counts (event, target, surface, n) values ('affiliate_click', 'omio', 'leg', 1000000)`);
      check(`launch_counts: ${who} cannot write a count directly`, !forge.ok, describe(forge));
    }

    // 4d. The funnel counters of 070 (T1129): same shape, same closed doors.
    console.log('');
    console.log('  The funnel counters land through their writer and stay closed (070):');
    check('a visitor counts a funnel step', runAs('anon', `select public.funnel_step('explore_opened')`).ok);
    check('a signed-in traveller counts a funnel step', runAs('victim', `select public.funnel_step('trip_saved')`).ok);
    for (const who of ['victim', 'plain', 'anon']) {
      const read = runAs(who, 'select count(*) from public.funnel_counts');
      check(`funnel_counts: ${who} reads none of the rows`, (read.ok && read.out === '0') || denied(read), describe(read));
      const forge = runAs(who, `insert into public.funnel_counts (step, n) values ('shared', 1000000)`);
      check(`funnel_counts: ${who} cannot write a count directly`, !forge.ok, describe(forge));
    }

    // 4d2. Call events of 071 (T1139, E4): the table the gateway writes, only the
    //      service role writes it, and nobody else reads a row.
    console.log('');
    console.log('  ai_model_events call rows stay closed (071):');
    // Supabase's service_role has BYPASSRLS; the stub role does not. Give it the real posture for this block.
    runAs('db', 'alter role service_role bypassrls');
    check('the service role writes a call row', runAs('service', `insert into public.ai_model_events (kind, feature, provider, model, latency_ms, outcome) values ('call', 'ask', 'workers-ai', 'm', 120, 'ok')`).ok);
    for (const who of ['victim', 'plain', 'anon']) {
      const read = runAs(who, 'select count(*) from public.ai_model_events');
      check(`ai_model_events: ${who} reads none of the rows`, (read.ok && read.out === '0') || denied(read), describe(read));
      const forge = runAs(who, `insert into public.ai_model_events (kind, feature, provider, model, latency_ms, outcome) values ('call', 'ask', 'x', 'm', 1, 'ok')`);
      check(`ai_model_events: ${who} cannot write a row`, !forge.ok, describe(forge));
    }
    check('a call row cannot carry a user id', !runAs('service', `insert into public.ai_model_events (kind, feature, provider, model, latency_ms, outcome, user_id) values ('call', 'ask', 'p', 'm', 1, 'ok', gen_random_uuid())`).ok);
    check('a query hash must be 64 hex characters', !runAs('service', `insert into public.ai_model_events (kind, feature, provider, model, latency_ms, outcome, query_hash) values ('call', 'ask', 'p', 'm', 1, 'ok', 'what is the best lake')`).ok);
    check('ai_events_prune is not callable by a traveller', !runAs('victim', 'select public.ai_events_prune()').ok);
    check('ai_events_prune deletes call rows older than 30 days and keeps newer ones', (() => {
      runAs('db', `insert into public.ai_model_events (kind, feature, provider, model, latency_ms, outcome, created_at) values ('call', 'ask', 'p', 'old', 1, 'ok', now() - interval '31 days'), ('call', 'ask', 'p', 'new', 1, 'ok', now() - interval '29 days')`);
      runAs('service', 'select public.ai_events_prune()');
      return runAs('db', `select string_agg(model, ',') from public.ai_model_events where model in ('old', 'new')`).out === 'new';
    })());
    runAs('db', 'alter role service_role nobypassrls');

    // ---------------------------------------------------------------------
    // 4e. The upload path (061, T1070): the storage policies, the RPCs, the
    //     account folder and the sweep, end to end against the stubbed
    //     Storage tables. A file is "uploaded" by inserting its
    //     storage.objects row as the caller, which is what the Storage API
    //     does with the caller's JWT.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  The upload path keeps files in their owner\'s slot (061):');
    const json = (r) => { try { return JSON.parse(r.out); } catch { return {}; } };
    const begin = (who, kind = 'photo', extra = {}) => json(runAs(who,
      `select public.begin_upload('${kind}', 'trail', 't1070', '${extra.licence || 'cc-by-4.0'}', '${extra.credit || 'A Walker'}', `
      + `${kind === 'track' ? 'false' : 'null'}, null, '${extra.terms || TERMS}', ${extra.bytes || 2000})::text`));
    const putObject = (who, path) => runAs(who,
      `insert into storage.objects (bucket_id, name, owner, metadata) values ('user-uploads', '${path}', auth.uid(), '{"size": 2000, "mimetype": "image/jpeg"}')`);
    const objCount = (who, path) => runAs(who,
      `select count(*) from storage.objects where bucket_id = 'user-uploads' and name = '${path}'`);

    const slot = begin('victim');
    check('begin_upload answers an id and a path in the caller\'s folder',
      Boolean(slot.id) && slot.path === `${VICTIM}/${slot.id}.jpg`, JSON.stringify(slot));
    for (const [what, args, word] of [
      ['a stale Terms version', { terms: '2026-01-01' }, 'no_grant'],
      ['a one-letter credit', { credit: 'A' }, 'bad_credit'],
      ['an unknown licence', { licence: 'cc0' }, 'bad_licence'],
      ['a photo over 25 MB', { bytes: 26214401 }, 'too_big'],
    ]) {
      const r = begin('victim', 'photo', args);
      check(`begin_upload refuses ${what} with ${word}`, r.error === word, JSON.stringify(r));
    }
    const noOsm = json(runAs('victim',
      `select public.begin_upload('track', 'trail', 't1070', 'platform', 'A Walker', null, null, '${TERMS}', 2000)::text`));
    check('a track without an OpenStreetMap answer is refused with bad_osm', noOsm.error === 'bad_osm', JSON.stringify(noOsm));
    const anonBegin = runAs('anon',
      `select public.begin_upload('photo', 'trail', 't1070', 'platform', 'A Walker', null, null, '${TERMS}', 2000)`);
    check('a visitor cannot call begin_upload at all', denied(anonBegin), describe(anonBegin));

    const put = putObject('victim', slot.path);
    check('the owner puts the file at the reserved path', put.ok, describe(put));
    const stray = putObject('victim', `${VICTIM}/never-reserved.jpg`);
    check('but not at a path with no reserved row', denied(stray), describe(stray));
    const plainSlot = begin('plain');
    const intoVictim = putObject('plain', slot.path);
    check('a second user cannot write at the victim\'s path', !intoVictim.ok, describe(intoVictim));
    const crossFolder = putObject('plain', `${VICTIM}/${plainSlot.id}.jpg`);
    check('nor put their own reserved file into the victim\'s folder', denied(crossFolder), describe(crossFolder));
    const anonPut = putObject('anon', slot.path);
    check('a visitor cannot write into the bucket', !anonPut.ok, describe(anonPut));
    const overwrite = affectedAs('victim',
      `update storage.objects set metadata = '{"size": 1}' where bucket_id = 'user-uploads' and name = '${slot.path}'`);
    check('nobody overwrites a file, the owner included (no update policy)', nothing(overwrite), describe(overwrite));
    const unlink = affectedAs('victim', `delete from storage.objects where bucket_id = 'user-uploads' and name = '${slot.path}'`);
    check('nor deletes it from a client (no delete policy)', nothing(unlink), describe(unlink));

    const plainFinish = json(runAs('plain', `select public.finish_upload('${slot.id}')::text`));
    check('a second user cannot finish the victim\'s upload (not_found)', plainFinish.error === 'not_found', JSON.stringify(plainFinish));
    const done = json(runAs('victim', `select public.finish_upload('${slot.id}')::text`));
    check('the owner finishes it', done.ok === true, JSON.stringify(done));
    check('and the row is pending with the stored size and type', scalar(bin, TEST_DB,
      `select status || '/' || stored_bytes || '/' || mime from public.user_uploads where id = '${slot.id}'`) === 'pending/2000/image/jpeg');
    const noFile = json(runAs('plain', `select public.finish_upload('${plainSlot.id}')::text`));
    check('finishing with no file answers no_object', noFile.error === 'no_object', JSON.stringify(noFile));

    for (const who of ['plain', 'anon']) {
      const r = objCount(who, slot.path);
      check(`a pending file is invisible to ${who}`, r.ok && r.out === '0', describe(r));
    }
    const ownSees = objCount('victim', slot.path);
    check('the owner sees their pending file', ownSees.ok && ownSees.out === '1', describe(ownSees));

    // Published by the database owner here; admin_decide_upload, its guard
    // and its audit row are asserted by test_admin_rpc_security.mjs.
    psql(bin, TEST_DB, ['-c', `update public.user_uploads set scanned_at = now(), scan_result = 'clean',
      status = 'published', decided_at = now() where id = '${slot.id}'`]);
    for (const who of ['plain', 'anon']) {
      const r = objCount(who, slot.path);
      check(`once published, ${who} can read the file (for a signed URL)`, r.ok && r.out === '1', describe(r));
    }
    const shown = runAs('anon', `select public.list_published_uploads('trail', 't1070')::text`);
    const shownRows = json(shown);
    check('list_published_uploads gives a visitor the one published upload with credit and licence',
      Array.isArray(shownRows) && shownRows.length === 1 && shownRows[0].credit === 'A Walker'
      && shownRows[0].licence === 'cc-by-4.0', describe(shown));
    check('and no owner id or statement field', !/"owner|statement|ground/.test(shown.out), shown.out.slice(0, 160));
    const rowStill = countAs('plain', 'user_uploads', `id = '${slot.id}'`);
    check('the published row itself stays private to its owner', rowStill.ok && rowStill.out === '0', describe(rowStill));

    const notice = json(runAs('anon',
      `select public.report_content('upload', '${slot.id}', 'This photo shows a person who did not agree.', null, null, true)::text`));
    check('a visitor reports a published upload through report_content', notice.ok === true, JSON.stringify(notice));
    check('stored as an upload report with no plan', scalar(bin, TEST_DB,
      `select count(*) from public.content_reports where target_kind = 'upload' and target_id = '${slot.id}' and plan_id is null`) === '1');
    const pendingReport = json(runAs('anon',
      `select public.report_content('upload', '${plainSlot.id}', 'Reporting something that is not public.', null, null, true)::text`));
    check('an unpublished upload cannot be reported (not_public)', pendingReport.error === 'not_public', JSON.stringify(pendingReport));
    const badKind = json(runAs('anon',
      `select public.report_content('byline', 'x', 'A byline report, not built yet.', null, null, true)::text`));
    check('a byline report answers bad_target until T068-h builds it', badKind.error === 'bad_target', JSON.stringify(badKind));

    for (const fn of ['public.uploads_sweep()', `public.upload_mark_scanned('${slot.id}', 'clean', null)`]) {
      const r = runAs('victim', `select ${fn}`);
      check(`${fn.split('(')[0]} is service role only`, denied(r), describe(r));
    }

    const removed = json(runAs('victim', `select public.remove_my_upload('${slot.id}')::text`));
    check('the owner withdraws the upload', removed.ok === true && scalar(bin, TEST_DB,
      `select status from public.user_uploads where id = '${slot.id}'`) === 'removed', JSON.stringify(removed));
    check('and its file is queued for deletion', scalar(bin, TEST_DB,
      `select count(*) from public.upload_purge_queue where path = '${slot.path}' and reason = 'owner'`) === '1');

    // The sweep: the second user's reserved slot is two days old.
    psql(bin, TEST_DB, ['-c', `update public.user_uploads set created_at = now() - interval '2 days' where id = '${plainSlot.id}'`]);
    const sweep = runAs('db', 'select public.uploads_sweep()::text');
    check('the sweep deletes a reserved row older than a day', sweep.ok && json(sweep).reserved >= 1
      && scalar(bin, TEST_DB, `select count(*) from public.user_uploads where id = '${plainSlot.id}'`) === '0', describe(sweep));
    check('and queues whatever file sat at its path', scalar(bin, TEST_DB,
      `select count(*) from public.upload_purge_queue where path = '${plainSlot.path}' and reason = 'row_deleted'`) === '1');

    // Account deletion: the folder and every row's file are queued.
    psql(bin, TEST_DB, ['-c', `insert into auth.users (id, email) values ('${UPLOADER}', 'uploader@example.test')`]);
    WHO.uploader = { role: 'authenticated', claims: { sub: UPLOADER, role: 'authenticated', aal: 'aal1' } };
    const gone = begin('uploader');
    check('a fourth account reserves an upload', Boolean(gone.path), JSON.stringify(gone));
    // 092: the folder is queued only when Storage holds a file in it.
    psql(bin, TEST_DB, ['-c', `insert into storage.objects (bucket_id, name) values ('user-uploads', '${gone.path}')`]);
    psql(bin, TEST_DB, ['-c', `delete from auth.users where id = '${UPLOADER}'`]);
    check('deleting an account deletes its upload rows', scalar(bin, TEST_DB,
      `select count(*) from public.user_uploads where owner = '${UPLOADER}'`) === '0');
    check('and queues its {uid}/ folder and each file for the Storage API', scalar(bin, TEST_DB,
      `select count(*) from public.upload_purge_queue
        where (path = '${UPLOADER}/' and is_prefix and reason = 'account_deleted')
           or (path = '${gone.path}' and reason = 'row_deleted')`) === '2');

    // ---------------------------------------------------------------------
    // 4d. The export (024, 045, 048 schema 3; T300-i). By now the victim
    //     has a row in every table the fixtures cover, plus a crash and a
    //     data report from 4b. Their export must carry each of them, and
    //     nobody else's export may carry any of them.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  The export carries every one of the victim\'s rows and nobody else\'s (048):');
    const exportOf = (who) => {
      const r = runAs(who, 'select public.export_user_data()::text');
      try { return r.ok ? JSON.parse(r.out) : null; } catch { return null; }
    };
    const victimHandle = scalar(bin, TEST_DB, `select handle from public.profiles where user_id = '${VICTIM}'`);
    const mineExp = exportOf('victim');
    check('the victim\'s export parses and is schema 3 or later (4 since 069)', mineExp && mineExp.schema >= 3, JSON.stringify(mineExp || {}).slice(0, 120));
    if (mineExp) {
      for (const key of ['tripPlans', 'tripPlanStops', 'dayPlans', 'tripShares', 'coplanners', 'friends',
        'passGrants', 'achievements', 'moderationStatements', 'edgeErrors', 'feedback']) {
        check(`export: ${key} holds the victim's row`, Array.isArray(mineExp[key]) && mineExp[key].length > 0,
          JSON.stringify(mineExp[key]).slice(0, 80));
      }
      check('export: the profile is the victim\'s', Boolean(mineExp.profile && mineExp.profile.handle === victimHandle),
        JSON.stringify(mineExp.profile));
      check('export: the entitlement is there', Boolean(mineExp.entitlement && mineExp.entitlement.tier),
        JSON.stringify(mineExp.entitlement));
      check('export: the share token is the victim\'s link', mineExp.tripShares.some((s) => s.token === SHARE));
      const thirdHandle = scalar(bin, TEST_DB, `select handle from public.profiles where user_id = '${THIRD}'`);
      check('export: an accepted friend appears by handle', mineExp.friends.some((f) => f.status === 'accepted'
        && f.direction === 'sent' && f.otherHandle === thirdHandle), JSON.stringify(mineExp.friends));
      check('export: the co-planner appears by handle', mineExp.coplanners.some((c) => c.role === 'inviter'
        && c.otherHandle === thirdHandle), JSON.stringify(mineExp.coplanners));
      const text = JSON.stringify(mineExp);
      check('export: no other traveller\'s user id is anywhere in the file',
        !text.includes(THIRD) && !text.includes(PLAIN),
        `a friend or co-planner id leaked in ${Object.keys(mineExp).filter((k) => /c00[23]/.test(JSON.stringify(mineExp[k]))).join(', ')}`);
    }
    const plainExp = exportOf('plain');
    check('a second traveller\'s export parses', Boolean(plainExp));
    if (plainExp) {
      const text = JSON.stringify(plainExp);
      check('and carries none of the victim\'s rows (trip, share, day plan, profile, statement)',
        !text.includes(VICTIM) && !text.includes(PLAN) && !text.includes(SHARE)
        && !text.includes(`"${victimHandle}"`) && plainExp.dayPlans.length === 0 && plainExp.moderationStatements.length === 0,
        text.slice(0, 160));
    }
    const thirdExp = exportOf('third');
    check('the co-planner\'s export shows the invitation received, not the victim\'s trip rows',
      Boolean(thirdExp && thirdExp.coplanners.some((c) => c.role === 'invited') && thirdExp.tripPlans.length === 0
        && !JSON.stringify(thirdExp).includes(VICTIM)), JSON.stringify(thirdExp && thirdExp.coplanners));
    const anonExp = runAs('anon', 'select public.export_user_data()');
    check('a visitor cannot call the export at all', denied(anonExp), describe(anonExp));

    // ---------------------------------------------------------------------
    // 5. The harness proves itself: a deliberately leaked row is seen.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  The probe sees a deliberate leak (otherwise none of the above was evidence):');
    psql(bin, TEST_DB, ['-c', `create policy t083_leak on public.trip_plans for select using (true)`]);
    const leaked = countAs('plain', 'trip_plans', `id = '${PLAN}'`);
    psql(bin, TEST_DB, ['-c', `drop policy t083_leak on public.trip_plans`]);
    check('with an unconditional read policy added, the second user sees the victim\'s trip',
      leaked.ok && leaked.out === '1', describe(leaked));
    const sealed = countAs('plain', 'trip_plans', `id = '${PLAN}'`);
    check('and with it dropped again, does not', sealed.ok && sealed.out === '0', describe(sealed));

    // ---------------------------------------------------------------------
    // 6. Every SECURITY DEFINER function pins its search_path (T1087,
    //    register row T1078-b, threat model section 5). A definer function
    //    runs with its owner's rights; with the caller's search_path it can
    //    be pointed at a schema the caller controls and read their object
    //    instead of public's. admin-rpc-security checks this for admin_*
    //    only; this checks every definer function in every non-system
    //    schema, discovered from pg_proc, so a new one is covered with no
    //    edit. Asserted per function: a search_path entry in proconfig, no
    //    "$user" in it, and no listed schema a client role may CREATE in.
    // ---------------------------------------------------------------------
    console.log('');
    console.log('  Every SECURITY DEFINER function pins a safe search_path (T1087):');
    const definerSql = `
      select coalesce(json_agg(json_build_object(
        'fn', p.oid::regprocedure::text,
        'path', (select substr(c, length('search_path=') + 1) from unnest(coalesce(p.proconfig, '{}')) c
                  where c like 'search_path=%' limit 1)
      ) order by p.oid::regprocedure::text), '[]')
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where p.prosecdef
         and n.nspname not in ('pg_catalog', 'information_schema')
         and n.nspname not like 'pg_toast%'`;
    const definers = JSON.parse(scalar(bin, TEST_DB, definerSql));
    check('the catalogue holds SECURITY DEFINER functions to check (at least 50)', definers.length >= 50,
      `found ${definers.length}`);
    const writableBy = (schema) => scalar(bin, TEST_DB,
      `select coalesce((select has_schema_privilege('anon', n.oid, 'CREATE') or has_schema_privilege('authenticated', n.oid, 'CREATE')
         from pg_namespace n where n.nspname = '${schema.replace(/'/g, "''")}'), false)`) === 't';
    const pathVerdict = (path) => {
      if (path == null) return 'no search_path in proconfig';
      const parts = path.split(',').map((x) => x.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean);
      if (parts.includes('$user')) return `"$user" in search_path=${path}`;
      const open = parts.filter((x) => x !== 'pg_temp' && writableBy(x));
      if (open.length) return `client-writable schema ${open.join(',')} in search_path=${path}`;
      return '';
    };
    const unpinned = definers.map((d) => ({ ...d, why: pathVerdict(d.path) })).filter((d) => d.why);
    check(`all ${definers.length} SECURITY DEFINER functions pin a safe search_path`, unpinned.length === 0,
      unpinned.map((d) => `${d.fn}: ${d.why}`).join('; '));
    // The control: an unpinned definer function must be caught, or the
    // check above proved nothing.
    psql(bin, TEST_DB, ['-c', `create function public.t1087_unpinned() returns int language sql security definer as 'select 1'`]);
    const caught = JSON.parse(scalar(bin, TEST_DB, definerSql))
      .filter((d) => d.fn === 't1087_unpinned()' && pathVerdict(d.path));
    psql(bin, TEST_DB, ['-c', 'drop function public.t1087_unpinned()']);
    check('an unpinned SECURITY DEFINER function added for the control is caught', caught.length === 1);
    psql(bin, TEST_DB, ['-c', `create schema t1087_open; grant create on schema t1087_open to authenticated;
      create function public.t1087_open_path() returns int language sql security definer set search_path = t1087_open, public as 'select 1'`]);
    const caughtOpen = JSON.parse(scalar(bin, TEST_DB, definerSql))
      .filter((d) => d.fn === 't1087_open_path()' && pathVerdict(d.path));
    psql(bin, TEST_DB, ['-c', 'drop function public.t1087_open_path(); drop schema t1087_open']);
    check('and so is one whose search_path names a schema a client may create in', caughtOpen.length === 1);

    console.log('');
    console.log(`  note  ${covered} tables covered by an isolation fixture, ${closed.length} closed tables probed, ${policies.length} policies in force`);
  } finally {
    psqlRun(bin, 'postgres', ['-c', `drop database if exists ${TEST_DB} with (force)`]);
    if (work) {
      try { rmSync(work, { recursive: true, force: true }); } catch { /* leave it */ }
    }
  }
}

console.log('The row policies keep one traveller out of another traveller\'s rows (T083)');
console.log('--------------------------------------------------------------------------');

const bin = findPsql();
let skipped = false;
let skipReason = '';

if (!bin) {
  skipped = true;
  skipReason = 'psql was not found on PATH or at a standard PostgreSQL install path.';
} else {
  const r = psqlRun(bin, 'postgres', ['-At', '-c', 'select 1']);
  if (!r.ok) {
    skipped = true;
    skipReason = `could not connect to ${PG.user}@${PG.host}:${PG.port}. ${r.err.trim()}`;
  }
}

if (skipped) {
  console.log('');
  console.log('  SKIPPED. No database was reached, so NOTHING about the row policies');
  console.log('  was tested. This run proves nothing.');
  console.log(`  Reason: ${skipReason}`);
  console.log('');
  console.log('  To run it, point the script at a PostgreSQL server you can write to');
  console.log('  without a password prompt, for example a throwaway trust-auth cluster:');
  console.log('    initdb -D <dir> -U postgres --auth=trust');
  console.log('    pg_ctl -D <dir> -o "-p 55444" start');
  console.log('    PGPORT=55444 node continent-app/scripts/admin/test_rls_policies.mjs');
  console.log('');
  process.exit(0);
}

try {
  runTests(bin);
} catch (err) {
  failures += 1;
  console.error(`FAIL  the run aborted: ${err.message}`);
}

console.log('');
console.log(`${checks} assertions, ${checks - failures} passing, ${failures} failing.`);
if (failures) {
  console.error(`\n${failures} test(s) failed`);
  process.exit(1);
}
if (checks === 0) {
  // Vacuous-gate rule: zero assertions is not a pass.
  console.error('No assertions ran; treating this as a failure.');
  process.exit(1);
}
console.log('All row policy tests passed.');
