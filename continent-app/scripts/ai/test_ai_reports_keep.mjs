/**
 * Real-SQL test of migration 090 on top of 074 (t6, ROADMAP F8): an old app
 * still reports, the tick and the places are kept, the text is gone after 30
 * days, the export hands out ticked rows once, and the down file.
 *
 *   PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres [PGPASSWORD=...] \
 *     node continent-app/scripts/ai/test_ai_reports_keep.mjs
 *
 * Same shape as test_ai_quality_counts.mjs. With no server reachable it
 * SKIPS LOUDLY and exits 0.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.CARTA_REPO_ROOT || resolve(here, '../../..');
const migrations = resolve(repoRoot, 'supabase/migrations');

let failures = 0;
let checks = 0;
const check = (name, cond, detail = '') => {
  checks += 1;
  if (cond) console.log(`  ok  ${name}`);
  else { failures += 1; console.error(`FAIL  ${name}${detail ? `: ${detail}` : ''}`); }
};

const PSQL = [process.env.PSQL || '', 'psql', 'C:/Program Files/PostgreSQL/18/bin/psql.exe',
  'C:/Program Files/PostgreSQL/17/bin/psql.exe'].filter(Boolean)
  .find((c) => { if (c !== 'psql' && !existsSync(c)) return false; try { execFileSync(c, ['--version'], { stdio: 'pipe' }); return true; } catch { return false; } });
const PG = { host: process.env.PGHOST || '127.0.0.1', port: process.env.PGPORT || '5432', user: process.env.PGUSER || 'postgres' };
const DB = process.env.CARTA_TEST_DB || 'carta_ai_reports_test';

function psql(db, args) {
  try {
    return execFileSync(PSQL, ['-h', PG.host, '-p', PG.port, '-U', PG.user, '-d', db, '-w', '-v', 'ON_ERROR_STOP=1', ...args],
      { stdio: 'pipe', encoding: 'utf8', env: { ...process.env, PGCLIENTENCODING: 'UTF8' } });
  } catch (err) { throw new Error(String(err.stderr || err.message).trim()); }
}
const scalar = (sql) => psql(DB, ['-At', '-c', sql]).trim();

const STUBS = `
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable
as $fn$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $fn$;
do $do$ begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
end $do$;
create table if not exists public.site_config (key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by uuid);
create or replace function public.admin_guard(p_kind text default 'read') returns text language sql stable
as $fn$ select case when current_setting('carta.guard', true) = 'ok' then null else 'forbidden' end $fn$;
`;

const file = (name) => psql(DB, ['-q', '-f', resolve(migrations, name)]);
const as = (role, sql) => scalar(`set role ${role}; ${sql}`).replace(/^SET\s*/, '');
const refused = (role, sql) => { try { as(role, sql); return false; } catch (e) { return /permission denied/.test(e.message); } };

if (!PSQL) { console.log('SKIPPED: no psql found, nothing was tested'); process.exit(0); }
try { psql('postgres', ['-At', '-c', 'select 1']); } catch (e) { console.log(`SKIPPED: no Postgres at ${PG.host}:${PG.port}, nothing was tested (${e.message.split('\n')[0]})`); process.exit(0); }

psql('postgres', ['-q', '-c', `drop database if exists ${DB}`]);
psql('postgres', ['-q', '-c', `create database ${DB}`]);
const from = (ip) => `set request.headers = '{"cf-connecting-ip":"${ip}"}'; `;
const report = (ip, extra = '') => JSON.parse(as('anon', `${from(ip)}select public.ai_report(p_feature => 'ask', p_reason => 'wrong_fact', p_question => 'Is Ghent warm?', p_answer => '14 degrees', p_lang => 'en', p_model => null, p_note => 'too cold'${extra})`).replace(/^SET\s*/, ''));
const one = (sql) => scalar(sql);

try {
  psql(DB, ['-q', '-c', STUBS]);
  file('074_ai_reports.sql');
  check('074: a report lands', report('10.0.0.1').ok === true);
  file('090_ai_reports_keep.sql');
  file('090_ai_reports_keep.sql');
  check('pasting 090 twice is fine, the old row stays', one('select count(*) from public.ai_reports') === '1');
  check('there is one ai_report, so an old call is never ambiguous', one("select count(*) from pg_proc where proname = 'ai_report'") === '1');
  check('the app of before 090 still reports', report('10.0.0.2').ok === true && one('select keep from public.ai_reports order by id desc limit 1') === 'f');
  check('the new app sends the tick and the places', report('10.0.0.3', ", p_places => array['BRU','gem:ghent','Rue de la Paix 12'], p_keep => true").ok === true);
  check('only catalogue ids are kept as places', one('select place_ids from public.ai_reports order by id desc limit 1') === '{BRU,gem:ghent}');
  check('no places is null, not an empty list', report('10.0.0.4', ", p_places => array['x y']").ok === true && one('select place_ids is null from public.ai_reports order by id desc limit 1') === 't');

  check('the export and the mark are for the server key only', ['select public.ai_reports_export(10)', "select public.ai_reports_mark(array[1::bigint], 'added')"]
    .every((q) => refused('anon', q) && refused('authenticated', q)));
  const rows = JSON.parse(as('service_role', 'select public.ai_reports_export(10)'));
  check('the export holds the ticked row and nothing else', rows.length === 1 && rows[0].question === 'Is Ghent warm?' && rows[0].places.length === 2);
  check('the export carries no address hash', !JSON.stringify(rows).includes(one('select source_hash from public.ai_reports order by id desc limit 1')));
  as('service_role', `select public.ai_reports_mark(array[${rows[0].id}::bigint], 'added')`);
  check('a marked row does not come twice', as('service_role', 'select public.ai_reports_export(10)') === '[]');

  scalar("update public.ai_reports set created_at = now() - interval '31 days' where place_ids is not null");
  scalar("update public.ai_reports set created_at = now() - interval '181 days' where id = 1");
  scalar('select public.ai_reports_prune()');
  check('after 30 days the text is gone, the reason stays', one("select question || '|' || answer || '|' || coalesce(note, '') || '|' || reason from public.ai_reports where place_ids is not null") === '|removed||wrong_fact');
  check('after 180 days the row is gone', one('select count(*) from public.ai_reports where id = 1') === '0');

  scalar('truncate public.ai_reports');
  let ok = 0;
  for (let i = 0; i < 6; i++) if (report('10.0.0.9').ok) ok++;
  check('five an hour from one address', ok === 5);
  scalar("insert into public.ai_reports (created_at, feature, reason, answer, lang, source_hash) select now() - interval '3 hours', feature, reason, answer, lang, source_hash from public.ai_reports, generate_series(1, 3)");
  scalar("update public.ai_reports set created_at = now() - interval '3 hours'");
  check('twenty a day from one address', report('10.0.0.9').error === 'too_many' && report('10.0.0.10').ok === true);

  file('090_ai_reports_keep_down.sql');
  check('down: 074 is back and takes a report', one("select count(*) from information_schema.columns where table_name = 'ai_reports' and column_name in ('keep', 'place_ids', 'text_gone_at')") === '0'
    && one("select count(*) from pg_proc where proname in ('ai_reports_export', 'ai_reports_mark')") === '0' && report('10.0.0.11').ok === true);
  file('090_ai_reports_keep.sql');
  check('and up again', report('10.0.0.12', ', p_keep => true').ok === true);
} finally {
  psql('postgres', ['-q', '-c', `drop database if exists ${DB}`]);
}
console.log(`${checks - failures} of ${checks} checks passed`);
process.exit(failures ? 1 : 0);
