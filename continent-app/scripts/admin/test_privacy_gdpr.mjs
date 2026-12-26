/**
 * Privacy and GDPR, end to end on a local PostgreSQL (T1118, ROADMAP C9).
 *
 *   PGHOST=127.0.0.1 PGPORT=55444 PGUSER=postgres node continent-app/scripts/admin/test_privacy_gdpr.mjs
 *
 * WHAT IT PROVES, in order:
 *
 *   0. The whole stack applies (schema.sql, then every NNN_*.sql that is not
 *      a _down file), 069 included, with its self-check notice.
 *   1. CATALOGUE. Every table in public has a line in the retention table of
 *      docs/legal/ARTICLE30.md (section 2a). A migration that adds a table
 *      fails this run until the record says how long its rows are kept.
 *   2. EXPORT. Two travellers each own a row in every table below. The
 *      victim's export_user_data() is schema 5 (094), carries a row from each
 *      table (the schema 3 keys and the 069 keys, the waitlist sign-up with
 *      the account's own address included), and holds no id or address of
 *      the other traveller; the other traveller's export holds nothing of
 *      the victim's; a visitor cannot call it; the schema 3 body cannot be
 *      called by a client.
 *   3. DELETE. delete_user() as the victim, through the authenticated role.
 *      Afterwards no uuid column of any public table holds the victim's id
 *      and no text or jsonb column holds the victim's address, except the
 *      admin audit trail's opaque account id (kept on purpose, ARTICLE30
 *      section 4), which must no longer carry the address or handle, and
 *      except the upload queue, which names the files still to be removed. An
 *      account without a file in Storage leaves nothing there (092). The
 *      other traveller's rows are all still there; the VAT record
 *      (pass_grants) and the DSA record (content_reports) stay, anonymised.
 *   4. RETENTION. Rows older than their line and rows just inside it are
 *      written for each rule; privacy_retention_sweep() as the service role
 *      deletes exactly the old ones and reports the counts; a signed-in
 *      traveller cannot run it.
 *   5. DOWN. 069_privacy_gdpr_down.sql puts schema 3 back and removes the
 *      trigger and the sweep; 069 then applies again. 092's down file puts
 *      061's rule back, and 092 applies again.
 *   6. CIRCLE PHOTOS (093). Two travellers in one circle. One removes a
 *      photo, one deletes their account, the circle goes: each time exactly
 *      the files nobody uses any more are queued, never the other's. The
 *      count of old files changes nothing, and queueing them needs that very
 *      number. A traveller can read or call none of it. The scenarios in
 *      full: supabase/diagnostics/093_circle_photos_test.sql.
 *   7. CIRCLES IN THE EXPORT (094). Two travellers with a row in every circle
 *      table: each file holds their own rows, and nothing of the other. Every
 *      key of schema 4 is unchanged, but for the three of part 9. It works
 *      without 079. 094's down file puts the function of 069 back word for
 *      word, and undoing 069 before 094 leaves an export that works.
 *   8. 094 ON THE LIVE ORDER. The owner may apply 094 alone, so a second
 *      database gets what is live and nothing of NOT_LIVE: 094 up, down and up
 *      again. Before 080 to 087 it stops and changes nothing.
 *   9. THREE PEOPLE IN ONE TRIP, in that same database. Each file holds the own
 *      share, the totals and what they paid, and no id, name, amount or text of
 *      the other two, in shared costs and in saved trips; the function of today
 *      fails the same search. Then the later migrations come, and 094 again.
 *
 * It creates and drops the databases carta_t1118_test and
 * carta_t1118_live_test, one after the other, and never touches
 * the live project. With no server reachable it SKIPS loudly and exits 0
 * (run_harnesses.mjs counts that as a failure).
 */
import { spawnSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { readFileSync, readdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.CARTA_REPO_ROOT || resolve(here, '../../..');
const migrations = resolve(repoRoot, 'supabase/migrations');
const article30 = resolve(repoRoot, 'docs/legal/ARTICLE30.md');
const DB = 'carta_t1118_test';
const DB_LIVE = 'carta_t1118_live_test';
// What the live project has not got (2026-12-25): 094 must be complete without them.
const NOT_LIVE = ['079', '088', '089', '092', '093'];
const HELPERS_094 = `'privacy_own_share', 'privacy_trip_people', 'privacy_trip_cost', 'privacy_trip_extras', 'privacy_account_thing', 'privacy_drop_ids'`;
const PG = { host: process.env.PGHOST || '127.0.0.1', port: process.env.PGPORT || '5432', user: process.env.PGUSER || 'postgres' };
const PSQL = process.env.PSQL || 'psql';

let checks = 0;
let failures = 0;
const check = (name, cond, detail = '') => {
  checks += 1;
  if (cond) console.log(`  ok  ${name}`);
  else { failures += 1; console.error(`FAIL  ${name}${detail ? `: ${detail}` : ''}`); }
};

function run(db, args) {
  const r = spawnSync(PSQL, ['-h', PG.host, '-p', PG.port, '-U', PG.user, '-d', db, '-w', '-q',
    '-v', 'ON_ERROR_STOP=1', ...args], { encoding: 'utf8', env: { ...process.env, PGCLIENTENCODING: 'UTF8' } });
  // psql on Windows ends its lines with CRLF: left in, every table name and column type read as another word.
  return { ok: r.status === 0 && !r.error, out: String(r.stdout || '').replace(/\r/g, '').trim(), err: String(r.stderr || (r.error ? r.error.message : '')) };
}
const must = (db, args) => { const r = run(db, args); if (!r.ok) throw new Error(r.err.trim()); return r; };
const q = (sql) => must(DB, ['-At', '-c', sql]).out;
const firstError = (err) => (err.match(/ERROR:.*$/m) || [err.trim().split('\n')[0]])[0];

// The Supabase stand-ins (auth schema, API roles, default grants, Storage)
// are the RLS suite's, read from that file so the two can never drift.
function stubs() {
  const src = readFileSync(join(here, 'test_rls_policies.mjs'), 'utf8');
  const m = src.match(/const STUBS = `([\s\S]*?)`;/);
  if (!m) throw new Error('could not read STUBS from test_rls_policies.mjs');
  return m[1];
}

const VICTIM = '00000000-0000-0000-0000-00000000d001';
const OTHER = '00000000-0000-0000-0000-00000000d002';
const ADMIN = '00000000-0000-0000-0000-00000000d0ad';
const VICTIM_EMAIL = 'victim.t1118@example.test';
const OTHER_EMAIL = 'other.t1118@example.test';

const claims = (uid) => `set request.jwt.claims = '${JSON.stringify({ sub: uid, role: 'authenticated', aal: 'aal1' })}'`;
const asUser = (uid, sql) => run(DB, ['-At', '-c', 'set role authenticated', '-c', claims(uid), '-c', sql]);
const asService = (sql) => run(DB, ['-At', '-c', 'set role service_role', '-c', `set request.jwt.claims = '{"role":"service_role"}'`, '-c', sql]);
const asAnon = (sql) => run(DB, ['-At', '-c', 'set role anon', '-c', `set request.jwt.claims = '{"role":"anon"}'`, '-c', sql]);

/** One row of the traveller's in every table the export and the delete must cover. */
function seed(uid, tag, email) {
  const tid = `00000000-0000-0000-0000-0000000${tag}a01`;
  const gid = `00000000-0000-0000-0000-0000000${tag}b01`;
  const lid = `00000000-0000-0000-0000-0000000${tag}c01`;
  must(DB, ['-c', `
    insert into public.user_settings (user_id) values ('${uid}');
    insert into public.saved_trips (user_id, destination_id, city) values ('${uid}', 'd-${tag}', 'City ${tag}');
    insert into public.trip_plans (id, user_id, label) values ('${tid}', '${uid}', 'Trip ${tag}');
    insert into public.day_plans (user_id, plan_id, payload) values ('${uid}', 'p-${tag}', '{"a":1}');
    insert into public.account_things (user_id, kind, item_id, body) values ('${uid}', 'kept', 'k-${tag}', '{"x":1}');
    insert into public.ask_chats (user_id, chat_id, title, turns) values ('${uid}', 'chat${tag}xx', 'Chat', '[]');
    insert into public.email_prefs (user_id) values ('${uid}');
    insert into public.email_log (user_id, kind, ref) values ('${uid}', 'trip_reminder', 'r-${tag}');
    insert into public.feedback (user_id, email, kind, message) values ('${uid}', '${email}', 'idea', 'Feedback from ${tag}');
    insert into public.content_reports (reason, source_hash, source_header, reporter_id, contact_email, reporter_name, target_kind, target_id)
      values ('A report long enough ${tag}', 'h-${tag}', 'none', '${uid}', '${email}', 'Name ${tag}', 'byline', 'b-${tag}');
    insert into public.paywall_events (user_id, event) values ('${uid}', 'shown');
    insert into public.edge_errors (user_id, fn, code, origin) values ('${uid}', 'plan-day', 'ai_timeout', 'edge');
    insert into public.ai_model_events (user_id, model, kind) values ('${uid}', 'm', 'plan');
    insert into public.pass_grants (user_id, tier, session_id, expires_at, amount_cents, currency, buyer_country)
      values ('${uid}', 'trip', 'cs_${tag}', now() + interval '30 days', 900, 'eur', 'BE');
    insert into public.group_trips (id, owner_id, title) values ('${gid}', '${uid}', 'Group ${tag}');
    insert into public.group_trip_members (group_id, user_id, status) values ('${gid}', '${uid}', 'joined') on conflict do nothing;
    insert into public.shared_lists (id, owner_id, name) values ('${lid}', '${uid}', 'List ${tag}');
    insert into public.shared_list_members (list_id, user_id) values ('${lid}', '${uid}') on conflict do nothing;
    insert into public.user_uploads (owner, kind, layer, item_id, storage_path, declared_bytes, licence, credit, terms_version)
      values ('${uid}', 'photo', 'trail', 't-${tag}', '${uid}/x-${tag}.jpg', 10, 'platform', 'Me ${tag}', 'v1');
  `]);
  // The waitlist through its own function, as the Edge Function writes it.
  const w = asService(`select public.waitlist_join('${email}', 'en', 'home')`);
  if (!w.ok) throw new Error(`waitlist_join: ${w.err}`);
  // An admin action about the account, with the address in its detail as 064 writes it.
  must(DB, ['-c', `insert into public.admin_audit_log (actor, action, target_user, detail)
    values ('${ADMIN}', 'reset_quota', '${uid}', jsonb_build_object('email', '${email}', 'handle', 'h${tag}', 'reason', 'support ticket'))`]);
}

/** Every (table, column, count) where a uuid column holds `uid` or a text/jsonb column holds `email`. */
function traces(uid, email) {
  const cols = q(`select table_name || '.' || column_name || '.' || data_type
                    from information_schema.columns c
                    join pg_class k on k.relname = c.table_name and k.relkind = 'r'
                    join pg_namespace n on n.oid = k.relnamespace and n.nspname = 'public'
                   where c.table_schema = 'public' and data_type in ('uuid', 'text', 'jsonb')`).split('\n').filter(Boolean);
  const hits = [];
  for (const c of cols) {
    const [t, col, type] = c.split('.');
    const pred = type === 'uuid' ? `"${col}" = '${uid}'`
      // Anywhere in the text: a storage path starts with the id.
      : type === 'text' ? `"${col}" ilike '%${email}%' or "${col}" like '%${uid}%'`
        : `"${col}"::text ilike '%${email}%' or "${col}"::text like '%${uid}%'`;
    const n = Number(q(`select count(*) from public."${t}" where ${pred}`));
    if (n > 0) hits.push(`${t}.${col}=${n}`);
  }
  return hits;
}

function runTests() {
  let work = null;
  try {
    run('postgres', ['-c', `drop database if exists ${DB} with (force)`]);
    must('postgres', ['-c', `create database ${DB}`]);
    work = mkdtempSync(join(tmpdir(), 'carta-t1118-'));
    const stubFile = join(work, 'stubs.sql');
    writeFileSync(stubFile, stubs(), 'utf8');
    must(DB, ['-f', stubFile]);
    must(DB, ['-f', resolve(migrations, '../schema.sql')]);

    const files = readdirSync(migrations)
      .filter((f) => /^\d{3}_.*\.sql$/.test(f) && !/_down\.sql$/.test(f))
      .sort((a, b) => Number(a.slice(0, 3)) - Number(b.slice(0, 3)));
    let failedAt = null;
    for (const f of files) {
      const r = run(DB, ['-f', resolve(migrations, f)]);
      if (!r.ok) { failedAt = `${f}: ${firstError(r.err)}`; break; }
      if (f.startsWith('069_')) check('069 applies and its self-check passes', /privacy self-check passed/.test(r.err), r.err.slice(0, 200));
    }
    check(`the stack applies (${files.length} migrations)`, !failedAt, failedAt || '');
    if (failedAt) throw new Error(failedAt);
    check('069 is in the stack', files.some((f) => f.startsWith('069_')));

    // ---------------------------------------------------------------- 1
    console.log('\n  1. Every table in public has a retention line in ARTICLE30.md section 2a:');
    const doc = readFileSync(article30, 'utf8');
    const sec = (doc.split(/^## 2a\./m)[1] || '').split(/^## /m)[0];
    check('ARTICLE30.md has a section 2a', sec.length > 200);
    const tables = q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                       where n.nspname = 'public' and c.relkind = 'r' order by 1`).split('\n').filter(Boolean);
    const missing = tables.filter((t) => !new RegExp(`^\\|[^\\n]*\`${t}\``, 'm').test(sec));
    check(`all ${tables.length} tables are listed with a retention line`, missing.length === 0, missing.join(', '));
    check('the catalogue is not suspiciously small (>= 60 tables)', tables.length >= 60, String(tables.length));

    // ---------------------------------------------------------------- 2
    console.log('\n  2. Export:');
    must(DB, ['-c', `insert into auth.users (id, email) values
      ('${VICTIM}', '${VICTIM_EMAIL.replace('victim', 'Victim')}'), ('${OTHER}', '${OTHER_EMAIL}'), ('${ADMIN}', 'admin.t1118@example.test')`]);
    seed(VICTIM, 'd1', VICTIM_EMAIL);
    seed(OTHER, 'd2', OTHER_EMAIL);
    // A cross-traveller row: the other traveller is a member of the victim's
    // group, and the victim paid an expense the other created.
    must(DB, ['-c', `insert into public.group_trip_members (group_id, user_id, status, invited_by)
      values ('00000000-0000-0000-0000-0000000d1b01', '${OTHER}', 'joined', '${VICTIM}')`]);

    const exp = (uid) => { const r = asUser(uid, 'select public.export_user_data()::text'); try { return r.ok ? JSON.parse(r.out) : { _err: r.err }; } catch { return { _err: r.out }; } };
    const mine = exp(VICTIM);
    check('the victim\'s export is schema 5', mine.schema === 5, JSON.stringify(mine).slice(0, 160));
    const nonEmpty = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(v));
    for (const key of ['tripPlans', 'dayPlans', 'feedback', 'reportsFiled', 'paywallEvents', 'edgeErrors', 'aiModelEvents',
      'passGrants', 'accountActions', 'settings', 'savedTrips', 'askChats', 'accountThings', 'emailPrefs', 'emailLog',
      'uploads', 'friendVisibility', 'waitlist']) {
      if (key === 'friendVisibility') continue; // no row seeded: the key must exist
      check(`export: ${key} holds the victim's row`, nonEmpty(mine[key]), JSON.stringify(mine[key]).slice(0, 100));
    }
    check('export: profile and entitlement keys from schema 3 are still there', 'profile' in mine && 'entitlement' in mine);
    check('export: friendVisibility, joinRequests and coplanLinks keys exist', ['friendVisibility', 'joinRequests', 'coplanLinks'].every((k) => Array.isArray(mine[k])));
    check('export: groupTrips owned and memberships', nonEmpty(mine.groupTrips?.owned) && nonEmpty(mine.groupTrips?.memberships));
    check('export: sharedLists owned and memberships', nonEmpty(mine.sharedLists?.owned) && nonEmpty(mine.sharedLists?.memberships));
    check('export: the waitlist row is the account\'s own address (matched without case)', mine.waitlist?.[0]?.email === VICTIM_EMAIL, JSON.stringify(mine.waitlist));
    check('export: the waitlist send bookkeeping stays out', mine.waitlist?.[0] && !('send_count' in mine.waitlist[0]));
    check('export: no tombstoned thing', (mine.accountThings || []).every((r) => r.deleted_at == null));
    const mineText = JSON.stringify(mine);
    check('export: the other traveller\'s id and address are nowhere in the file', !mineText.includes(OTHER) && !mineText.includes(OTHER_EMAIL));
    const theirs = JSON.stringify(exp(OTHER));
    check('the other traveller\'s export holds nothing of the victim\'s', !theirs.includes(VICTIM) && !theirs.includes(VICTIM_EMAIL) && !theirs.includes('Trip d1'));
    const anon = asAnon('select public.export_user_data()');
    check('a visitor cannot call the export', !anon.ok && /permission denied/.test(anon.err), firstError(anon.err));
    const v3 = asUser(VICTIM, 'select public.export_user_data_v3()');
    check('a signed-in traveller cannot call the schema 3 body directly', !v3.ok && /permission denied/.test(v3.err), firstError(v3.err));
    const helper = asUser(VICTIM, `select public.privacy_rows('trip_plans', 'true', '{}', null)`);
    check('nor the row helper (which would read any table)', !helper.ok && /permission denied/.test(helper.err), firstError(helper.err));

    // ---------------------------------------------------------------- 3
    console.log('\n  3. Delete:');
    // The control: without 069's trigger, a deletion leaves the waitlist
    // address, the feedback and the audit detail behind, and the probe says so.
    const CONTROL = '00000000-0000-0000-0000-00000000d0c0';
    const CONTROL_EMAIL = 'control.t1118@example.test';
    must(DB, ['-c', `insert into auth.users (id, email) values ('${CONTROL}', '${CONTROL_EMAIL}')`]);
    seed(CONTROL, 'dc', CONTROL_EMAIL);
    must(DB, ['-c', 'alter table auth.users disable trigger on_auth_user_deleted_privacy']);
    must(DB, ['-c', `delete from auth.users where id = '${CONTROL}'`]);
    must(DB, ['-c', 'alter table auth.users enable trigger on_auth_user_deleted_privacy']);
    const controlLeft = traces(CONTROL, CONTROL_EMAIL).filter((h) => !h.startsWith('admin_audit_log.target'));
    check('control: with the trigger off, a deletion leaves the address behind and the probe sees it',
      ['waitlist_signups.email', 'feedback.email', 'admin_audit_log.detail'].every((t) => controlLeft.some((h) => h.startsWith(`${t}=`))),
      controlLeft.join(' '));

    // 092: an account that never uploaded has no folder to remove, so its id does not stay in the queue.
    const PLAIN = '00000000-0000-0000-0000-00000000d0e0';
    must(DB, ['-c', `insert into auth.users (id, email) values ('${PLAIN}', 'plain.t1118@example.test')`]);
    must(DB, ['-c', `delete from auth.users where id = '${PLAIN}'`]);
    const plainQueued = () => q(`select count(*) from public.upload_purge_queue where path like '${PLAIN}%'`);
    check('an account without uploads leaves nothing in the queue', plainQueued() === '0');

    must(DB, ['-c', `insert into storage.objects (bucket_id, name) values ('user-uploads', '${VICTIM}/x-d1.jpg'), ('user-uploads', '${VICTIM}/no-row.jpg')`]);
    const before = traces(VICTIM, VICTIM_EMAIL);
    check('before: the victim\'s id or address is in many tables (the probe sees them)', before.length >= 20, before.join(' '));
    const otherBefore = traces(OTHER, OTHER_EMAIL);
    const del = asUser(VICTIM, 'select public.delete_user()');
    check('delete_user() runs as the victim', del.ok, firstError(del.err));
    check('the auth user is gone', q(`select count(*) from auth.users where id = '${VICTIM}'`) === '0');
    const after = traces(VICTIM, VICTIM_EMAIL);
    const allowed = ['admin_audit_log.target_user', 'admin_audit_log.target', 'upload_purge_queue.path'];
    const left = after.filter((h) => !allowed.some((a) => h.startsWith(`${a}=`)));
    check('after: no table holds the victim\'s id or address, beyond the audit trail\'s opaque id and the files still to be removed', left.length === 0, left.join(' '));
    check('the audit row is still there and lost the address and handle',
      q(`select count(*) from public.admin_audit_log where target_user = '${VICTIM}' and not (detail ? 'email') and not (detail ? 'handle') and detail ->> 'reason' = 'support ticket'`) === '1');
    check('the waitlist sign-up with the account\'s address is gone', q(`select count(*) from public.waitlist_signups where email = '${VICTIM_EMAIL}'`) === '0');
    check('the VAT record stays, anonymised', q(`select count(*) from public.pass_grants where session_id = 'cs_d1' and user_id is null`) === '1');
    check('the DSA report stays, without contact address or name',
      q(`select count(*) from public.content_reports where target_id = 'b-d1' and reporter_id is null and contact_email is null and reporter_name is null`) === '1');
    check('the uploaded file and the folder are queued for removal (061, 092)',
      q(`select string_agg(path, ' ' order by path) from public.upload_purge_queue where path like '${VICTIM}/%'`) === `${VICTIM}/ ${VICTIM}/x-d1.jpg`);
    const otherAfter = traces(OTHER, OTHER_EMAIL);
    const otherLost = otherBefore.filter((h) => !otherAfter.includes(h)).filter((h) => !h.startsWith('group_trip_members.'));
    check('every row of the other traveller is still there (their membership of the victim\'s group goes with the group)', otherLost.length === 0, otherLost.join(' '));
    check('the other traveller\'s waitlist sign-up is untouched', q(`select count(*) from public.waitlist_signups where email = '${OTHER_EMAIL}'`) === '1');

    // ---------------------------------------------------------------- 4
    console.log('\n  4. Retention sweep:');
    must(DB, ['-c', `
      insert into public.ai_plan_cache (hash, payload, model, created_at) values ('old', '{}', 'm', now() - interval '8 days'), ('new', '{}', 'm', now() - interval '6 days');
      insert into public.edge_errors (fn, code, origin, at) values ('plan-day', 'ai_error', 'edge', now() - interval '91 days'), ('plan-day', 'ai_error', 'edge', now() - interval '89 days');
      insert into public.paywall_events (event, at) values ('shown', now() - interval '181 days'), ('shown', now() - interval '179 days');
      insert into public.feedback (kind, message, created_at) values ('idea', 'old', now() - interval '25 months'), ('idea', 'recent', now() - interval '23 months');
      insert into public.admin_audit_log (actor, action, created_at) values ('${ADMIN}', 'note', now() - interval '37 months'), ('${ADMIN}', 'note', now() - interval '35 months');
      insert into public.email_log (user_id, kind, ref, sent_at) values ('${OTHER}', 'price_drop', 'old', now() - interval '401 days'), ('${OTHER}', 'price_drop', 'new', now() - interval '399 days');
      insert into public.ai_model_events (user_id, model, kind, created_at) values ('${OTHER}', 'old', 'plan', now() - interval '181 days'), ('${OTHER}', 'new', 'plan', now() - interval '179 days');
      insert into public.coplan_link_attempts (user_id, at) values ('${OTHER}', now() - interval '8 days'), ('${OTHER}', now() - interval '6 days');
      insert into public.waitlist_signups (email, created_at) values ('stale.t1118@example.test', now() - interval '31 days'), ('fresh.t1118@example.test', now() - interval '29 days');
      insert into public.waitlist_signups (email, created_at, confirmed_at) values ('kept.t1118@example.test', now() - interval '400 days', now() - interval '399 days');
    `]);
    const gv = run(DB, ['-c', `insert into public.guide_views (plan_id, day, viewer) values
      ('00000000-0000-0000-0000-0000000d2a01', current_date - 2, repeat('a', 64)), ('00000000-0000-0000-0000-0000000d2a01', current_date - 1, repeat('b', 64))`]);
    check('guide_views seeded (two days ago and yesterday)', gv.ok, firstError(gv.err));
    const denied = asUser(OTHER, 'select public.privacy_retention_sweep()');
    check('a signed-in traveller cannot run the sweep', !denied.ok && /permission denied/.test(denied.err), firstError(denied.err));
    const sw = asService('select public.privacy_retention_sweep()::text');
    check('the service role runs the sweep', sw.ok, firstError(sw.err));
    let counts = {};
    try { counts = JSON.parse(sw.out); } catch { /* checked below */ }
    check('it reports a count per rule', ['ai_plan_cache', 'edge_errors', 'paywall_events', 'feedback', 'admin_audit_log', 'email_log',
      'ai_model_events', 'coplan_link_attempts', 'waitlist_signups', 'guide_views', 'parse_failures', 'moderation'].every((k) => k in counts), sw.out);
    const pair = (label, sql, keep) => check(`${label}: the old row went, the one inside the line stayed`, q(sql) === keep, q(sql));
    pair('ai_plan_cache (7 days)', `select string_agg(hash, ',' order by hash) from public.ai_plan_cache`, 'new');
    pair('edge_errors (90 days)', `select count(*) from public.edge_errors where at < now() - interval '80 days'`, '1');
    pair('paywall_events (180 days)', `select count(*) from public.paywall_events where at < now() - interval '170 days'`, '1');
    pair('feedback (2 years)', `select string_agg(message, ',') from public.feedback where created_at < now() - interval '20 months'`, 'recent');
    pair('admin_audit_log (3 years)', `select count(*) from public.admin_audit_log where created_at < now() - interval '30 months'`, '1');
    pair('email_log (400 days)', `select string_agg(ref, ',') from public.email_log where kind = 'price_drop'`, 'new');
    pair('ai_model_events (180 days)', `select string_agg(model, ',') from public.ai_model_events where user_id = '${OTHER}' and model in ('old', 'new')`, 'new');
    pair('coplan_link_attempts (7 days)', `select count(*) from public.coplan_link_attempts where user_id = '${OTHER}'`, '1');
    pair('guide_views (yesterday and today)', `select string_agg(left(viewer, 4), ',') from public.guide_views`, 'bbbb');
    pair('waitlist (unconfirmed after 30 days; confirmed kept)', `select string_agg(split_part(email, '.', 1), ',' order by email) from public.waitlist_signups where email like '%.t1118@%' and email not like 'other%' and email not like 'control%'`, 'fresh,kept');
    const again = asService('select public.privacy_retention_sweep()::text');
    let again2 = {};
    try { again2 = JSON.parse(again.out); } catch { /* below */ }
    check('a second sweep finds nothing left to delete', again.ok && again2.ai_plan_cache === 0 && again2.feedback === 0 && again2.edge_errors === 0, again.out);

    // ---------------------------------------------------------------- 5
    console.log('\n  5. Down and up again:');
    const down = run(DB, ['-f', resolve(migrations, '069_privacy_gdpr_down.sql')]);
    check('069_privacy_gdpr_down.sql applies', down.ok, firstError(down.err));
    const back = asUser(OTHER, 'select (public.export_user_data() ->> \'schema\')');
    check('after the down file the export is schema 3 again and callable', back.ok && back.out === '3', back.out || firstError(back.err));
    check('the erase trigger and the sweep are gone',
      q(`select count(*) from pg_trigger where tgname = 'on_auth_user_deleted_privacy'`) === '0'
      && q(`select count(*) from pg_proc where proname in ('privacy_retention_sweep', 'privacy_rows', 'export_user_data_v3')`) === '0');
    const up = run(DB, ['-f', resolve(migrations, '069_privacy_gdpr.sql')]);
    check('069 applies again after its down file', up.ok && /privacy self-check passed/.test(up.err), firstError(up.err));
    const twice = run(DB, ['-f', resolve(migrations, '069_privacy_gdpr.sql')]);
    check('and a second paste is safe', twice.ok && /privacy self-check passed/.test(twice.err), firstError(twice.err));
    const down92 = run(DB, ['-f', resolve(migrations, '092_purge_queue_min_down.sql')]);
    must(DB, ['-c', `insert into auth.users (id) values ('${PLAIN}')`]);
    must(DB, ['-c', `delete from auth.users where id = '${PLAIN}'`]);
    check('092 down: every deleted account queues its folder again, as in 061', down92.ok && plainQueued() === '1', firstError(down92.err));
    const up92 = run(DB, ['-f', resolve(migrations, '092_purge_queue_min.sql')]);
    check('092 again: the empty folder leaves the queue, the one with files stays', up92.ok && /purge queue self-check passed/.test(up92.err)
      && plainQueued() === '0' && q(`select count(*) from public.upload_purge_queue where path = '${VICTIM}/'`) === '1', firstError(up92.err));
    const four = asUser(OTHER, 'select (public.export_user_data() ->> \'schema\')');
    check('069 pasted after 094 puts schema 4 back (094 says: paste it again)', four.ok && four.out === '4', four.out || firstError(four.err));

    circlePhotos();
    exportCircles();
  } finally {
    run('postgres', ['-c', `drop database if exists ${DB} with (force)`]);
    if (work) { try { rmSync(work, { recursive: true, force: true }); } catch { /* leave it */ } }
  }
}

const CASS = '00000000-0000-4000-8000-0000000ca550'; // owns the circle
const DIRK = '00000000-0000-4000-8000-00000000d14c'; // is a member of it
const sqlFile = (f) => run(DB, ['-f', resolve(migrations, f)]);
const everyId = (rows) => rows.split('\n').filter(Boolean);

/** 6. The photos of a circle's chat (093). */
function circlePhotos() {
  console.log('\n  6. Circle photos (093):');
  const circle = '0c0c0c0c-0000-4000-8000-0000000000a6';
  const other = '0c0c0c0c-0000-4000-8000-0000000000b6';
  const file = (c, n) => `${c}/0f0f0f0f-0000-4000-8000-${String(n).padStart(12, '0')}.jpg`;
  const put = (c, n, who, age = '0 days') => must(DB, ['-c', `insert into storage.objects (bucket_id, name, owner_id, metadata, created_at)
    values ('circle-album', '${file(c, n)}', '${who}', '{"size": 100}', now() - interval '${age}')`]);
  const post = (c, n, who) => { const x = asUser(who, `insert into public.circle_messages (circle_id, kind, photo_path) values ('${c}', 'photo', '${file(c, n)}')`); if (!x.ok) throw new Error(x.err); };
  const queued = () => q(`select coalesce(string_agg(right(path, 6), ' ' order by path), '') from public.circle_photo_purge_queue`).replace(/\.jpg/g, '').replace(/\b0+/g, '');

  must(DB, ['-c', `insert into auth.users (id, email) values ('${CASS}', 'cass.c9@example.test'), ('${DIRK}', 'dirk.c9@example.test');
    insert into public.circles (id, owner_id, name) values ('${circle}', '${CASS}', 'Photos'), ('${other}', '${CASS}', 'Second');
    insert into public.circle_members (circle_id, user_id, status) values ('${circle}', '${DIRK}', 'joined'), ('${other}', '${DIRK}', 'joined')`]);
  for (const [n, who] of [[1, CASS], [2, DIRK], [3, DIRK]]) { put(circle, n, who); post(circle, n, who); }
  put(circle, 4, DIRK); // uploaded, never posted
  put(other, 5, CASS); post(other, 5, CASS);
  put(other, 6, CASS, '3 days'); // left behind
  check('nothing is queued while every message is there', queued() === '', queued());

  asUser(DIRK, `delete from public.circle_messages where photo_path = '${file(circle, 2)}'`);
  check('a photo its author removes is queued', queued() === '2', queued());

  const count = asService('select public.circle_photos_left_behind()::text');
  check('the count finds the one old file without a message', count.ok && JSON.parse(count.out).files === 1 && JSON.parse(count.out).bytes === 100, count.out || firstError(count.err));
  for (const arg of ['', 'null', '2']) asService(`select public.circle_photos_queue_left_behind(${arg})`);
  check('counting, and queueing without the right number, change nothing', queued() === '2', queued());
  for (const [what, sql] of [['the queue', 'select * from public.circle_photo_purge_queue'], ['the count', 'select public.circle_photos_left_behind()'],
    ['the function that queues', 'select public.circle_photos_queue_left_behind(1)'], ['the paths', 'select * from public.circle_photos_unused()']]) {
    const mineTry = asUser(CASS, sql);
    const anonTry = asAnon(sql);
    check(`a traveller and a visitor cannot use ${what}`, [mineTry, anonTry].every((x) => !x.ok && /permission denied/.test(x.err)), firstError(mineTry.err));
  }
  const old = asService('select public.circle_photos_queue_left_behind(1)::text');
  check('with the number just read, the old file is queued', old.ok && JSON.parse(old.out).queued === 1 && queued() === '2 6', `${old.out} ${queued()}`);

  const gone = asUser(DIRK, 'select public.delete_user()');
  check('one of the two deletes their account: their photos are queued, posted or not, and the other\'s are not', gone.ok && queued() === '2 3 4 6', `${queued()} ${firstError(gone.err)}`);
  check('the queue does not hold the id of the account that is gone', !q('select string_agg(path, \' \') from public.circle_photo_purge_queue').includes(DIRK));
  check('the other\'s messages are still there', q(`select count(*) from public.circle_messages where author = '${CASS}'`) === '2');
  asUser(CASS, `delete from public.circles where id = '${circle}'`);
  check('the circle is deleted: everything in it is queued, nothing of the other circle', queued() === '1 2 3 4 6', queued());

  const down = sqlFile('093_circle_photos_down.sql');
  const down2 = sqlFile('093_circle_photos_down.sql');
  const up = sqlFile('093_circle_photos.sql');
  const up2 = sqlFile('093_circle_photos.sql');
  check('093 down and up again, each twice, keeps what waits', down.ok && down2.ok && up.ok && up2.ok && /circle photos self-check passed/.test(up2.err)
    && queued() === '1 2 3 4 6', [down, down2, up, up2].map((x) => (x.ok ? 'ok' : firstError(x.err))).join(' '));
  must(DB, ['-c', `delete from auth.users where id = '${CASS}'`]);
  check('the owner\'s account goes: the last circle\'s photos are queued too', queued() === '1 2 3 4 5 6', queued());
}

/** 7. The circles in the export (094). */
function exportCircles() {
  console.log('\n  7. Circles in the export (094):');
  const theirs = (sql) => q(sql); // one value, read as the superuser
  const def = () => theirs(`select md5(pg_get_functiondef('public.export_user_data()'::regprocedure)) || ' ' || (select string_agg(a::text, ',' order by a::text) from pg_proc p, unnest(p.proacl) a where p.oid = 'public.export_user_data()'::regprocedure)`);
  const of069 = def();
  const up = sqlFile('094_export_circles.sql');
  const up2 = sqlFile('094_export_circles.sql');
  check('094 applies, and a second time', up.ok && up2.ok && /circle export self-check passed/.test(up2.err), firstError(up.err || up2.err));

  // Every value of a traveller is unlike any of the other's, so a leak shows as text.
  const K = { [CASS]: { t: 'cass', n: 1, circle: '0c0c0c0c-0000-4000-8000-0000000000c1' }, [DIRK]: { t: 'dirk', n: 2, circle: '0c0c0c0c-0000-4000-8000-0000000000d1' } };
  const both = [CASS, DIRK];
  const id = (n, k) => `0e0e0e0e-0000-4000-8000-000000000${n}${String(k).padStart(2, '0')}`;
  must(DB, ['-c', `insert into auth.users (id, email) values ('${CASS}', 'cass.c9@example.test'), ('${DIRK}', 'dirk.c9@example.test')`]);
  must(DB, ['-c', `update public.profiles set display_name = case when user_id = '${CASS}' then 'Cass-name' else 'Dirk-name' end where user_id in ('${CASS}', '${DIRK}')`]);
  for (const u of both) must(DB, ['-c', `insert into public.circles (id, owner_id, name, travel_style) values ('${K[u].circle}', '${u}', 'circle-of-${K[u].t}', '{"name": "style-of-${K[u].t}"}')`]);
  for (const [i, u] of both.entries()) {
    const o = both[1 - i];
    const { t, n } = K[u];
    // Each is in the other's circle, and does everything in both.
    must(DB, ['-c', `insert into public.circle_members (circle_id, user_id, status, invited_by) values ('${K[o].circle}', '${u}', 'joined', '${o}')`]);
    must(DB, ['-c', `update public.circle_members set home_airport = '${n === 1 ? 'BRU' : 'OPO'}', start_town = 'town-of-${t}', reply = 'in' where user_id = '${u}'`]);
    must(DB, ['-c', `update public.circles set cover_place = 'cover-of-${t}', cover_by = '${u}' where id = '${K[o].circle}'`]);
    [K[u].circle, K[o].circle].forEach((c, k) => must(DB, ['-c', `
      insert into public.circle_proposals (id, circle_id, destination_id, created_by) values ('${id(n, 10 + k)}', '${c}', 'place-of-${t}', '${u}');
      insert into public.circle_availability (circle_id, user_id, start_date, end_date) values ('${c}', '${u}', '203${n}-05-01', '203${n}-05-09');
      insert into public.circle_budgets (circle_id, user_id, max_trip) values ('${c}', '${u}', ${n}7${n}7);
      insert into public.circle_style_ok (circle_id, user_id, style_rev) values ('${c}', '${u}', 1);
      insert into public.circle_notes (id, circle_id, step, author, body) values ('${id(n, 20 + k)}', '${c}', 'who', '${u}', 'note-of-${t}');
      insert into public.circle_messages (id, circle_id, author, kind, body) values ('${id(n, 30 + k)}', '${c}', '${u}', 'text', 'text-of-${t}');
      insert into public.circle_messages (id, circle_id, author, kind, photo_path) values ('${id(n, 40 + k)}', '${c}', '${u}', 'photo', '${c}/${id(n, 50 + k)}.jpg');
      insert into public.circle_seats (circle_id, name, created_by) values ('${c}', 'seat-by-${t}', '${u}');
      insert into public.circle_seats (circle_id, name, created_by, claimed_by, claimed_at) values ('${c}', 'taken-by-${n === 1 ? 'dirk' : 'cass'}', '${u}', '${o}', now())`]));
  }
  // Votes and hearts, on their own and on the other's.
  for (const u of both) must(DB, ['-c', `
    insert into public.circle_votes (circle_id, proposal_id, user_id, value) select circle_id, id, '${u}', 1 from public.circle_proposals where created_by in ('${CASS}', '${DIRK}');
    insert into public.circle_reactions (message_id, user_id) select id, '${u}' from public.circle_messages where author in ('${CASS}', '${DIRK}') and kind = 'text'`]);
  // A group trip with its own seats (083's second table): one each added, and one each took.
  const trip = '0d0d0d0d-0000-4000-8000-0000000000e1';
  must(DB, ['-c', `insert into public.group_trips (id, owner_id, title) values ('${trip}', '${CASS}', 'Seats')`]);
  for (const [i, u] of both.entries()) must(DB, ['-c', `insert into public.group_trip_seats (id, group_id, name, created_by, claimed_by, claimed_at) values
    ('${id(K[u].n, 81)}', '${trip}', 'seat-by-${K[u].t}', '${u}', null, null),
    ('${id(K[u].n, 82)}', '${trip}', 'taken-by-${K[both[1 - i]].t}', '${u}', '${both[1 - i]}', now())`]);
  // One purse with a cost of each, shared and paid across, and a ledger by link of each (079).
  must(DB, ['-c', `insert into public.friendships (requester_id, addressee_id, status) values ('${CASS}', '${DIRK}', 'accepted')`]);
  const purse = asUser(CASS, `select public.circle_purse_group('${K[CASS].circle}') ->> 'group'`);
  check('the circle has a purse', purse.ok && purse.out.length === 36, purse.out || firstError(purse.err));
  for (const [i, u] of both.entries()) {
    const o = both[1 - i];
    const { t, n } = K[u];
    must(DB, ['-c', `
      insert into public.group_trip_expenses (id, group_id, paid_by, created_by, amount_cents, description, split_among, shares)
        values ('${id(n, 60)}', '${purse.out}', '${o}', '${u}', ${n}000, 'cost-of-${t}', array['${u}', '${o}']::uuid[], '{"${u}": ${n}, "${o}": ${n * 1000 - n}}');
      insert into public.group_trip_settlements (id, group_id, from_user, to_user, amount_cents, created_by) values ('${id(n, 61)}', '${purse.out}', '${u}', '${o}', ${n}5, '${u}');
      insert into public.cost_ledgers (id, owner_id, client_ref, title) values ('${id(n, 70)}', '${u}', 'r${n}', 'ledger-of-${t}');
      insert into public.cost_ledger_people (id, ledger_id, name, user_id) values ('${id(n, 71)}', '${id(n, 70)}', 'person-${t}', '${u}'), ('${id(n, 72)}', '${id(n, 70)}', 'guest of ${n}', '${o}');
      insert into public.cost_ledger_entries (id, ledger_id, client_id, paid_by, amount_cents, description, shares, created_by_person)
        values ('${id(n, 73)}', '${id(n, 70)}', 'c${n}', '${id(n, 72)}', 1000, 'link-cost-of-${t}', '{"${id(n, 71)}": 400, "${id(n, 72)}": 600}', '${id(n, 71)}');
      insert into public.cost_ledger_links (ledger_id, token_hash, created_by) values ('${id(n, 70)}', repeat('${n}', 64), '${u}')`]);
  }

  const read = (u, fn = 'export_user_data') => {
    const r = fn === 'export_user_data' ? asUser(u, 'select public.export_user_data()::text')
      : run(DB, ['-At', '-c', claims(u), '-c', `select public.${fn}()::text`]);
    try { return JSON.parse(r.out); } catch { return { _err: r.err }; }
  };
  const counts = { owned: 1, memberships: 2, covers: 1, proposals: 2, votes: 4, dates: 2, budgets: 2, styleOks: 2, notes: 2, hearts: 4, seats: 6 };
  for (const [i, u] of both.entries()) {
    const o = both[1 - i];
    const { t, n } = K[u];
    const mine = read(u);
    const c = mine.circles || {};
    check(`${t}: schema 5 with every circle row of their own`, mine.schema === 5 && Object.entries(counts).every(([k, x]) => c[k]?.length === x),
      mine._err || Object.entries(counts).map(([k, x]) => `${k}=${c[k]?.length}/${x}`).join(' '));
    // Text and photo in both circles, and the two cards 087 wrote for the places.
    const kinds = (k) => (c.messages || []).filter((m) => m.kind === k).length;
    check(`${t}: messages, photo paths and cards`, kinds('text') === 2 && kinds('photo') === 2 && kinds('proposal') === 2
      && c.messages.filter((m) => m.photoPath?.startsWith(m.circleId)).length === 2, JSON.stringify(c.messages).slice(0, 200));
    check(`${t}: the name, style and cover are their own`, c.owned?.[0]?.name === `circle-of-${t}` && c.owned[0].travelStyle?.name === `style-of-${t}` && c.covers?.[0]?.place === `cover-of-${t}`);
    check(`${t}: a vote and a heart name only their own place and message`, c.votes.filter((v) => v.ownProposalId).length === 2 && c.hearts.filter((h) => h.ownMessageId).length === 2);
    check(`${t}: the purse line with their own share, and the payment they entered`, c.purse?.costs?.length === 1 && c.purse.costs[0].myShareCents === n
      && c.purse.costs[0].paidByMe === false && c.purse.payments?.length === 1 && c.purse.payments[0].paidByMe === true, JSON.stringify(c.purse));
    check(`${t}: the ledger by link, its link without the hash, and the line they entered (079)`, mine.linkCosts?.links?.length === 1
      && !JSON.stringify(mine.linkCosts).includes(String(n).repeat(64)) && mine.linkCosts?.ledgers?.length === 1 && mine.linkCosts.costs?.length === 1 && mine.linkCosts.costs[0].myShareCents === 400, JSON.stringify(mine.linkCosts));

    const gs = mine.groupSeats || [];
    check(`${t}: the group trip seats they added, and the one they took, with only their own name`, gs.length === 3
      && gs.every((x) => x.groupId === trip) && gs.filter((x) => x.addedByMe).length === 2 && gs.filter((x) => x.takenByMe).length === 1
      && gs.every((x) => (x.takenByMe ? x.name === `taken-by-${t}` : !('name' in x) && !('takenAt' in x))), JSON.stringify(mine.groupSeats));

    // Nothing of the other: every id of a row of theirs, and every word and number they entered.
    const text = JSON.stringify({ c, g: mine.groupSeats, l: mine.linkCosts });
    const x = K[o];
    const foreign = [o, `${x.t}.c9@`, `${x.t === 'cass' ? 'Cass' : 'Dirk'}-name`, `-of-${x.t}`, `seat-by-${x.t}`, `taken-by-${x.t}`, `person-${x.t}`, x.n === 1 ? 'BRU' : 'OPO',
      `203${x.n}-05`, `${x.n}7${x.n}7`, `0e0e0e0e-0000-4000-8000-000000000${x.n}`, purse.out,
      ...everyId(theirs(`select handle from public.profiles where user_id = '${o}' and handle is not null`)),
      ...everyId(theirs(`select invite_token from public.circles where owner_id in ('${CASS}', '${DIRK}')`))];
    const leaked = foreign.filter((w) => text.includes(w));
    check(`${t}: nothing of the other traveller (${foreign.length} words and ids)`, leaked.length === 0, leaked.join(' '));
    // The control: the same words are in the other's own file, so the search can find them.
    const inTheirs = JSON.stringify(read(o));
    check(`${t}: control, the search finds the other's words in the other's own file`, foreign.slice(0, 1).concat([`text-of-${x.t}`, `circle-of-${x.t}`, `${x.n}7${x.n}7`, `203${x.n}-05`]).every((w) => inTheirs.includes(w)));

    // Shared costs and saved trips differ on purpose: part 9 says how.
    const v4 = read(u, 'export_user_data_v4');
    const changed = ['schema', 'exportedAt', 'groupTrips', 'dayPlans', 'accountThings'];
    const same = Object.keys(v4).filter((k) => !changed.includes(k)).filter((k) => JSON.stringify(v4[k]) !== JSON.stringify(mine[k]));
    check(`${t}: every other key of schema 4 is there, unchanged`, v4.schema === 4 && Object.keys(v4).length >= 30 && same.length === 0 && Object.keys(v4).every((k) => k in mine), v4._err || same.join(' '));
    check(`${t}: the other's id is nowhere in the whole file`, !JSON.stringify(mine).includes(o));
  }

  const noCall = asUser(CASS, 'select public.export_user_data_v4()');
  const anon = asAnon('select public.export_user_data()');
  check('a traveller cannot call the schema 4 body, a visitor cannot call the export', !noCall.ok && /permission denied/.test(noCall.err) && !anon.ok && /permission denied/.test(anon.err));
  const open = theirs(`select coalesce(string_agg(p.proname || ' for ' || r.rolname, ', '), '') from pg_proc p, pg_roles r
    where p.pronamespace = 'public'::regnamespace and p.proname in (${HELPERS_094}) and r.rolname in ('anon', 'authenticated', 'service_role') and has_function_privilege(r.oid, p.oid, 'execute')`);
  const there = theirs(`select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${HELPERS_094})`);
  check('nobody can call the six helpers of 094', there === '6' && open === '', `${there} there, open: ${open}`);

  // Somebody who left the circle still wrote what they wrote.
  must(DB, ['-c', `delete from public.circle_members where circle_id = '${K[CASS].circle}' and user_id = '${DIRK}'`]);
  const left = read(DIRK).circles;
  check('after leaving, their messages are still in their file and the membership is not', left.memberships.length === 1 && left.messages.filter((m) => m.circleId === K[CASS].circle).length === 3, JSON.stringify(left.memberships));

  const down79 = sqlFile('079_cost_ledgers_down.sql');
  const without = read(CASS);
  check('without 079 the export works, with no costs by link', down79.ok && without.schema === 5 && without.circles.messages.length === 6 && without.linkCosts.ledgers.length === 0,
    without._err || firstError(down79.err));
  const fresh = sqlFile('094_export_circles.sql');
  check('and 094 applies without 079', fresh.ok, firstError(fresh.err));

  const down = sqlFile('094_export_circles_down.sql');
  const down2 = sqlFile('094_export_circles_down.sql');
  check('094 down, twice: the function of 069 is back word for word, with its grants', down.ok && down2.ok && def() === of069 && read(CASS).schema === 4
    && theirs(`select count(*) from pg_proc where proname in ('export_user_data_v4', ${HELPERS_094})`) === '0', firstError(down.err || down2.err));
  check('and the down file says out loud what comes back', /WARNING:.*account ids and amounts of other members/.test(down.err), down.err.slice(0, 200));
  const again = sqlFile('094_export_circles.sql');
  check('and 094 applies again', again.ok && read(CASS).schema === 5, firstError(again.err));

  // Undone in the wrong order: the export must go on answering at every step.
  const steps = [['069 down', '069_privacy_gdpr_down.sql', 3], ['094 down after it', '094_export_circles_down.sql', 3], ['094 down again', '094_export_circles_down.sql', 3],
    ['069 back', '069_privacy_gdpr.sql', 4], ['094 back', '094_export_circles.sql', 5]];
  for (const [what, f, schema] of steps) {
    const r = sqlFile(f);
    const e = read(CASS);
    check(`wrong order, ${what}: the export answers schema ${schema}`, r.ok && e.schema === schema, r.ok ? e._err : firstError(r.err));
  }
}

// Its own database: a down file is not the same as a migration that never was there.
function exportOnLiveOrder() {
  console.log(`\n  8. 094 on what is live (without ${NOT_LIVE.join(', ')}):`);
  const file = (f) => run(DB_LIVE, ['-f', resolve(migrations, f)]);
  const sql = (s) => must(DB_LIVE, ['-At', '-c', s]).out;
  const as = (uid, s) => run(DB_LIVE, ['-At', '-c', 'set role authenticated', '-c', claims(uid), '-c', s]);
  const read = (uid = CASS) => {
    const r = as(uid, 'select public.export_user_data()::text');
    try { return JSON.parse(r.out); } catch { return { _err: r.err }; }
  };
  const work = mkdtempSync(join(tmpdir(), 'carta-t1118-'));
  try {
    run('postgres', ['-c', `drop database if exists ${DB_LIVE} with (force)`]);
    must('postgres', ['-c', `create database ${DB_LIVE}`]);
    writeFileSync(join(work, 'stubs.sql'), stubs(), 'utf8');
    must(DB_LIVE, ['-f', join(work, 'stubs.sql')]);
    must(DB_LIVE, ['-f', resolve(migrations, '../schema.sql')]);
    const all = readdirSync(migrations).filter((x) => /^\d{3}_.*\.sql$/.test(x) && !/_down\.sql$/.test(x)).sort();
    must(DB_LIVE, ['-c', `insert into auth.users (id, email) values ('${CASS}', 'cass.live@example.test')`]);
    for (const f of all.filter((x) => !NOT_LIVE.includes(x.slice(0, 3)) && !x.startsWith('094_'))) {
      const r = file(f);
      if (!r.ok) throw new Error(`${f}: ${firstError(r.err)}`);
      if (f.startsWith('078_')) {
        const early = file('094_export_circles.sql');
        const e = read();
        check('right after 078, before 080 to 087, 094 stops and changes nothing', !early.ok && e.schema === 4
          && sql(`select count(*) from pg_proc where proname in ('export_user_data_v4', ${HELPERS_094})`) === '0', early.ok ? 'it applied' : e._err);
        console.log(`        it says: ${firstError(early.err)}`);
      }
    }
    const circle = '0c0c0c0c-0000-4000-8000-0000000000e1';
    must(DB_LIVE, ['-c', `insert into public.circles (id, owner_id, name) values ('${circle}', '${CASS}', 'As live');
      insert into public.circle_messages (circle_id, author, kind, photo_path) values ('${circle}', '${CASS}', 'photo', '${circle}/0e0e0e0e-0000-4000-8000-000000000001.jpg')`]);
    check('079, 088, 089, 092 and 093 are not there', sql(`select to_regclass('public.cost_ledgers') is null and to_regclass('public.circle_photo_purge_queue') is null
      and to_regprocedure('public.ai_consume_v2(uuid,text,integer,integer,boolean)') is null
      and not exists (select 1 from information_schema.columns where table_name = 'user_settings' and column_name = 'key_times')`) === 't');
    for (const [what, f, schema] of [['up', '094_export_circles.sql', 5], ['up twice', '094_export_circles.sql', 5], ['down', '094_export_circles_down.sql', 4],
      ['down twice', '094_export_circles_down.sql', 4], ['up again', '094_export_circles.sql', 5]]) {
      const r = file(f);
      const e = read();
      const held = schema === 5 ? e.circles?.owned?.length === 1 && e.circles.messages?.some((m) => m.photoPath?.startsWith(circle)) : !('circles' in e);
      check(`094 ${what}: the export answers schema ${schema}${schema === 5 ? ' with the circle and its photo' : ' without circles'}`,
        r.ok && e.schema === schema && held, r.ok ? e._err : firstError(r.err));
    }
    threePeople({ file, sql, as, read, later: all.filter((x) => NOT_LIVE.includes(x.slice(0, 3))) });
  } finally {
    run('postgres', ['-c', `drop database if exists ${DB_LIVE} with (force)`]);
    try { rmSync(work, { recursive: true, force: true }); } catch { /* leave it */ }
  }
}

// In this order as text, because the odd cents of an equal split depend on it.
const ANNA = '0a0a0a0a-0000-4000-8000-0000000000a1';
const BEN = '0b0b0b0b-0000-4000-8000-0000000000b1';
const CLEO = '0c1e0c1e-0000-4000-8000-0000000000c1';
const EXTRAS_KEY = 'carta.tripextras.tripdraft';

/** Every number in a value, also in text that holds JSON. Whole numbers: 500 is inside 5000. */
function numbersIn(v, out = new Set()) {
  if (typeof v === 'number') out.add(v);
  else if (typeof v === 'string' && /^\s*[{[]/.test(v)) { try { numbersIn(JSON.parse(v), out); } catch { /* not JSON */ } }
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbersIn(x, out));
  return out;
}

function threePeople({ file, sql, as, read, later }) {
  console.log('\n  9. Three people in one trip, one of them not in every cost, one who left:');
  const group = '0d0d0d0d-0000-4000-8000-0000000000f1';
  const cost = (n) => `0e0e0e0e-0000-4000-8000-0000000009${String(n).padStart(2, '0')}`;
  const done = (r) => { if (!r.ok) throw new Error(firstError(r.err)); };
  sql(`insert into auth.users (id, email) values ('${ANNA}', 'anna.c9@example.test'), ('${BEN}', 'ben.c9@example.test'), ('${CLEO}', 'cleo.c9@example.test')`);
  sql(`update public.profiles set display_name = case user_id when '${ANNA}' then 'Anna-name' when '${BEN}' then 'Ben-name' else 'Cleo-name' end where user_id in ('${ANNA}', '${BEN}', '${CLEO}')`);
  sql(`insert into public.group_trips (id, owner_id, title) values ('${group}', '${ANNA}', 'Three')`);
  sql(`insert into public.group_trip_members (group_id, user_id, status, invited_by) values ('${group}', '${ANNA}', 'joined', null), ('${group}', '${BEN}', 'joined', '${ANNA}'), ('${group}', '${CLEO}', 'joined', '${ANNA}') on conflict do nothing`);

  // As the app writes them: each by the one who typed it, under the row rules.
  const row = (n, by, paid, total, text, split) => {
    const among = Object.keys(split);
    const shares = Object.values(split).every((x) => x == null) ? 'null' : `'${JSON.stringify(split)}'`;
    return `insert into public.group_trip_expenses (id, group_id, created_by, paid_by, amount_cents, description, split_among, shares, client_id)
      values ('${cost(n)}', '${group}', '${by}', '${paid}', ${total}, '${text}', array['${among.join("','")}']::uuid[], ${shares}, 'client-of-${text}')`;
  };
  const pay = (by, from, to, cents) => `insert into public.group_trip_settlements (group_id, created_by, from_user, to_user, amount_cents) values ('${group}', '${by}', '${from}', '${to}', ${cents})`;
  done(as(ANNA, [row(1, ANNA, ANNA, 9000, 'Ferry', { [ANNA]: 4110, [BEN]: 2870, [CLEO]: 2020 }), row(2, ANNA, BEN, 5000, 'Museum', { [ANNA]: 1930, [BEN]: 3070 }),
    row(5, ANNA, CLEO, 4440, 'Taxi', { [ANNA]: 1240, [BEN]: 1710, [CLEO]: 1490 }), row(6, ANNA, ANNA, 1000, 'Coffee', { [CLEO]: null, [BEN]: null, [ANNA]: null }),
    pay(ANNA, ANNA, CLEO, 860)].join(';')));
  done(as(BEN, [row(3, BEN, ANNA, 6100, 'ben-secret-words', { [ANNA]: 1120, [BEN]: 2290, [CLEO]: 2690 }), row(7, BEN, BEN, 1001, 'Snacks', { [CLEO]: null, [BEN]: null }),
    pay(BEN, BEN, ANNA, 1550), pay(BEN, BEN, CLEO, 777)].join(';')));
  done(as(CLEO, row(4, CLEO, CLEO, 7030, 'Petrol', { [ANNA]: 1010, [BEN]: 2030, [CLEO]: 3990 })));
  done(as(CLEO, `delete from public.group_trip_members where group_id = '${group}' and user_id = '${CLEO}'`));
  check('Cleo left the trip, and all seven costs are still there', sql(`select (select count(*) from public.group_trip_members where group_id = '${group}') || ' ' || (select count(*) from public.group_trip_expenses where group_id = '${group}')`) === '2 7');

  // Anna's saved trip, once in day_plans and once moved to the account (065).
  const day = { currency: 'EUR', rate: 1, date: '2026-08-01', cat: 'food' };
  const extras = {
    bookings: {}, notes: 'my own words',
    people: [{ name: 'Ben-name', userId: BEN }, { name: 'Cleo-name', userId: CLEO }, { name: 'Tom', userId: null }],
    memory: { crew: [{ name: 'Ben-name', userId: BEN }], companions: ['Tom'], cover: 'ph1', photos: [
      { id: 'ph1', src: 'data:anna-photo', caption: 'my harbour', day: 1, by: ANNA }, { id: 'ph2', src: 'data:ben-photo', caption: 'ben-caption', name: 'Ben-name', day: 1, by: BEN },
      { id: 'ph3', src: 'data:old-photo', caption: 'before accounts' }] },
    expenses: [
      { id: 'm:3', v: 2, mirror: true, desc: 'typed by me', amount: 55, ...day, cents: 5500, src: 'hand', payer: ANNA.toUpperCase(), split: { [ANNA.toUpperCase()]: 5500 }, mineCents: 5500, priv: false, by: ANNA.toUpperCase(), paidBy: 0, sharers: null },
      { id: 'g1', v: 2, desc: 'Groceries', amount: 36, ...day, cents: 3600, src: 'hand', payer: 'p0', split: { me: 1230, p0: 1180, p1: 1190 }, mineCents: 1230, priv: false, paidBy: 0, sharers: null },
      { id: 'm:1', v: 2, mirror: true, desc: 'ben-mirror-words', about: 'stay:ben-hotel', amount: 25.5, ...day, cents: 2550, src: 'hand', payer: 'me', split: { me: 640, [BEN]: 950, [CLEO]: 960 }, mineCents: 640, priv: false, by: BEN, paidBy: 0, sharers: null },
      { id: 'm:2', v: 2, mirror: true, desc: 'whose-words', amount: 7, ...day, cents: 700, src: 'hand', payer: 'me', split: { me: 700 }, mineCents: 700, priv: false, by: null, paidBy: 0, sharers: null },
      { id: 'o1', desc: 'Old lunch', amount: 31.5, currency: 'EUR', date: '2026-08-02', cat: 'food', paidBy: 0, sharers: null }],
    kas: {
      settled: [{ id: 's1', from: 'p0', to: 'me', cents: 410, at: 1766000000001 }, { id: 's2', from: 'p0', to: 'p1', cents: 290, at: 1766000000002 }],
      nudged: { p0: 1766000000003 }, remind: {}, moved: { backend: 'group', id: group, at: 1766000000004, done: true, ids: ['g1'], map: { p0: BEN, p1: CLEO } } },
    noteRows: [{ id: 'n1', day: 1, text: 'bring boots', by: ANNA, name: 'Anna-name' }, { id: 'n2', day: 1, text: 'ben-note-words', by: BEN, name: 'Ben-name' }],
  };
  const linked = { linkedMember: true };
  const wanted = {
    bookings: {}, notes: 'my own words',
    people: [linked, linked, { name: 'Tom', userId: null }],
    memory: { crew: [linked], companions: ['Tom'], cover: 'ph1', photos: [
      { id: 'ph1', src: 'data:anna-photo', caption: 'my harbour', day: 1, by: ANNA }, { id: 'ph3', src: 'data:old-photo', caption: 'before accounts' }] },
    expenses: [
      { id: 'm:3', v: 2, mirror: true, desc: 'typed by me', amount: 55, ...day, cents: 5500, src: 'hand', priv: false, mineCents: 5500, myShareCents: 5500, paidByMe: true, sharedByPeople: 1 },
      { id: 'g1', v: 2, desc: 'Groceries', amount: 36, ...day, cents: 3600, src: 'hand', priv: false, mineCents: 1230, myShareCents: 1230, paidByMe: false, sharedByPeople: 3 },
      { id: 'm:1', v: 2, mirror: true, amount: 25.5, ...day, cents: 2550, src: 'hand', priv: false, mineCents: 640, myShareCents: 640, paidByMe: true, sharedByPeople: 3, addedByAnotherMember: true },
      { id: 'm:2', v: 2, mirror: true, amount: 7, ...day, cents: 700, src: 'hand', priv: false, mineCents: 700, myShareCents: 700, paidByMe: true, sharedByPeople: 1 },
      { id: 'o1', desc: 'Old lunch', amount: 31.5, currency: 'EUR', date: '2026-08-02', cat: 'food' }],
    kas: {
      settled: [{ id: 's1', cents: 410, at: 1766000000001, paidByMe: false, paidToMe: true }],
      remindersSentAt: [1766000000003], moved: { backend: 'group', id: group, at: 1766000000004, done: true, ids: ['g1'] } },
    noteRows: [{ id: 'n1', day: 1, text: 'bring boots', by: ANNA, name: 'Anna-name' }],
  };
  // Ids where only the net (privacy_drop_ids) looks: as a value, in upper case, and as a field name.
  const prefs = { pace: 'slow', askedBy: ANNA, seenBy: BEN.toUpperCase(), order: { [CLEO]: 1 } };
  // What a phone never writes, but must not cost the traveller a trip or give away a friend.
  const wrongTypes = { bookings: {}, people: { a: { name: 'Ben-name' } }, expenses: { a: { desc: 'ben-mirror-words', split: { p0: 1180 } } }, kas: [{ cents: 290 }],
    noteRows: { a: { text: 'ben-note-words' } }, memory: { how: 'train', crew: 'Ben-name', companions: { a: 'Ben-name' }, photos: { a: { caption: 'ben-caption' } } } };
  const nulls = { people: null, expenses: null, kas: null, noteRows: null, memory: null };
  const emptyEntry = { name: 'Empty', keys: { [EXTRAS_KEY]: null, 'carta.tripDraft.v1': '{"stops":[2]}' } };
  const asText = (v) => `$body$${JSON.stringify(v)}$body$::jsonb`;
  sql(`insert into public.user_settings (user_id) values ('${ANNA}') on conflict do nothing;
    insert into public.day_plans (user_id, plan_id, payload) values ('${ANNA}', 'p-anna', ${asText({ plan: { days: 2 }, assignments: {}, prefs, extras })}),
      ('${ANNA}', 'p-types', ${asText({ extras: wrongTypes })}), ('${ANNA}', 'p-nulls', ${asText({ extras: nulls })}),
      ('${ANNA}', 'p-odd', ${asText({ extras: { people: 'odd', expenses: [null, 7, { split: 'odd', payer: {} }], kas: { settled: {}, nudged: [], moved: 1 }, noteRows: {}, memory: [] } })});
    insert into public.account_things (user_id, kind, item_id, body) values ('${ANNA}', 'trip', 't-anna', ${asText({ name: 'Moved', keys: { [EXTRAS_KEY]: JSON.stringify(extras), 'carta.tripDraft.v1': '{"stops":[]}' } })}),
      ('${ANNA}', 'trip', 't-empty', ${asText(emptyEntry)}),
      ('${ANNA}', 'trip', 't-broken', ${asText({ name: 'Broken', keys: { [EXTRAS_KEY]: `{"people": [{"userId": "${BEN}", "name": "Ben-name"`, 'carta.tripDraft.v1': '{"stops":[1]}' } })})`);

  // total, own share, paid by me, typed by me, text
  const story = {
    Anna: { uid: ANNA, costs: { 1: [9000, 4110, true, true, 'Ferry'], 2: [5000, 1930, false, true, 'Museum'], 3: [6100, 1120, true, false], 5: [4440, 1240, false, true, 'Taxi'], 6: [1000, 334, true, true, 'Coffee'] },
      paid: 16100, share: 8734, pays: { 1550: 'to me', 860: 'by me' }, numbers: [2870, 2020, 3070, 2290, 2690, 7030, 1010, 2030, 3990, 1710, 1490, 333, 1001, 501, 500, 777, 1180, 1190, 950, 960, 290],
      words: ['ben-secret-words', 'ben-mirror-words', 'ben-hotel', 'whose-words', 'ben-note-words', 'ben-caption', 'data:ben-photo', 'Petrol', 'Snacks'] },
    Ben: { uid: BEN, costs: { 2: [5000, 3070, true, false], 3: [6100, 2290, false, true, 'ben-secret-words'], 7: [1001, 501, true, true, 'Snacks'] },
      paid: 6001, share: 5861, pays: { 1550: 'by me', 777: 'by me' }, numbers: [9000, 4110, 2870, 2020, 1930, 1120, 2690, 7030, 1010, 3990, 4440, 1240, 1710, 1490, 1000, 334, 333, 500, 860],
      words: ['Ferry', 'Museum', 'Taxi', 'Coffee', 'Petrol', 'bring boots'] },
    Cleo: { uid: CLEO, costs: { 4: [7030, 3990, true, true, 'Petrol'], 5: [4440, 1490, true, false] },
      paid: 11470, share: 5480, pays: { 860: 'to me', 777: 'to me' }, numbers: [9000, 4110, 2870, 2020, 5000, 1930, 3070, 6100, 1120, 2290, 2690, 1010, 2030, 1240, 1710, 1000, 334, 333, 1001, 501, 500, 1550],
      words: ['Ferry', 'Museum', 'Taxi', 'Coffee', 'Snacks', 'ben-secret-words', 'bring boots'] },
  };
  const handles = Object.fromEntries(sql(`select user_id || ' ' || coalesce(handle, '') from public.profiles where user_id in ('${ANNA}', '${BEN}', '${CLEO}')`).split('\n').map((x) => x.split(' ')));
  const found = (answer, who) => {
    // Without case, so an id in upper case counts too.
    const text = JSON.stringify(answer).toLowerCase();
    const nums = numbersIn(answer);
    const people = Object.entries(story).filter(([name]) => name !== who)
      .flatMap(([name, x]) => [x.uid, `${name.toLowerCase()}.c9@`, `${name}-name`, handles[x.uid]].filter(Boolean));
    return [...people, ...story[who].words].filter((w) => text.includes(w.toLowerCase())).concat(story[who].numbers.filter((x) => nums.has(x)).map(String));
  };
  const inTrip = (rows) => (rows || []).filter((x) => x.group_id === group);

  const files = {};
  for (const [who, x] of Object.entries(story)) {
    const mine = read(x.uid);
    files[who] = mine;
    const costs = Object.fromEntries(inTrip(mine.groupTrips?.expenses).map((e) => [Number(e.id.slice(-2)), [e.amount_cents, e.my_share_cents, e.paid_by_me, e.added_by_me,
      ...['description', 'client_id', 'about'].some((k) => k in e) ? [e.description] : []]]));
    check(`${who}: total, own share, who paid and typed, for each cost`, isDeepStrictEqual(costs, Object.fromEntries(Object.entries(x.costs))), mine._err || JSON.stringify(costs));
    const list = Object.values(costs);
    const sums = [list.filter((e) => e[2]).reduce((a, e) => a + e[0], 0), list.reduce((a, e) => a + e[1], 0)];
    check(`${who}: paid ${x.paid} in all, own shares ${x.share}`, sums[0] === x.paid && sums[1] === x.share, sums.join(' '));
    const pays = Object.fromEntries(inTrip(mine.groupTrips?.settlements).map((s) => [s.amount_cents, s.paid_by_me && !s.paid_to_me ? 'by me' : !s.paid_by_me && s.paid_to_me ? 'to me' : '?']));
    check(`${who}: the payments, and which way they went`, isDeepStrictEqual(pays, Object.fromEntries(Object.entries(x.pays))), JSON.stringify(pays));
    const leaks = found(mine, who);
    check(`${who}: no id, address, name, handle, amount or text of the other two`, leaks.length === 0 && !mine._err, leaks.join(', '));
    console.log(`        ${who}'s costs: ${JSON.stringify(costs)}, payments: ${JSON.stringify(pays)}`);
  }

  const plans = (e) => Object.fromEntries((e.dayPlans || []).map((d) => [d.planId, d.payload]));
  const things = (e) => Object.fromEntries((e.accountThings || []).map((d) => [d.item_id, d.body]));
  const inDays = plans(files.Anna)['p-anna'];
  const inThing = things(files.Anna)['t-anna'];
  const moved = JSON.parse(inThing?.keys?.[EXTRAS_KEY] || 'null');
  check('Anna: the saved trip in dayPlans holds her part and nothing of her friends', isDeepStrictEqual(inDays?.extras, wanted), JSON.stringify(inDays?.extras));
  check('Anna: her own photo and an old one without a name stay, the one Ben added goes', isDeepStrictEqual(inDays?.extras?.memory?.photos?.map((p) => p.id), ['ph1', 'ph3']), JSON.stringify(inDays?.extras?.memory));
  check('Anna: the plan beside it is as it was', isDeepStrictEqual([inDays?.plan, inDays?.assignments], [{ days: 2 }, {}]));
  check('the net: an id of another in any other place becomes another-member, her own stays', isDeepStrictEqual(inDays?.prefs,
    { pace: 'slow', askedBy: ANNA, seenBy: 'another-member', order: { 'another-member': 1 } }), JSON.stringify(inDays?.prefs));
  check('Anna: the same trip in accountThings gives the very same', isDeepStrictEqual(moved, wanted) && inThing.keys['carta.tripDraft.v1'] === '{"stops":[]}', JSON.stringify(moved));
  const broken = things(files.Anna)['t-broken'];
  check('Anna: of the trip with broken JSON only that entry is missing', isDeepStrictEqual(broken, { name: 'Broken', keys: { 'carta.tripDraft.v1': '{"stops":[1]}' } }), JSON.stringify(broken));
  check('Anna: a trip whose extras entry is null comes out as it went in, and no list holds a null', isDeepStrictEqual(things(files.Anna)['t-empty'], emptyEntry)
    && [...files.Anna.accountThings, ...files.Anna.dayPlans].every(Boolean) && files.Anna.accountThings.length === 3, JSON.stringify(files.Anna.accountThings).slice(-300));
  const odd = plans(files.Anna);
  check('Anna: a trip with odd shapes does not stop the download', isDeepStrictEqual(odd['p-odd'], { extras: { expenses: [null, 7, { paidByMe: false }], kas: { remindersSentAt: [] } } })
    && isDeepStrictEqual(odd['p-nulls'], { extras: nulls }), JSON.stringify([odd['p-odd'], odd['p-nulls']]));
  check('Anna: what should be a list and is not stays out', isDeepStrictEqual(odd['p-types'], { extras: { bookings: {}, memory: { how: 'train' } } }), JSON.stringify(odd['p-types']));

  // The control: the function of today must fail the very same search.
  const before = JSON.parse(run(DB_LIVE, ['-At', '-c', claims(ANNA), '-c', 'select public.export_user_data_v4()::text']).out);
  const today = found(before, 'Anna');
  check('control: the same search on the function of today finds the others', before.schema === 4 && [BEN, CLEO, 'Ben-name', 'ben-secret-words', 'ben-note-words', '2870', '1180'].every((w) => today.includes(w)), today.join(', '));
  console.log(`        today's function gives away ${today.length}: ${today.join(', ')}`);

  // Several MB: a cover photo as text, 400 ids of nobody and 400 of real accounts for the net to look at.
  sql(`insert into auth.users (id, email) select md5('crowd' || i)::uuid, 'crowd' || i || '@example.test' from generate_series(1, 400) i`);
  sql(`insert into public.day_plans (user_id, plan_id, payload) select '${ANNA}', 'p-big', jsonb_build_object(
    'prefs', (select jsonb_agg(md5('crowd' || i)::uuid) from generate_series(1, 400) i), 'extras', jsonb_build_object(
    'memory', jsonb_build_object('cover', 'data:image/jpeg;base64,' || (select string_agg(md5(i::text), '') from generate_series(1, 190000) i)),
    'noteRows', (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'text', 'mine', 'by', '${ANNA}')) from generate_series(1, 400))))`);
  const timed = (fn, call) => {
    const t0 = Date.now();
    const r = call(`select length(public.${fn}()::text)`);
    return { ms: Date.now() - t0, chars: Number(r.out), err: r.err };
  };
  const old = timed('export_user_data_v4', (s) => run(DB_LIVE, ['-At', '-c', claims(ANNA), '-c', s]));
  const now = timed('export_user_data', (s) => as(ANNA, s));
  check('a download with a trip of several MB comes within 8 seconds', now.chars > 6e6 && now.ms < 8000, `${now.err} ${now.ms} ms`);
  console.log(`        ${(now.chars / 1e6).toFixed(1)} million characters: ${now.ms} ms, and ${old.ms} ms for the function of today (starting psql included)`);
  // Counted in the database: the file is too big to read back through psql here.
  const crowd = as(ANNA, `select count(*) filter (where x.id = 'another-member') || ' of ' || count(*) from jsonb_array_elements(public.export_user_data() -> 'dayPlans') d,
    jsonb_array_elements_text(d -> 'payload' -> 'prefs') as x(id) where d ->> 'planId' = 'p-big'`);
  check('and all 400 ids of others in it are gone', crowd.out === '400 of 400', crowd.out || firstError(crowd.err));
  sql(`delete from public.day_plans where plan_id = 'p-big'`);
  sql(`delete from auth.users where email like 'crowd%@example.test'`);

  // What is not live yet comes later, and must change nothing here.
  for (const f of later) { const r = file(f); check(`${f.slice(0, 3)} applies on top of 094`, r.ok, firstError(r.err)); }
  const again = file('094_export_circles.sql');
  check('and 094 applies once more on all of it', again.ok, firstError(again.err));
  const strip = (e) => JSON.stringify([inTrip(e.groupTrips?.expenses).map(({ about, ...rest }) => rest), e.groupTrips?.settlements, e.dayPlans, e.accountThings, e.circles]);
  const after = Object.fromEntries(Object.entries(story).map(([who, x]) => [who, read(x.uid)]));
  check('all three files say the same, and still nothing of the others', Object.keys(story).every((who) => strip(after[who]) === strip(files[who]) && found(after[who], who).length === 0),
    Object.keys(story).map((who) => found(after[who], who).join(', ')).join(' | '));

  // Costs by link (079), and the plan line of a cost, which came with it.
  sql(`update public.group_trip_expenses set about = 'stay:anna-hotel' where id = '${cost(1)}'; update public.group_trip_expenses set about = 'stay:ben-hotel' where id = '${cost(3)}';
    insert into public.cost_ledgers (id, owner_id, client_ref, title) values ('${cost(70)}', '${ANNA}', 'r9', 'Anna ledger');
    insert into public.cost_ledger_people (id, ledger_id, name, user_id) values ('${cost(71)}', '${cost(70)}', 'Me', '${ANNA}'), ('${cost(72)}', '${cost(70)}', 'Ben-name', '${BEN}');
    insert into public.cost_ledger_links (ledger_id, token_hash, created_by, revoked_at, uses) values ('${cost(70)}', repeat('9', 64), '${ANNA}', now(), 4711)`);
  const link = Object.fromEntries(Object.entries(story).map(([who, x]) => [who, read(x.uid)]));
  const mine = link.Anna.linkCosts?.links || [];
  check('Anna: the link she made and shut, without its hash or its use', mine.length === 1 && isDeepStrictEqual(Object.keys(mine[0]).sort(), ['createdAt', 'expiresAt', 'ledgerId', 'revokedAt'])
    && mine[0].ledgerId === cost(70) && Boolean(mine[0].revokedAt) && !JSON.stringify(link.Anna).includes('9'.repeat(64)) && !numbersIn(link.Anna).has(4711), JSON.stringify(mine));
  check('Ben and Cleo have no link in theirs', link.Ben.linkCosts?.links?.length === 0 && link.Cleo.linkCosts?.links?.length === 0);
  check('the plan line of a cost only on the one she typed', link.Anna.groupTrips.expenses.find((e) => e.id === cost(1))?.about === 'stay:anna-hotel' && found(link.Anna, 'Anna').length === 0, found(link.Anna, 'Anna').join(', '));

  const down = file('094_export_circles_down.sql');
  const back = found(read(ANNA), 'Anna');
  check('after the down file the ids and amounts are back, as it warns', down.ok && /WARNING/.test(down.err) && back.includes(BEN) && back.includes('2870'), firstError(down.err));
}

console.log('Privacy and GDPR: catalogue, export, delete, retention (T1118)');
console.log('-------------------------------------------------------------');
const probe = run('postgres', ['-At', '-c', 'select 1']);
if (!probe.ok) {
  console.log(`  SKIPPED. No PostgreSQL at ${PG.user}@${PG.host}:${PG.port}; nothing was tested.`);
  console.log(`  Reason: ${probe.err.trim().split('\n')[0]}`);
  process.exit(0);
}
try { runTests(); exportOnLiveOrder(); } catch (err) { failures += 1; console.error(`FAIL  the run aborted: ${err.message}`); }
console.log(`\n${checks} assertions, ${checks - failures} passing, ${failures} failing.`);
if (failures || checks === 0) process.exit(1);
console.log('All privacy tests passed.');
