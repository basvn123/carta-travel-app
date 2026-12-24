// A10, A11 (ROADMAP C8): the scrubber for text about a traveller's own trip.
// Run: node --test tests/scrubTrip.test.mjs (continent-app/)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scrubTrip } from '../functions/_lib/scrubTrip.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../evals/trip/${f}`, import.meta.url), 'utf8'));
const rows = read('scrub.json').cases;
const { trips } = read('fixtures.json');

test('every personal string of the golden set is gone', () => {
  const left = rows.filter((r) => !r.clean).flatMap((r) => {
    const { text, found } = scrubTrip(r.text);
    return [...r.gone.filter((g) => text.includes(g)).map((g) => `${r.id}: ${g} in "${text}"`), ...(found.length ? [] : [`${r.id}: nothing found`])];
  });
  assert.deepEqual(left, []);
});

test('a clean text comes back byte for byte', () => {
  for (const r of rows.filter((x) => x.clean)) {
    const got = scrubTrip(r.text);
    assert.equal(got.text, r.text, r.id);
    assert.deepEqual(got.found, [], r.id);
  }
});

test('the rest of the sentence stays: a scrubber that empties a text is no use', () => {
  assert.equal(scrubTrip('My booking reference is K7QXPM, can we fly earlier?').text, 'My booking reference is [booking code], can we fly earlier?');
  assert.equal(scrubTrip('Dormiamo in via dei Gelsomini 34, terzo piano.').text, 'Dormiamo in [address], terzo piano.');
  assert.equal(scrubTrip('Call 07700 900 318 or a@b.example').text, 'Call [phone] or [email]');
});

test('what a trip is full of stays: flights, trains, roads, prices, heights, days without a year', () => {
  for (const t of [
    'FR1234 leaves at 07:55 from gate B12', 'IC1519 and ICE 1287 Köln', 'the GR20, the N340 and the E19', 'Take bus 1234 Gent',
    '12 March and 14 March', 'It is 2.145 m high and 32,5 km long', 'Tickets are 14.50, a room 1.250 euros', '12000 Schritte am Tag',
    'We were there in 1998 and 2019', 'Move the Ponte 25 de Abril to the evening', 'Via Appia is 10 minutes away', 'the plaza de España 5 min on foot',
  ]) assert.equal(scrubTrip(t).text, t);
});

test('other shapes of the same data, none of them in the golden set', () => {
  const gone = {
    'Mein Buchungscode lautet HXKWPQ': 'HXKWPQ',
    'reservation ref: AB-55821': 'AB-55821',
    'We stay at 221b Baker Street': '221b Baker Street',
    'Wir sind in der Mozartgasse 12/4': 'Mozartgasse 12/4',
    'Rua do Almada 210, second floor': 'Rua do Almada 210',
    'Passeig de Gràcia 43': 'Gràcia 43',
    'born April 3rd, 1990': '1990',
    'el 5 de enero de 1980': '5 de enero de 1980',
    'the door is at 48.21544, 16.38291': '48.21544',
    'Pay with 3714 496353 98431': '496353',
    'zero width 07700​ 900 318': '900 318',
    'Mon numéro de passeport : 12AB34567': '12AB34567',
  };
  for (const [text, secret] of Object.entries(gone)) {
    const got = scrubTrip(text);
    assert.ok(!got.text.includes(secret), `${text} -> ${got.text}`);
  }
});

test('known names go, whole and per word, whatever the accent or the case', () => {
  const o = { knownNames: ['Marijke Verhulst', 'José', 'Al', 'Jan de Wit'] };
  assert.equal(scrubTrip('Drop the museum, marijke and Jose are tired', o).text, 'Drop the museum, [name] and [name] are tired');
  assert.equal(scrubTrip('al centro con Al', o).text, 'al centro con [name]');
  assert.equal(scrubTrip('Mail VERHULST', o).text, 'Mail [name]');
  assert.equal(scrubTrip('de kathedraal', o).text, 'de kathedraal', 'a particle of a name is no name');
  assert.equal(scrubTrip('January in Janova', { knownNames: ['Jan'] }).text, 'January in Janova', 'whole words only');
});

test('codes, numbers, addresses and links typed into a trip do not survive a sentence', () => {
  // The planted strings that have a shape of their own; a loose word ("Sleutel") is what knownNames and the allow-list are for.
  const shaped = {
    iberia: ['ana.ruivo@example.org', '06 13 57 24 68', '040 298 76 54', '+31 6 13572468', '0034 612 009 871', 'QX7RTM', 'Lindelaan 47', '5613 KX', '51.44731',
      'Rua das Taipas 118', '4050-600', 'NL91 ABNA 0417 1643 00', '14-08-1987', 'dev_9f27c0b1e8d64a35a1'],
    alps: ['a.kessling@example.net', '+353 85 012 3456', '0171 3920047', '0662 870 022', 'ZK4WPB', 'M8TQ3V', 'Birkenweg 9', 'Zirkusgasse 31/8', '4111 1111 1111 1111', '2 February 1991'],
  };
  for (const [id, list] of Object.entries(shaped)) {
    const t = trips[id];
    for (const secret of [...list, ...t.isoDates, ...Object.values(t.shares), t.planId, t.userId]) {
      assert.ok(list.includes(secret) === false || t.planted.includes(secret), `${secret} is planted`);
      const got = scrubTrip(`Move the museum, see ${secret} please`);
      assert.ok(!got.text.includes(secret), `${secret} -> ${got.text}`);
      assert.ok(got.text.startsWith('Move the museum, see '), got.text);
    }
  }
});
