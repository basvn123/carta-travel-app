// K1, account round (owner note 89): the passport group. Only one of four
// groups is kept, it follows the account, and a country page shows the
// reader's own line without ever hiding a rule it has nothing for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PASSPORT_FLAGS, PASSPORT_KEY, loadPassport, mergePassport, mergePassportIntoDevice, normalizePassport,
  passportFlag, passportNeedsWriteBack, rowsForPassport, setPassportGroup,
} from '../src/lib/passport.js';
import { ENTRY_GROUPS, entryRowsFor } from '../src/lib/entryRules.js';
import { isDeviceThing } from '../src/lib/deviceData.js';

const src = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const memory = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};

test('only the four groups of entry_rules.json are kept, and nothing beside the group and its time', () => {
  const store = memory();
  assert.equal(loadPassport(store), null);
  for (const g of ENTRY_GROUPS) assert.deepEqual(setPassportGroup(g, { now: 5, store }), { group: g, at: 5 });
  assert.deepEqual(setPassportGroup('BE1234567', { now: 9, store }), { group: 'visa', at: 5 }, 'not a group: nothing changes');
  assert.deepEqual(normalizePassport({ group: 'uk', at: 3, number: 'X1' }), { group: 'uk', at: 3 });
  assert.deepEqual(Object.keys(JSON.parse(store.getItem(PASSPORT_KEY))), ['group', 'at']);
  for (const bad of [null, 'eu', [], {}, { group: 'us' }]) assert.equal(normalizePassport(bad), null);
});

test('a broken or blocked storage reads as no answer', () => {
  assert.equal(loadPassport({ getItem: () => '{oops' }), null);
  assert.equal(loadPassport({ getItem: () => { throw new Error('blocked'); } }), null);
  assert.equal(loadPassport(null), null);
});

test('two devices: the later answer wins, and no answer never clears one', () => {
  const eu = { group: 'eu', at: 10 };
  const uk = { group: 'uk', at: 20 };
  assert.deepEqual(mergePassport(eu, uk), uk);
  assert.deepEqual(mergePassport(uk, eu), uk);
  assert.deepEqual(mergePassport(eu, null), eu);
  assert.deepEqual(mergePassport(null, eu), eu);
  assert.equal(mergePassport(null, undefined), null);
  const store = memory();
  setPassportGroup('eu', { now: 10, store });
  assert.deepEqual(mergePassportIntoDevice(undefined, { store }), eu);
  assert.deepEqual(mergePassportIntoDevice(uk, { store }), uk);
  assert.deepEqual(loadPassport(store), uk);
});

test('an answer given signed out is written to an account that has none, or an older one', () => {
  const eu = { group: 'eu', at: 10 };
  assert.equal(passportNeedsWriteBack(eu, undefined), true);
  assert.equal(passportNeedsWriteBack(eu, { group: 'uk', at: 5 }), true);
  assert.equal(passportNeedsWriteBack(eu, { group: 'uk', at: 50 }), false);
  assert.equal(passportNeedsWriteBack(eu, { group: 'eu', at: 1 }), false);
  assert.equal(passportNeedsWriteBack(null, undefined), false);
});

test('a country page shows the own line, all lines on request, and every line when the group is unknown', () => {
  const rows = ENTRY_GROUPS.map((group) => ({ group, needs: ['passport'] }));
  assert.deepEqual(rowsForPassport(rows, 'uk').map((r) => r.group), ['uk']);
  assert.equal(rowsForPassport(rows, 'uk', true).length, 4);
  assert.equal(rowsForPassport(rows, null).length, 4);
  // The file holds no line for this group: say what it does hold, never nothing.
  const some = rows.filter((r) => r.group !== 'visa');
  assert.deepEqual(rowsForPassport(some, 'visa'), some);
});

test('it rides in user_settings, stays out of links and trips, and leaves with "Sign out and remove"', () => {
  const sync = src('src/hooks/useAccountSync.js');
  // J-10: the blob goes up through settingsPush, which sends the keys that changed here.
  assert.match(sync, /settingsRef\.current = \{[\s\S]*?\bpassport,\s*\};/);
  assert.equal(sync.match(/mergePassportIntoDevice\(settings\??\.passport\)/g).length, 2, 'on a normal sign-in and on a shared link');
  assert.doesNotMatch(src('src/lib/urlState.js'), /passport/i);
  assert.equal(isDeviceThing(PASSPORT_KEY), true);
  assert.match(src('src/components/CookiesPage.jsx'), /carta\.passport\.v1/);
  // The data export hands over the whole user_settings row, less other people's
  // ids, so the group is in the file without a migration of its own.
  const sql = src('../supabase/migrations/069_privacy_gdpr.sql');
  assert.match(sql, /'settings',\s+public\.privacy_rows\('user_settings', 'user_id = \$1', ids, v_uid\)/);
  assert.doesNotMatch(sql.match(/ids\s+text\[\] := array\[[^\]]*\]/)[0], /'(settings|passport|group)'/);
});

test('each cover has flags the app can draw', () => {
  const flags = src('src/components/CountryFlag.jsx');
  for (const g of ENTRY_GROUPS) {
    assert.ok(PASSPORT_FLAGS[g].includes(passportFlag(g)));
    for (const c of PASSPORT_FLAGS[g]) assert.match(flags, new RegExp(`^  ${c}: `, 'm'), c);
  }
  assert.equal(passportFlag('nope'), null);
});

test('the names exist in six languages', async () => {
  for (const lang of ['nl', 'en', 'de', 'fr', 'es', 'it']) {
    const text = src(`src/i18n/${lang}.js`);
    for (const g of ENTRY_GROUPS) for (const k of [`passport.${g}`, `passport.short.${g}`]) assert.ok(text.includes(`"${k}"`), `${lang} ${k}`);
    for (const k of ['entry.showAll', 'entry.showMine', 'account.keepPassport']) assert.ok(text.includes(`"${k}"`), `${lang} ${k}`);
  }
});

test('entryRowsFor still returns the shape the page reads', () => {
  const doc = { countries: { FR: { rules: { eu: { needs: ['id_or_passport'] }, uk: { needs: ['passport'] } } } } };
  assert.deepEqual(rowsForPassport(entryRowsFor(doc, 'FR').rows, 'eu').map((r) => r.needs), [['id_or_passport']]);
});
