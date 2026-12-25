/**
 * The repair of the functions an old file put back (095, ROADMAP C4 and C9), and 094 on top of it.
 *
 *   PGHOST=127.0.0.1 PGPORT=55444 PGUSER=postgres node continent-app/scripts/admin/test_reverted_functions.mjs
 *
 * On the live project 024 and 034 were pasted again after newer migrations (found 2026-12-25). This
 * makes a database in that very state, and proves in order:
 *
 *   1. THE FAULT. The download stops with error 42703 for a signed-in traveller; 094 does not apply and
 *      changes nothing; an admin can store a maintenance notice of any shape; the old override with four
 *      arguments stands beside the right one. scripts/quality/live_functions.py names these four and no
 *      other.
 *   2. THE REPAIR. 095, and 095 again: the download answers schema 4 with every key of 048, 051 and 069;
 *      the two admin functions refuse what 051's refuse and still work; the old override is gone, the
 *      right one works; the grants are as they were; the comparison finds nothing.
 *   3. THE PAIR. 094 on top: schema 5. 095 once more after it: still schema 5, nothing else changed.
 *   4. TWO PEOPLE who are friends, plan together, report and are reported: in the keys that come back,
 *      nobody's id, address, name or text is in the other's file. Only the handle, in the two lists that
 *      are about that person, and the title of the public guide they reported, in that report.
 *   5. DOWN. 095's down file changes nothing. 094's and 069's work with 095 in place, and 095 without
 *      069 stops and changes nothing.
 *   6. A CLEAN DATABASE, every file once in its order, ends with the newest body of every function.
 *
 * It creates and drops the database carta_reverted_test and never touches the live project. With no
 * server it SKIPS loudly and exits 0 (run_harnesses.mjs counts that as a failure).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.CARTA_REPO_ROOT || resolve(here, '../../..');
const migrations = resolve(repoRoot, 'supabase/migrations');
const compareScript = resolve(repoRoot, 'scripts/quality/live_functions.py');
const DB = 'carta_reverted_test';
const PG = { host: process.env.PGHOST || '127.0.0.1', port: process.env.PGPORT || '5432', user: process.env.PGUSER || 'postgres' };
const PSQL = process.env.PSQL || 'psql';
const PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const REPAIR = '095_repair_reverted_functions.sql';
const CIRCLES = '094_export_circles.sql';
// Written and not applied on the live project, and the two under test.
const WAITING = ['079', '093', '094', '095'];

let checks = 0;
let failures = 0;
const check = (name, cond, detail = '') => {
  checks += 1;
  if (cond) console.log(`  ok  ${name}`);
  else { failures += 1; console.error(`FAIL  ${name}${detail ? `: ${detail}` : ''}`); }
};

function run(db, args) {
  const r = spawnSync(PSQL, ['-h', PG.host, '-p', PG.port, '-U', PG.user, '-d', db, '-w', '-q', '-v', 'ON_ERROR_STOP=1', ...args],
    { encoding: 'utf8', env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0 && !r.error, out: String(r.stdout || '').replace(/\r/g, '').trim(), err: String(r.stderr || (r.error ? r.error.message : '')) };
}
const must = (db, args) => { const r = run(db, args); if (!r.ok) throw new Error(r.err.trim()); return r; };
const sql = (s) => must(DB, ['-At', '-c', s]).out;
const file = (f) => run(DB, ['-f', resolve(migrations, f)]);
const apply = (f) => { const r = file(f); if (!r.ok) throw new Error(`${f}: ${firstError(r.err)}`); return r; };
const firstError = (err) => (err.match(/ERROR:.*$/m) || [err.trim().split('\n')[0]])[0];

const ANNA = '00000000-0000-4000-8000-0000000095a1';
const BEN = '00000000-0000-4000-8000-0000000095b1';
const ADMIN = '00000000-0000-4000-8000-0000000095ad';
const as = (uid, s, aal = 'aal1') => run(DB, ['-At', '-c', 'set role authenticated',
  '-c', `set request.jwt.claims = '${JSON.stringify({ sub: uid, role: 'authenticated', aal })}'`, '-c', s]);
const download = (uid) => {
  const r = as(uid, 'select public.export_user_data()::text');
  try { return JSON.parse(r.out); } catch { return { failed: firstError(r.err) }; }
};
const admin = (s) => { const r = as(ADMIN, `select ${s}::text`, 'aal2'); return r.ok ? JSON.parse(r.out) : { failed: firstError(r.err) }; };

/** The function bodies against the repo, by the script the owner step names. */
function compare(work, without) {
  const ask = spawnSync(PYTHON, ['-I', compareScript, '--sql'], { encoding: 'utf8' });
  if (ask.status !== 0) throw new Error(`live_functions.py: ${ask.error?.message || ask.stderr}`);
  const live = join(work, 'live.json');
  writeFileSync(live, `answer: ${JSON.stringify({ rows: JSON.parse(sql(`select coalesce(json_agg(x), '[]') from (${ask.stdout.trim()}) x`)) })}`, 'utf8');
  const r = spawnSync(PYTHON, ['-I', compareScript, live, `--without=${without.join(',')}`], { encoding: 'utf8' });
  const lines = r.stdout.replace(/\r/g, '').trim().split('\n');
  return { code: r.status, last: lines.pop(), wrong: lines, err: r.stderr };
}

const PLAN = { [ANNA]: '0a0a0a0a-0000-4000-8000-0000000095a1', [BEN]: '0b0b0b0b-0000-4000-8000-0000000095b1' };
const who = { [ANNA]: 'anna', [BEN]: 'ben' };

/** Both friends, each in the other's trip, each with a report about the other's plan and a decision on their own. */
function twoFriends() {
  for (const [me, you] of [[ANNA, BEN], [BEN, ANNA]]) {
    const [n, o] = [who[me], who[you]];
    must(DB, ['-c', `
      insert into public.profiles (user_id, handle, display_name) values ('${me}', '${n}_handle', 'Shown ${n}')
        on conflict (user_id) do update set handle = excluded.handle, display_name = excluded.display_name;
      insert into public.trip_plans (id, user_id, label) values ('${PLAN[me]}', '${me}', 'Trip of ${n}');
      insert into public.day_plans (user_id, plan_id, payload) values ('${me}', 'day-${n}', '{"note":"day note of ${n}"}');
      insert into public.trip_shares (trip_plan_id, owner_id) values ('${PLAN[me]}', '${me}');
      insert into public.feedback (user_id, email, kind, message) values ('${me}', '${n}@two.example', 'idea', 'feedback of ${n}');
      insert into public.user_achievements (user_id, badge) values ('${me}', 'copilot') on conflict do nothing;
      insert into public.content_reports (plan_id, plan_owner, plan_label, reason, source_hash, source_header, reporter_id, contact_email, reporter_name)
        values ('${PLAN[you]}', '${you}', 'Trip of ${o}', 'a report written by ${n}', 'h-${n}', 'none', '${me}', '${n}@two.example', 'Reporter ${n}');
      insert into public.moderation_statements (plan_id, plan_label, owner_id, source, facts, decided_by, ground)
        values ('${PLAN[me]}', 'Trip of ${n}', '${me}', 'notice', 'facts about the plan of ${n}', '${ADMIN}', 'terms');
      insert into public.admin_audit_log (actor, action, target_user, detail) values ('${ADMIN}', 'reset_quota', '${me}', '{"reason":"asked by ${o}"}');
    `]);
  }
  must(DB, ['-c', `insert into public.friendships (requester_id, addressee_id, status) values ('${ANNA}', '${BEN}', 'accepted');
    insert into public.trip_collaborators (trip_plan_id, user_id, invited_by, status) values ('${PLAN[ANNA]}', '${BEN}', '${ANNA}', 'accepted'), ('${PLAN[BEN]}', '${ANNA}', '${BEN}', 'accepted')`]);
}

function nothingOfTheOther(schema) {
  for (const [me, you] of [[ANNA, BEN], [BEN, ANNA]]) {
    const [n, o] = [who[me], who[you]];
    const mine = download(me);
    const own = [`Shown ${n}`, `Trip of ${n}`, `day note of ${n}`, `feedback of ${n}`, `a report written by ${n}`, `facts about the plan of ${n}`];
    check(`${n}: the title of the reported guide is in the report`, mine.reportsFiled?.length === 1 && mine.reportsFiled[0].planLabel === `Trip of ${o}`, JSON.stringify(mine.reportsFiled));
    const text = JSON.stringify({ ...mine, reportsFiled: mine.reportsFiled?.map((r) => ({ ...r, planLabel: null })) });
    check(`${n}: schema ${schema}, with the own row of every key that came back`, mine.schema === schema && own.every((w) => text.includes(w))
      && mine.tripShares?.length === 1 && mine.accountActions?.length === 1 && mine.achievements?.some((a) => a.badge === 'copilot'), mine.failed || own.filter((w) => !text.includes(w)).join(', '));
    check(`${n}: the friend and the co-planner by handle`, mine.friends?.length === 1 && mine.friends[0].otherHandle === `${o}_handle`
      && mine.coplanners?.length === 2 && mine.coplanners.every((c) => c.otherHandle === `${o}_handle`), JSON.stringify([mine.friends, mine.coplanners]));
    const rest = JSON.stringify({ ...JSON.parse(text), friends: null, coplanners: null });
    const all = [you, ADMIN, `${o}@two.example`, `Shown ${o}`, `Reporter ${o}`, `of ${o}`, `by ${o}`];
    const leaked = [...all.filter((w) => text.includes(w)), ...(rest.includes(`${o}_handle`) ? ['the handle outside the two lists'] : [])];
    check(`${n}: no id, address, name or text of ${o} or of the admin`, !mine.failed && leaked.length === 0, leaked.join(', '));
  }
}

function build(work, { reverted }) {
  run('postgres', ['-c', `drop database if exists ${DB} with (force)`]);
  must('postgres', ['-c', `create database ${DB}`]);
  const m = readFileSync(join(here, 'test_rls_policies.mjs'), 'utf8').match(/const STUBS = `([\s\S]*?)`;/);
  if (!m) throw new Error('could not read STUBS from test_rls_policies.mjs');
  writeFileSync(join(work, 'stubs.sql'), m[1], 'utf8');
  must(DB, ['-f', join(work, 'stubs.sql')]);
  must(DB, ['-f', resolve(migrations, '../schema.sql')]);
  for (const f of readdirSync(migrations).filter((x) => /^\d{3}_.*\.sql$/.test(x) && !/_down\.sql$/.test(x)).sort()) {
    if (reverted && WAITING.includes(f.slice(0, 3))) continue;
    if (reverted && f.startsWith('069_')) { apply('024_export_user_data.sql'); apply('034_admin_guard_tiers.sql'); }
    apply(f);
  }
}

const BODIES = `select md5(string_agg(p.oid::regprocedure::text || p.prosrc || coalesce(p.proacl::text, ''), '' order by p.oid::regprocedure::text)) from pg_proc p where p.pronamespace = 'public'::regnamespace`;
const KEYS = ['profile', 'tripPlans', 'tripPlanStops', 'dayPlans', 'tripShares', 'coplanners', 'friends', 'entitlement', 'passGrants', 'aiUsage', 'aiModelEvents',
  'parseFailures', 'achievements', 'feedback', 'reportsFiled', 'moderationStatements', 'accountActions', 'paywallEvents', 'contentOverrides', 'edgeErrors',
  'settings', 'savedTrips', 'askChats', 'accountThings', 'groupTrips', 'waitlist'];
const JUNK = `public.admin_set_config('maintenance', '{"enabled": "yes"}'::jsonb)`;
const GOOD = `public.admin_set_config('maintenance', '{"enabled": false, "message": "Back soon"}'::jsonb)`;
const GRANTS = `select string_agg(f || ':' || has_function_privilege('anon', f, 'execute') || has_function_privilege('authenticated', f, 'execute') || has_function_privilege('service_role', f, 'execute'), ' ' order by f)
  from unnest(array['public.export_user_data()', 'public.export_user_data_v3()', 'public.admin_set_config(text,jsonb)', 'public.admin_set_feedback_status(bigint,text)']) f`;
const PINNED = `select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
  and p.proname in ('export_user_data', 'export_user_data_v3', 'admin_set_config', 'admin_set_feedback_status', 'admin_set_override') and 'search_path=""' = any (p.proconfig)`;

function runTests() {
  const work = mkdtempSync(join(tmpdir(), 'carta-reverted-'));
  try {
    build(work, { reverted: true });
    must(DB, ['-c', `insert into auth.users (id, email) values ('${ANNA}', 'anna@two.example'), ('${BEN}', 'ben@two.example'), ('${ADMIN}', 'admin@two.example');
      insert into public.admin_users (user_id, note) values ('${ADMIN}', 'owner')`]);
    twoFriends();
    const grants = sql(GRANTS);
    const without = (...n) => WAITING.filter((x) => !n.includes(x));

    console.log('\n  1. The fault, as on the live project:');
    const broken = download(ANNA);
    check('the download stops for a signed-in traveller, on the column 045 dropped', /note does not exist/.test(broken.failed || ''), JSON.stringify(broken).slice(0, 200));
    const before = sql(BODIES);
    const alone = file(CIRCLES);
    check('094 alone does not apply, and changes nothing', !alone.ok && /note does not exist/.test(alone.err) && sql(BODIES) === before, firstError(alone.err));
    check('a maintenance notice of any shape is stored', admin(JUNK).ok === true, JSON.stringify(admin(JUNK)));
    must(DB, ['-c', `delete from public.site_config where key = 'maintenance'; delete from public.admin_audit_log where actor = '${ADMIN}' and action <> 'reset_quota'`]);
    const found = compare(work, WAITING);
    const names = ['admin_set_config(text, jsonb)', 'admin_set_feedback_status(bigint, text)', 'admin_set_override(text, text, jsonb, text)', 'export_user_data_v3()'];
    check('the comparison with the repo names the four functions and no other', found.code === 1 && found.wrong.length === 4
      && names.every((n) => found.wrong.some((l) => l.includes(n))), found.wrong.join(' | ') || found.err);
    found.wrong.forEach((l) => console.log(`        ${l}`));

    console.log('\n  2. The repair, 095:');
    for (const what of ['once', 'twice']) {
      const r = file(REPAIR);
      const mine = download(ANNA);
      check(`${what}: it applies, and the download answers schema 4`, r.ok && /repair self-check passed \(export schema 4\)/.test(r.err) && mine.schema === 4, mine.failed || firstError(r.err));
      check(`${what}: every key of 048, 051 and 069 is in it`, KEYS.every((k) => k in mine), KEYS.filter((k) => !(k in mine)).join(', '));
    }
    check('reports and statements carry the fields of 051', ['reporterName', 'goodFaith'].every((k) => k in (download(ANNA).reportsFiled?.[0] || {}))
      && ['ground', 'groundRef'].every((k) => k in (download(ANNA).moderationStatements?.[0] || {})));
    check('a maintenance notice without its text is refused, a right one is stored', admin(JUNK).error === 'bad_value' && admin(GOOD).ok === true, JSON.stringify([admin(JUNK), admin(GOOD)]));
    check('a notice without a text is refused', admin(`public.admin_set_config('announcement', '{"enabled": true, "tone": "info"}'::jsonb)`).error === 'bad_value');
    const id = sql(`select id from public.feedback where user_id = '${ANNA}'`);
    check('the feedback status is saved', admin(`public.admin_set_feedback_status(${id}, 'open')`).ok === true && sql(`select status from public.feedback where id = ${id}`) === 'open');
    check('a traveller who is no admin is refused', as(ANNA, `select ${GOOD} ->> 'error'`).out === 'forbidden');
    check('one override is left, and it saves with a review date', sql(`select count(*) from pg_proc where proname = 'admin_set_override'`) === '1'
      && admin(`public.admin_set_override('lake', 'lac-095', '{"name": "Lac"}'::jsonb, 'a reason that is long enough', 'temporary', now() + interval '30 days', 'FR')`).ok === true);
    check('the grants are as they were, and all five pin their search_path', sql(GRANTS) === grants && sql(PINNED) === '5', `${sql(GRANTS)} ${sql(PINNED)}`);
    const clean = compare(work, without('095'));
    check('the comparison finds nothing any more', clean.code === 0 && clean.wrong.length === 0, clean.wrong.join(' | ') || clean.err);

    console.log('\n  3 and 4. 094 on top, and two friends:');
    nothingOfTheOther(4);
    const pair = file(CIRCLES);
    check('094 applies on the repaired database', pair.ok && /circle export self-check passed/.test(pair.err), firstError(pair.err));
    nothingOfTheOther(5);
    const withPair = sql(BODIES);
    const third = file(REPAIR);
    check('095 again after 094: schema 5 stays, no function changes', third.ok && /export schema 5/.test(third.err) && sql(BODIES) === withPair && download(ANNA).schema === 5, firstError(third.err));
    const both = compare(work, without('094', '095'));
    check('the comparison still finds nothing', both.code === 0, both.wrong.join(' | ') || both.err);

    console.log('\n  5. Down:');
    const down = file('095_repair_reverted_functions_down.sql');
    check('095 down changes nothing, and says so', down.ok && /nothing to put back/.test(down.err) && sql(BODIES) === withPair, firstError(down.err));
    const down94 = file('094_export_circles_down.sql');
    check('094 down: schema 4, and it still works', down94.ok && download(BEN).schema === 4, firstError(down94.err));
    const down69 = file('069_privacy_gdpr_down.sql');
    check('069 down: schema 3, and it still works', down69.ok && download(BEN).schema === 3, download(BEN).failed || firstError(down69.err));
    const bare = sql(BODIES);
    const early = file(REPAIR);
    check('without 069 the repair stops and changes nothing', !early.ok && /Apply 069/.test(early.err) && sql(BODIES) === bare, firstError(early.err));

    console.log('\n  6. A clean database:');
    build(work, { reverted: false });
    const fresh = compare(work, []);
    check('every file once, in its order: every function has the newest body', fresh.code === 0, fresh.wrong.join(' | ') || fresh.err);
    console.log(`        ${fresh.last}`);
  } finally {
    run('postgres', ['-c', `drop database if exists ${DB} with (force)`]);
    try { rmSync(work, { recursive: true, force: true }); } catch { /* leave it */ }
  }
}

console.log('Functions an old file put back, and their repair (095)');
console.log('------------------------------------------------------');
const probe = run('postgres', ['-At', '-c', 'select 1']);
if (!probe.ok) {
  console.log(`  SKIPPED. No PostgreSQL at ${PG.user}@${PG.host}:${PG.port}; nothing was tested.`);
  console.log(`  Reason: ${probe.err.trim().split('\n')[0]}`);
  process.exit(0);
}
try { runTests(); } catch (err) { failures += 1; console.error(`FAIL  the run aborted: ${err.message}`); }
console.log(`\n${checks} assertions, ${checks - failures} passing, ${failures} failing.`);
if (failures || checks === 0) process.exit(1);
console.log('All tests of the repair passed.');
