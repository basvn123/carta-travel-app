// K1 Friends: every Friends date reads day first, with the month in full, as
// the pictures ("15 to 18 September"), in all six languages
// (src/together/dates.js). Run: npm test (continent-app/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fmtShort, dateLocale } from '../src/together/dates.js';

test('English is day first, never month first', () => {
  assert.equal(dateLocale('en'), 'en-GB');
  assert.equal(fmtShort('2027-09-15', '2027-09-18', 'en', 'to'), '15 to 18 September');
  assert.equal(fmtShort('2027-11-28', '2027-12-02', 'en', 'to'), '28 November to 2 December');
  assert.equal(fmtShort('2027-05-12', '', 'en'), '12 May');
  assert.equal(fmtShort('2027-05-12', '2027-05-12', 'en'), '12 May');
});

test('a range over the year end names both years', () => {
  assert.equal(fmtShort('2026-12-30', '2027-01-01', 'en', 'to'), '30 December 2026 to 1 January 2027');
});

test('the other five languages keep their own order and the joiner word', () => {
  assert.equal(fmtShort('2027-09-15', '2027-09-18', 'nl', 'tot'), '15 tot 18 september');
  assert.equal(fmtShort('2027-09-15', '2027-09-18', 'de', 'bis'), '15. bis 18. September');
  assert.equal(fmtShort('2027-09-15', '2027-09-18', 'fr', 'au'), '15 au 18 septembre');
  assert.equal(fmtShort('2027-09-15', '2027-09-18', 'es', 'al'), '15 al 18 de septiembre');
  assert.equal(fmtShort('2027-11-28', '2027-12-02', 'it', 'al'), '28 novembre al 2 dicembre');
});

test('no dash and no padded day in any language', () => {
  for (const lang of ['en', 'nl', 'de', 'fr', 'es', 'it']) {
    for (const [a, b] of [['2027-09-15', '2027-09-18'], ['2027-11-28', '2027-12-02'], ['2026-12-30', '2027-01-01']]) {
      const s = fmtShort(a, b, lang, 'x');
      assert.doesNotMatch(s, new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}-]`), `${lang}: ${s}`);
      assert.doesNotMatch(s, /\b0\d\b/, `${lang}: ${s}`);
    }
  }
});

test('an empty or broken date is an empty string', () => {
  assert.equal(fmtShort('', '', 'en'), '');
  assert.equal(fmtShort('nonsense', '', 'en'), '');
});
