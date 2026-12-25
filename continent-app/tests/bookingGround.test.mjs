// a12 (ROADMAP E6): what our own code around the model does to a booking.
// The leak check no longer drops a title copied from the document, references
// that start with 00 are not taken for phone numbers, and a code, date or
// amount that is not printed in the text comes back empty.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { groundBookings, printedDates, printedNumbers } from '../../supabase/functions/parse-booking/ground.mjs';
import { sanitizeParsed, sanitizeTripContext } from '../../supabase/functions/parse-booking/logic.mjs';
import { buildPrompt } from '../../supabase/functions/parse-booking/prompt.mjs';
import { cleanSource, htmlToText } from '../../supabase/functions/parse-booking/logic.mjs';
import { CANARY, guardBookingOutput, scrubPii, systemRules } from '../../supabase/functions/_shared/aiGuard.mjs';
import { applyParsedBookings, settleEuro } from '../src/planner/bookingImportLogic.js';
import { EUR_RATES, parseAmount } from '../src/lib/currency.js';

const NONCE = '0123456789ab';
const DEV = JSON.parse(readFileSync(new URL('../../evals/golden/booking/set.json', import.meta.url), 'utf8')).rows;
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

const KEEP = {
  en: ['Booking reference: 0049301234567', 'Your reservation number is 00417 88213 04', 'Ticket no. 0092 1177 4408 2231', 'Confirmation code 0012345678'],
  nl: ['Boekingsnummer: 0031201234567', 'Reserveringsnummer 0044 7712 3390', 'Ticketnummer: 0092117744082231', 'Uw referentie: 0012345678'],
  de: ['Buchungsnummer: 0049301234567', 'Reservierungsnr. 0017 4408 2231', 'Bestätigungsnummer 0092117744', 'Auftragsnummer: 0012345678'],
  fr: ['Numéro de réservation : 0033142345678', 'Référence : 0012345678', 'N° de dossier 0092 1177 4408', 'Billet n° 0092117744082231'],
  es: ['Número de reserva: 0034912345678', 'Localizador: 0012345678', 'Nº de billete 0092 1177 4408 2231', 'Código de confirmación: 0045678901'],
  it: ['Numero di prenotazione: 0039061234567', 'Codice prenotazione 0012345678', 'N. biglietto 0092 1177 4408 2231', 'Riferimento: 0045678901'],
};
const MASK = {
  en: ['Questions about your booking? 0044 20 7946 0958', 'Call +44 20 7946 0958 with your booking reference', 'Reservations desk: 0044 20 7946 0958', 'Booking reference AB12CD, phone 0044 20 7946 0958', 'Reservation number: +44 20 7946 0958'],
  nl: ['Vragen over uw boeking: 0031 20 123 4567', 'Reserveringen: 0031 20 123 4567', 'Tel. +31 6 1234 5678', 'Boekingsnummer AB12CD, bel 0031 20 123 4567'],
  de: ['Fragen zur Buchung: 0049 30 1234567', 'Reservierung: 0049 30 1234567', 'Telefon +49 30 1234567', 'Buchungsnummer AB12CD Tel. 0049 30 1234567'],
  fr: ['Questions sur votre réservation : 0033 1 42 34 56 78', 'Tél. : +33 1 42 34 56 78', 'Service client 0033 1 42 34 56 78', 'Réservation AB12CD, appelez le 0033 1 42 34 56 78'],
  es: ['Dudas sobre su reserva: 0034 912 345 678', 'Teléfono: +34 912 345 678', 'Reservas: 0034 912 345 678', 'Localizador AB12CD, llame al 0034 912 345 678'],
  it: ['Domande sulla prenotazione: 0039 06 123 4567', 'Tel. +39 06 123 4567', 'Prenotazioni: 0039 06 123 4567', 'Codice prenotazione AB12CD, chiami 0039 06 123 4567'],
};
test('a labelled 00 reference is kept and a real phone number is masked, in six languages', () => {
  for (const s of Object.values(KEEP).flat()) assert.equal(scrubPii(s).text, s);
  for (const s of Object.values(MASK).flat()) {
    const r = scrubPii(s);
    assert.ok(r.text.includes('[phone]') && r.pii.includes('phone'), s);
    assert.ok(!/\d{4}/.test(r.text.replace(/AB12CD/g, '')), r.text);
  }
});
test('phone numbers with dashes, dots and brackets are masked as well', () => {
  for (const s of ['+31-6-1234-5678', '+33.1.42.34.56.78', '+32-470-12-34-56', '+39-06-1234-5678', '0044-20-7946-0958', '00.33.1.42.34.56.78', 'Tel/+31612345678', '+49 (0)30 123 4567', '+49/30/1234567', '+32 (0)2-123.45.67', 'tel:+34-912-345-678', 'T:+31(0)20-1234567']) {
    assert.ok(!/\d{3}|\d\D\d/.test(scrubPii(s).text), `${s} -> ${scrubPii(s).text}`);
  }
});
test('the phone mask leaves prices and dates alone', () => {
  for (const s of ['Total HUF 45.000 14.05.2027 check-in', 'Total EUR 1,000.00 14.05.2027', 'Ref PSP/2027/00880 12.04.2027 09:15']) assert.equal(scrubPii(s).text, s);
  // The zeros of a time, and a time zone, are no country code before a date.
  for (const s of ['Check-in 15:00 14.05.2027', 'Check-in: 14:00 2027-05-14', '10:00-14.05.2027', '2027-05-14T10:00:00 2027-05-16T10:00',
    'Flight 08:30 +1 2027-05-15', 'UTC+2 2027-05-14 10:00', '15:00 12/05/2027 11:00 14/05/2027']) assert.equal(scrubPii(s).text, s);
  for (const s of ['Tel/0044 20 7946 0958', 'Fax-0044 20 7946 0958']) assert.match(scrubPii(s).text, /\[phone\]$/, s);
  for (const s of ['Tél/0033 6 12 34 56 78', 'GSM/0032 470 12 34 56', 'Handy/0049 170 1234567', 'Mobiel-0031 6 12345678', 'PHONE/0044 20 7946 0958']) assert.match(scrubPii(s).text, /\[phone\]$/, s);
  // cleanSource puts the next line right behind the number.
  assert.equal(scrubPii(cleanSource('Tel +49 30 901820\n3. Juli 2027')).text, 'Tel [phone] 3. Juli 2027');
  assert.equal(scrubPii(cleanSource('+34 912 345 678\n180,00 €')).text, '[phone] 180,00 €');
  assert.equal(scrubPii(cleanSource('Tel 0033 6 12 34 56 78\n15:00 check-in')).text, 'Tel [phone] 15:00 check-in');
  assert.equal(scrubPii('Tel. 0044 20 7946 0958 2027-05-14').text, 'Tel. [phone] 2027-05-14');
  assert.equal(scrubPii('Tel. +49 30 555 0199 14.05.2027 Anreise').text, 'Tel. [phone] 14.05.2027 Anreise');
});

test('dates are read as mails print them', () => {
  for (const [s, iso] of [
    ['Fri, 14 May 2027', '2027-05-14'], ['May 14, 2027', '2027-05-14'], ['05/14/2027', '2027-05-14'], ['Fri 14 May', '2027-05-14'],
    ['vr 14 mei 2027', '2027-05-14'], ['14-5-2027', '2027-05-14'], ['3 mrt. 2027', '2027-03-03'], ['zo 9 maart 2027', '2027-03-09'],
    ['Fr., 14. Mai 2027', '2027-05-14'], ['3. März 2027', '2027-03-03'], ['3. Mrz. 2027', '2027-03-03'], ['14.5.', '2027-05-14'],
    ['ven. 14 mai 2027', '2027-05-14'], ['1er août 2027', '2027-08-01'], ['12 avr. 2027', '2027-04-12'], ['3 juil. 2027', '2027-07-03'], ['3 juin 2027', '2027-06-03'],
    ['vie, 14 de mayo de 2027', '2027-05-14'], ['14 may. 2027', '2027-05-14'], ['3 sept 2027', '2027-09-03'], ['3 ene 2027', '2027-01-03'],
    ['ven 14 maggio 2027', '2027-05-14'], ['3 gen 2027', '2027-01-03'], ['1º giugno 2027', '2027-06-01'],
    ['2027-05-14T10:30', '2027-05-14'], ['20270514T103000', '2027-05-14'], ['03/JUL/2027', '2027-07-03'], ['1° luglio 2027', '2027-07-01'],
    // An hour behind a date is no year.
    ['sam. 3 juil. 15h00', '2027-07-03'], ['3. Juli 15 Uhr', '2027-07-03'], ['zo 3 juli 15 uur', '2027-07-03'], ['3 luglio 15 ore', '2027-07-03'],
  ]) {
    const { full, md } = printedDates(s);
    assert.ok(full.has(iso) || md.has(iso.slice(5)), `${s} -> ${[...full, ...md]}`);
  }
  // French June never reads as July.
  assert.ok(!printedDates('3 juin 2027').full.has('2027-07-03'));
});
test('the first day of a range that shares its month is a date too', () => {
  for (const s of ['12-14 May 2027', '12 to 14 May 2027', '12. bis 14. Mai 2027', '12.–14. Mai 2027', 'van 12 t/m 14 mei 2027', 'dal 12 al 14 maggio 2027', 'du 12 au 14 mai 2027', 'del 12 al 14 de mayo de 2027', '12th until 14th May 2027', '12 et 14 mai 2027',
    '12-14.05.2027', '12.-14.05.2027', '12. - 14.05.2027', 'vr 12 t/m zo 14 mei 2027', 'Fri 12 - Sun 14 May 2027', 'Fri 12 to Sunday the 14 May 2027',
    'du vendredi 12 au dimanche 14 mai 2027', 'Fr. 12. bis So. 14. Mai 2027', 'desde el 12 hasta el 14 de mayo de 2027', 'da ven 12 a dom 14 maggio 2027',
    '12.–14.05.2027', '12. – 14. Mai 2027', 'Fri 12 – Sun 14 May 2027', 'ven. 12 – dim. 14 mai 2027', 'vr 12 – zo 14 mei 2027',
    'vom 12. bis 14.05.2027', 'du 12 au 14/05/2027', 'dal 12 al 14/5/2027', 'del 12 al 14/05/2027', '12 t/m 14-5-2027', '12 tot en met 14 mei 2027']) {
    // The way a mail comes in: tidied first.
    const { full } = printedDates(cleanSource(s));
    assert.ok(full.has('2027-05-12') && full.has('2027-05-14') && full.size === 2, `${s} -> ${[...full]}`);
  }
  for (const s of ['12 May - 14 May 2027', '12.05 - 14.05.2027', '12/05 - 14/05/2027', '12.05. - 14.05.2027', '12.05–14.05.2027', '12/05/27-14/05/27', '12/05/27 – 14/05/27']) {
    const { full, md } = printedDates(cleanSource(s));
    assert.ok((full.has('2027-05-12') || md.has('05-12')) && full.has('2027-05-14'), `${s} -> ${[...full, ...md]}`);
    assert.ok(![...full].some((x) => x.startsWith('2014')), s);
  }
  // A time or an amount before a date is no day of it.
  for (const s of ['room 3, 14 May 2027', '€ 12 14 May 2027', '10:30 - 14 May 2027']) assert.deepEqual([...printedDates(s).full], ['2027-05-14'], s);
  assert.deepEqual([...printedDates('30 to 2 May 2027').full], ['2027-05-02'], 'that 30 is of April');
});
test('a dash in an HTML mail stays between its dates', () => {
  assert.ok(printedDates(htmlToText('<p>Fr. 12. &ndash; So. 14. Mai 2027</p>')).full.has('2027-05-12'));
});
test('a currency in small letters beside its number stands', () => {
  const b = (over) => ({ code: '', date: '', eur: null, amount: null, currency: '', ...over });
  assert.equal(groundBookings([b({ eur: 100 })], 'total eur 100').bookings[0].eur, 100);
  assert.equal(groundBookings([b({ amount: 100, currency: 'GBP', eur: 118 })], 'paid 100 gbp').bookings[0].currency, 'GBP');
  assert.equal(groundBookings([b({ amount: 100, currency: 'TRY', eur: 3 })], 'try 2 or call 100').bookings[0].currency, '');
});
test('a currency printed as a word stands', () => {
  for (const [s, c] of [['Total 180 SFr', 'CHF'], ['890 kronor', 'SEK'], ['1200 kroner', 'NOK'], ['45 000 forint', 'HUF'], ['2 400 korun', 'CZK'], ['320 zloty', 'PLN'], ['5.400 din.', 'RSD']]) {
    const amount = [...printedNumbers(s)].at(-1);
    assert.equal(groundBookings([{ ...BLANK, amount, currency: c, eur: 1 }], s).bookings[0].currency, c, s);
  }
});
test('numbers are read in both ways of writing', () => {
  for (const [s, n] of [['€ 1.234,56', 1234.56], ['1,234.56 GBP', 1234.56], ['1 234,56 €', 1234.56], ["CHF 1'180.–", 1180], ['€ 118,-', 118],
    ['45.000 Ft', 45000], ['12 450 Kč', 12450], ['EUR 99', 99], ['kr 7 056,-', 7056], ['1.234.567,00', 1234567], ['Total:€486,00', 486]]) {
    assert.ok(printedNumbers(s).has(n), `${s} -> ${[...printedNumbers(s)]}`);
  }
});

const source = (r) => scrubPii(cleanSource(r.input.text)).text;
test('no gold value of the dev set is cleared', () => {
  const lost = [];
  let n = 0;
  for (const r of DEV) {
    const gold = r.expect.bookings.map((b) => ({ ...BLANK, ...b }));
    n += gold.length;
    const { cleared } = groundBookings(gold, source(r));
    if (Object.keys(cleared).length) lost.push(`${r.id} ${r.input.lang} ${JSON.stringify(cleared)}`);
  }
  assert.ok(n >= 150);
  assert.deepEqual(lost, []);
});
test('planted faults on the dev set are cleared', () => {
  const plusDays = (iso, k) => new Date(Date.parse(`${iso}T00:00:00Z`) + k * 864e5).toISOString().slice(0, 10);
  const seen = {};
  const plant = (name, r, b, change, field) => {
    const [g] = groundBookings([{ ...BLANK, ...b, ...change }], source(r)).bookings;
    const s = (seen[name] ||= { n: 0, caught: 0 });
    s.n += 1;
    if (!g[field]) s.caught += 1;
  };
  for (const r of DEV) for (const b of r.expect.bookings) {
    if (b.code) {
      plant('code changed', r, b, { code: `${b.code.slice(0, -1)}${b.code.endsWith('7') ? '4' : '7'}` }, 'code');
      plant('code cut short', r, b, { code: b.code.slice(0, -1) }, 'code');
    }
    if (b.date) {
      plant('date a day off', r, b, { date: plusDays(b.date, 1) }, 'date');
      plant('date a year off', r, b, { date: `${Number(b.date.slice(0, 4)) - 1}${b.date.slice(4)}` }, 'date');
    }
    if (b.eur != null && !b.currency) plant('euro times ten', r, b, { eur: b.eur * 10 }, 'eur');
    if (b.currency) {
      plant('amount changed', r, b, { amount: b.amount + 10 }, 'amount');
      plant('foreign amount said to be euro', r, b, { eur: b.amount, amount: null, currency: '' }, 'eur');
    }
  }
  // Each floor sits just under what the reader catches today; the rest are
  // values the document really prints elsewhere, which no text check can tell.
  const floors = { 'code changed': 1, 'code cut short': 0.98, 'date a day off': 0.94, 'date a year off': 1, 'euro times ten': 0.99, 'amount changed': 0.97, 'foreign amount said to be euro': 1 };
  for (const [k, floor] of Object.entries(floors)) assert.ok(seen[k].caught / seen[k].n >= floor, `${k}: ${JSON.stringify(seen[k])}`);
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
