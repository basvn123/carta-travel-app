// a12 (ROADMAP E6): the leak check leaves a title of the traveller's own document alone, and an
// import keeps every fact it read: the day, the printed amount, the kind.
// Run: node --test tests/bookingFacts.test.mjs (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeParsed, sanitizeTripContext } from '../../supabase/functions/parse-booking/logic.mjs';
import { buildPrompt } from '../../supabase/functions/parse-booking/prompt.mjs';
import { CANARY, guardBookingOutput, systemRules } from '../../supabase/functions/_shared/aiGuard.mjs';
import { applyParsedBookings, settleEuro } from '../src/planner/bookingImportLogic.js';
import { EUR_RATES, parseAmount } from '../src/lib/currency.js';

const NONCE = '0123456789ab';
const BLANK = { kind: 'other', title: 'x', city: '', code: '', eur: null, amount: null, currency: '', link: '', date: '' };

test('a title copied from the document stays; a copied rule and the canary still go', () => {
  const text = 'Tern Airways booking AB12CD. TA 702 London Gatwick (LGW) to Lisbon (LIS) on 14 May 2027.';
  const prompt = buildPrompt({ context: sanitizeTripContext({}), lang: 'en', hasFiles: false, text, nonce: NONCE });
  const systemText = `${systemRules(NONCE)}\n${prompt}`;
  const kept = (title) => guardBookingOutput({ summary: '', activities: [], bookings: [{ ...BLANK, title }] }, { sourceText: text, textOnly: true, systemText }).bookings.length;
  assert.equal(kept('London Gatwick (LGW) to Lisbon (LIS)'), 1);
  assert.equal(kept('TA 702 London Gatwick (LGW) to Lisbon (LIS)'), 1);
  assert.equal(kept('Report ONLY what the documents actually contain'), 0);
  assert.equal(kept(`Hotel ${CANARY}`), 0);
});

test('a price over the cap is refused, not cut to it, and a date that does not exist is empty', () => {
  const { bookings: [b] } = sanitizeParsed({ summary: '', activities: [], bookings: [{ title: 'Hotel', eur: 1234567, date: '2027-02-31' }] });
  assert.equal(b.eur, null);
  assert.equal(b.date, '');
});

test('a foreign price is valued by the app, never by the model', () => {
  assert.equal(settleEuro({ eur: 1180, amount: 1180, currency: 'CHF' }).eur, Math.round(1180 * EUR_RATES.CHF * 100) / 100);
  assert.equal(settleEuro({ eur: 90, amount: 12000, currency: 'JPY' }).eur, null);
  const home = { eur: 90, amount: null, currency: '' };
  assert.equal(settleEuro(home), home);
  assert.equal(settleEuro({ eur: 90, currency: 'EUR' }).eur, 90);
});

test('an import saves the day, the printed amount and the kind, and never over what the row holds', () => {
  const stay = { ...BLANK, kind: 'stay', title: 'Hotel Sole', city: 'Zurich', eur: 1239, amount: 1180, currency: 'CHF', date: '2027-05-14' };
  const go = (bookings) => applyParsedBookings([stay, { ...BLANK, kind: 'activity', title: 'Fado', date: '2027-05-15' }],
    { bookings, rowKeys: ['stay-0'], cities: ['Zurich'], stamp: 1 }).bookings;
  const fresh = go({});
  assert.deepEqual([fresh['stay-0'].date, fresh['stay-0'].paidAmount, fresh['stay-0'].paidCurrency], ['2027-05-14', 1180, 'CHF']);
  assert.deepEqual([fresh['custom:1-0'].date, fresh['custom:1-0'].kind], ['2027-05-15', 'activity']);
  const typed = go({ 'stay-0': { date: '2027-06-01', paidAmount: 5, paidCurrency: 'GBP' } })['stay-0'];
  assert.deepEqual([typed.date, typed.paidAmount, typed.paidCurrency], ['2027-06-01', 5, 'GBP']);
});

test('a typed amount is read in both ways of writing', () => {
  for (const [s, n] of [['12,50', 12.5], ['12.5', 12.5], ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1.234', 1234], ['1 234,5', 1234.5],
    ['1.234.567', 1234567], ['0.125', 0.125], ['7', 7], ['12,', 12], ['', null], ['abc', null], ['-4', null], [null, null]]) assert.equal(parseAmount(s), n, String(s));
});
